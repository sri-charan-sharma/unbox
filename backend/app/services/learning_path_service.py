"""Intelligent Learning Path generation and knowledge-check evaluation service."""

from app.analyzers.concept_extractor import extract_concepts_and_prerequisites
from app.core.config import settings
from app.models.ingestion import RepoIngestResponse
from app.models.learning import (
    CodeExample,
    DifficultyLevel,
    ExtractedConcept,
    KnowledgeCheckQuestion,
    KnowledgeCheckQuestionResult,
    KnowledgeCheckSubmitResponse,
    LearningLesson,
    LearningModule,
    LearningPathResponse,
)
from app.services.ai_understanding_service import AIUnderstandingError, call_gemini_model

DIFFICULTY_GUIDANCE: dict[DifficultyLevel, str] = {
    "beginner": (
        "Target a BEGINNER developer. Explain foundational software engineering ideas "
        "(HTTP, components, routing, state, separation of concerns) clearly with minimal jargon, "
        "step-by-step walkthroughs, and approachable knowledge checks."
    ),
    "intermediate": (
        "Target an INTERMEDIATE developer. Focus on module boundaries, data flow across layers, "
        "framework conventions, error handling, and practical application questions."
    ),
    "advanced": (
        "Target an ADVANCED developer. Focus on architectural trade-offs, security boundaries, "
        "state lifecycle edge cases, performance/scalability limits, and deep code-comprehension checks."
    ),
}

CURRICULUM_SYSTEM_PROMPT = """You are UNBOX, an AI software engineering curriculum designer.
Your task is to generate a progressive, evidence-grounded learning path for the user's repository.
Rules:
1. Base every module, lesson, code example, and knowledge check ONLY on the provided concepts, files, and code snippets.
2. NEVER invent files, functions, classes, or behavior not present in the provided context.
3. Group the provided concepts into 3 to 5 progressive modules (1 to 2 concise lessons per module).
4. Each lesson MUST include all 6 parts:
   - concept_introduction
   - general_explanation (transferable software engineering knowledge)
   - repository_application (how this repository implements it)
   - code_examples (1-2 short snippets copied from the provided repository snippets)
   - why_it_works
   - knowledge_check (2 concise questions mixing "multiple_choice", "code_comprehension", and "application")
5. Preserve the provided concept ordering and prerequisite relationships without introducing cycles.
6. Keep prose concise and return ONLY valid JSON matching this exact structure:
{
  "modules": [
    {
      "id": "mod_1",
      "title": "Module Title",
      "learning_objectives": ["..."],
      "concepts_covered": ["concept_id"],
      "prerequisites": [],
      "relevant_files": ["exact/path"],
      "lessons": [
        {
          "id": "lesson_1",
          "title": "Lesson Title",
          "concept_id": "concept_id",
          "concept_introduction": "...",
          "general_explanation": "...",
          "repository_application": "...",
          "code_examples": [{"file": "exact/path", "snippet": "...", "note": "..."}],
          "why_it_works": "...",
          "referenced_files": ["exact/path"],
          "knowledge_check": [
            {
              "id": "q1",
              "question_type": "multiple_choice" | "code_comprehension" | "application",
              "prompt": "...",
              "code_snippet": null,
              "options": ["A", "B", "C", "D"],
              "correct_index": 0,
              "explanation": "...",
              "referenced_files": ["exact/path"]
            }
          ]
        }
      ]
    }
  ],
  "limitations": ["any gaps in available repository evidence"]
}"""


def compute_unlocked_lesson_ids(
    modules: list[LearningModule],
    completed_lesson_ids: set[str],
) -> list[str]:
    """Unlock lessons progressively: lesson 1 starts unlocked; each next unlocks after previous passes."""
    ordered_lessons: list[str] = [
        lesson.id for mod in modules for lesson in mod.lessons
    ]
    if not ordered_lessons:
        return []

    unlocked: list[str] = [ordered_lessons[0]]
    for idx in range(len(ordered_lessons) - 1):
        if ordered_lessons[idx] in completed_lesson_ids:
            unlocked.append(ordered_lessons[idx + 1])
    return unlocked


def _build_curriculum_prompt(
    repo_data: RepoIngestResponse,
    concepts: list[ExtractedConcept],
    difficulty: DifficultyLevel,
) -> str:
    content_by_path = {ef.path: ef.content for ef in repo_data.extracted_files}
    budget = settings.AI_MAX_CONTEXT_CHARS

    concept_lines = [
        f"- id={c.id} | name={c.name} | category={c.category} | "
        f"prerequisites={c.prerequisites} | evidence_files={c.evidence_files} | "
        f"summary={'; '.join(c.evidence_summary)}"
        for c in concepts
    ]
    header = (
        f"REPOSITORY: {repo_data.repository} (branch: {repo_data.branch})\n"
        f"DIFFICULTY_LEVEL: {difficulty}\n"
        f"DIFFICULTY_INSTRUCTIONS: {DIFFICULTY_GUIDANCE[difficulty]}\n\n"
        f"DETERMINISTIC_CONCEPTS_IN_PREREQUISITE_ORDER:\n"
        + "\n".join(concept_lines)
    )

    if repo_data.architecture:
        layers = [
            f"- {l.name} ({l.role}): {', '.join(l.files[:8])}"
            for l in repo_data.architecture.architecture_layers[:10]
        ]
        header += "\n\nARCHITECTURE_LAYERS:\n" + "\n".join(layers)

    remaining = max(budget - len(header) - 400, 0)
    seen_files: set[str] = set()
    snippet_blocks: list[str] = []

    for c in concepts:
        for path in c.evidence_files:
            if path in seen_files or path not in content_by_path:
                continue
            seen_files.add(path)
            if remaining <= 300:
                break
            raw = content_by_path[path]
            cap = min(remaining - 100, 4500)
            if cap <= 100:
                break
            snippet = raw[:cap]
            block = f"=== FILE: {path} ===\n{snippet}"
            snippet_blocks.append(block)
            remaining -= len(block) + 2

    prompt = header
    if snippet_blocks:
        prompt += "\n\nVERIFIED_REPOSITORY_SNIPPETS:\n\n" + "\n\n".join(snippet_blocks)
    return prompt


def _sanitize_modules(
    raw_modules: list,
    valid_paths: set[str],
    concept_ids: set[str],
    difficulty: DifficultyLevel,
) -> list[LearningModule]:
    """Validate AI-generated modules/lessons and strip any hallucinated file references."""
    modules: list[LearningModule] = []
    seen_module_ids: set[str] = set()
    seen_lesson_ids: set[str] = set()

    for m_idx, raw_mod in enumerate(raw_modules):
        if not isinstance(raw_mod, dict):
            continue
        mod_id = str(raw_mod.get("id") or f"mod_{m_idx + 1}")
        if mod_id in seen_module_ids:
            mod_id = f"{mod_id}_{m_idx + 1}"

        # Enforce acyclic module prerequisites: only allow earlier modules.
        raw_prereqs = raw_mod.get("prerequisites", [])
        mod_prereqs = [
            str(p) for p in raw_prereqs if isinstance(p, str) and p in seen_module_ids
        ]
        seen_module_ids.add(mod_id)

        raw_lessons = raw_mod.get("lessons", [])
        lessons: list[LearningLesson] = []
        for l_idx, raw_lesson in enumerate(raw_lessons):
            if not isinstance(raw_lesson, dict):
                continue
            lesson_id = str(raw_lesson.get("id") or f"{mod_id}_lesson_{l_idx + 1}")
            if lesson_id in seen_lesson_ids:
                lesson_id = f"{lesson_id}_{l_idx + 1}"
            seen_lesson_ids.add(lesson_id)

            concept_id = str(raw_lesson.get("concept_id") or "")
            if concept_id not in concept_ids and concept_ids:
                concept_id = next(iter(concept_ids))

            code_examples: list[CodeExample] = []
            for ex in raw_lesson.get("code_examples", []):
                if not isinstance(ex, dict):
                    continue
                ex_file = str(ex.get("file") or "")
                ex_snippet = str(ex.get("snippet") or "").strip()
                if ex_file in valid_paths and ex_snippet:
                    code_examples.append(
                        CodeExample(
                            file=ex_file,
                            snippet=ex_snippet,
                            note=str(ex.get("note") or ""),
                        )
                    )

            ref_files = [
                str(p)
                for p in raw_lesson.get("referenced_files", [])
                if isinstance(p, str) and p in valid_paths
            ]
            for ex in code_examples:
                if ex.file not in ref_files:
                    ref_files.append(ex.file)

            questions: list[KnowledgeCheckQuestion] = []
            for q_idx, raw_q in enumerate(raw_lesson.get("knowledge_check", [])):
                if not isinstance(raw_q, dict):
                    continue
                options = [str(o) for o in raw_q.get("options", []) if o is not None]
                if len(options) < 2:
                    continue
                q_type = str(raw_q.get("question_type") or "multiple_choice")
                if q_type not in {"multiple_choice", "code_comprehension", "application"}:
                    q_type = "multiple_choice"
                correct_idx = raw_q.get("correct_index", 0)
                if not isinstance(correct_idx, int) or not (0 <= correct_idx < len(options)):
                    correct_idx = 0
                q_refs = [
                    str(p)
                    for p in raw_q.get("referenced_files", [])
                    if isinstance(p, str) and p in valid_paths
                ]
                questions.append(
                    KnowledgeCheckQuestion(
                        id=str(raw_q.get("id") or f"{lesson_id}_q{q_idx + 1}"),
                        question_type=q_type,
                        prompt=str(raw_q.get("prompt") or "Check your understanding."),
                        code_snippet=(
                            str(raw_q["code_snippet"])
                            if raw_q.get("code_snippet")
                            else None
                        ),
                        options=options,
                        correct_index=correct_idx,
                        explanation=str(raw_q.get("explanation") or ""),
                        referenced_files=q_refs,
                    )
                )

            lessons.append(
                LearningLesson(
                    id=lesson_id,
                    title=str(raw_lesson.get("title") or f"Lesson {l_idx + 1}"),
                    concept_id=concept_id,
                    concept_introduction=str(
                        raw_lesson.get("concept_introduction") or ""
                    ),
                    general_explanation=str(raw_lesson.get("general_explanation") or ""),
                    repository_application=str(
                        raw_lesson.get("repository_application") or ""
                    ),
                    code_examples=code_examples,
                    why_it_works=str(raw_lesson.get("why_it_works") or ""),
                    referenced_files=ref_files,
                    knowledge_check=questions,
                )
            )

        if not lessons:
            continue

        mod_files = [
            str(p)
            for p in raw_mod.get("relevant_files", [])
            if isinstance(p, str) and p in valid_paths
        ]
        for lesson in lessons:
            for rf in lesson.referenced_files:
                if rf not in mod_files:
                    mod_files.append(rf)

        covered = [
            str(c)
            for c in raw_mod.get("concepts_covered", [])
            if isinstance(c, str) and c in concept_ids
        ]

        modules.append(
            LearningModule(
                id=mod_id,
                title=str(raw_mod.get("title") or f"Module {m_idx + 1}"),
                learning_objectives=[
                    str(o) for o in raw_mod.get("learning_objectives", []) if o
                ],
                concepts_covered=covered,
                prerequisites=mod_prereqs,
                relevant_files=mod_files,
                difficulty=difficulty,
                lessons=lessons,
            )
        )

    return modules


async def generate_learning_path(
    repository_id: str,
    repo_data: RepoIngestResponse,
    difficulty: DifficultyLevel,
    completed_lesson_ids: set[str] | None = None,
) -> LearningPathResponse:
    """Generate a progressive, evidence-grounded learning path for an ingested repo."""
    concepts, prerequisite_graph = extract_concepts_and_prerequisites(repo_data)
    prompt = _build_curriculum_prompt(repo_data, concepts, difficulty)

    try:
        ai_output = await call_gemini_model(
            system_prompt=CURRICULUM_SYSTEM_PROMPT,
            user_prompt=prompt,
        )
    except AIUnderstandingError as exc:
        if "invalid JSON" not in exc.detail:
            raise
        compact_prompt = (
            prompt
            + "\n\nIMPORTANT: Keep explanations concise (2-3 sentences each), "
            "at most 3 modules with 1 lesson per module, and 1 short code snippet "
            "(<= 12 lines) per lesson so the JSON output is compact and valid."
        )
        ai_output = await call_gemini_model(
            system_prompt=CURRICULUM_SYSTEM_PROMPT,
            user_prompt=compact_prompt,
        )

    valid_paths = {f.path for f in repo_data.files}
    concept_ids = {c.id for c in concepts}
    modules = _sanitize_modules(
        raw_modules=ai_output.get("modules", []),
        valid_paths=valid_paths,
        concept_ids=concept_ids,
        difficulty=difficulty,
    )

    completed = set(completed_lesson_ids or set())
    unlocked = compute_unlocked_lesson_ids(modules, completed)
    limitations = [
        str(item) for item in ai_output.get("limitations", []) if isinstance(item, str)
    ]

    return LearningPathResponse(
        repository_id=repository_id,
        repository=repo_data.repository,
        difficulty=difficulty,
        concepts=concepts,
        prerequisite_graph=prerequisite_graph,
        modules=modules,
        unlocked_lesson_ids=unlocked,
        completed_lesson_ids=sorted(completed),
        limitations=limitations,
    )


def evaluate_knowledge_check(
    learning_path: LearningPathResponse,
    lesson_id: str,
    answers: dict[str, int],
    completed_lesson_ids: set[str],
) -> KnowledgeCheckSubmitResponse | None:
    """Evaluate submitted knowledge-check answers for a lesson and update unlock state."""
    target_lesson: LearningLesson | None = None
    for mod in learning_path.modules:
        for lesson in mod.lessons:
            if lesson.id == lesson_id:
                target_lesson = lesson
                break
        if target_lesson:
            break

    if target_lesson is None:
        return None

    results: list[KnowledgeCheckQuestionResult] = []
    score = 0
    for q in target_lesson.knowledge_check:
        chosen = answers.get(q.id)
        is_correct = chosen == q.correct_index
        if is_correct:
            score += 1
        results.append(
            KnowledgeCheckQuestionResult(
                question_id=q.id,
                correct=is_correct,
                correct_index=q.correct_index,
                explanation=q.explanation,
            )
        )

    total = len(target_lesson.knowledge_check)
    passing_threshold = max(1, (total * 2 + 2) // 3) if total > 0 else 0
    passed = score >= passing_threshold

    updated_completed = set(completed_lesson_ids)
    if passed:
        updated_completed.add(lesson_id)

    unlocked = compute_unlocked_lesson_ids(learning_path.modules, updated_completed)

    return KnowledgeCheckSubmitResponse(
        lesson_id=lesson_id,
        passed=passed,
        score=score,
        total=total,
        results=results,
        unlocked_lesson_ids=unlocked,
        completed_lesson_ids=sorted(updated_completed),
    )
