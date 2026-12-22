"""AI-powered technical interview question generator and answer evaluator."""

from app.analyzers.concept_extractor import extract_concepts_and_prerequisites
from app.models.ingestion import RepoIngestResponse
from app.models.interview import (
    InterviewDifficulty,
    InterviewEvaluateRequest,
    InterviewEvaluateResponse,
    InterviewGenerateResponse,
    InterviewQuestion,
)
from app.services.ai_understanding_service import call_gemini_model
from app.services.context_builder import build_repository_context

INTERVIEW_DIFFICULTY_GUIDANCE: dict[InterviewDifficulty, str] = {
    "beginner": (
        "Ask BEGINNER-level interview questions: explain what key files do, "
        "how components or endpoints are structured, and basic request/response flow."
    ),
    "intermediate": (
        "Ask INTERMEDIATE-level interview questions: walk through end-to-end data flow, "
        "state management, error handling, and how frontend/backend/database modules interact."
    ),
    "advanced": (
        "Ask ADVANCED-level interview questions: defend architectural trade-offs, "
        "security boundaries, failure modes, performance bottlenecks, and how to scale or refactor."
    ),
}

GENERATE_QUESTIONS_PROMPT = """You are a senior software engineering interviewer conducting a deep project walkthrough on the candidate's own repository.
Rules:
1. Generate 4 to 5 realistic, open-ended interview questions grounded strictly in the provided repository files and architecture.
2. NEVER invent files, functions, or features not present in the context.
3. Return ONLY valid JSON matching this schema:
{
  "questions": [
    {
      "id": "iq_1",
      "topic": "Short topic label",
      "question": "Specific interview question referencing real files or features",
      "interviewer_intent": "What engineering skill or understanding this tests",
      "focus_files": ["exact/path/to/file"]
    }
  ]
}"""

EVALUATE_ANSWER_PROMPT = """You are a senior software engineering interviewer evaluating a candidate's verbal/written explanation of their own repository.
Rules:
1. Grade the candidate's answer strictly against the provided repository code and architecture.
2. Never invent code or behavior not present in the context.
3. Be constructive, specific, and direct.
4. Return ONLY valid JSON matching this schema:
{
  "score": 1 to 10 integer,
  "verdict": "strong" | "partial" | "needs_work",
  "what_you_nailed": ["specific accurate points the candidate explained"],
  "what_you_missed": ["important details, files, edge cases, or trade-offs omitted or wrong"],
  "model_answer_summary": "concise example of a strong interview answer citing exact files",
  "follow_up_question": "a realistic next interview follow-up question based on their answer",
  "supporting_files": ["exact/path/to/file"]
}"""


async def generate_interview_questions(
    repository_id: str,
    repo_data: RepoIngestResponse,
    difficulty: InterviewDifficulty,
) -> InterviewGenerateResponse:
    """Generate project-specific interview questions grounded in repository evidence."""
    concepts, _ = extract_concepts_and_prerequisites(repo_data)
    focus_files = [
        path for c in concepts for path in c.evidence_files[:2]
    ][:10]
    context_text, _ = build_repository_context(
        repo_data=repo_data,
        question=f"Generate {difficulty} technical interview questions about architecture, data flow, auth, and core features.",
        focus_files=focus_files,
    )
    user_prompt = (
        f"{context_text}\n\n"
        f"DIFFICULTY: {difficulty}\n"
        f"GUIDANCE: {INTERVIEW_DIFFICULTY_GUIDANCE[difficulty]}"
    )

    ai_output = await call_gemini_model(
        system_prompt=GENERATE_QUESTIONS_PROMPT,
        user_prompt=user_prompt,
    )

    valid_paths = {f.path for f in repo_data.files}
    questions: list[InterviewQuestion] = []
    for idx, raw in enumerate(ai_output.get("questions", [])):
        if not isinstance(raw, dict):
            continue
        q_text = str(raw.get("question") or "").strip()
        if not q_text:
            continue
        q_files = [
            str(p)
            for p in raw.get("focus_files", [])
            if isinstance(p, str) and p in valid_paths
        ]
        questions.append(
            InterviewQuestion(
                id=str(raw.get("id") or f"iq_{idx + 1}"),
                topic=str(raw.get("topic") or "Project Walkthrough"),
                difficulty=difficulty,
                question=q_text,
                interviewer_intent=str(
                    raw.get("interviewer_intent")
                    or "Tests understanding of implementation and data flow."
                ),
                focus_files=q_files,
            )
        )

    return InterviewGenerateResponse(
        repository_id=repository_id,
        difficulty=difficulty,
        questions=questions,
    )


async def evaluate_interview_answer(
    repo_data: RepoIngestResponse,
    payload: InterviewEvaluateRequest,
) -> InterviewEvaluateResponse:
    """Evaluate a user's open-ended explanation against actual repository code."""
    context_text, _ = build_repository_context(
        repo_data=repo_data,
        question=payload.question,
        focus_files=payload.focus_files,
    )
    user_prompt = (
        f"{context_text}\n\n"
        f"DIFFICULTY: {payload.difficulty}\n"
        f"INTERVIEW_QUESTION: {payload.question}\n"
        f"CANDIDATE_ANSWER:\n{payload.user_answer}"
    )

    ai_output = await call_gemini_model(
        system_prompt=EVALUATE_ANSWER_PROMPT,
        user_prompt=user_prompt,
    )

    raw_score = ai_output.get("score", 5)
    score = raw_score if isinstance(raw_score, int) else 5
    score = max(1, min(10, score))

    verdict = str(ai_output.get("verdict") or "partial").lower()
    if verdict not in {"strong", "partial", "needs_work"}:
        verdict = "strong" if score >= 8 else "partial" if score >= 5 else "needs_work"

    valid_paths = {f.path for f in repo_data.files}
    supporting = [
        str(p)
        for p in ai_output.get("supporting_files", [])
        if isinstance(p, str) and p in valid_paths
    ]
    for fp in payload.focus_files:
        if fp in valid_paths and fp not in supporting:
            supporting.append(fp)

    return InterviewEvaluateResponse(
        question_id=payload.question_id,
        score=score,
        verdict=verdict,
        what_you_nailed=[
            str(x) for x in ai_output.get("what_you_nailed", []) if isinstance(x, str)
        ],
        what_you_missed=[
            str(x) for x in ai_output.get("what_you_missed", []) if isinstance(x, str)
        ],
        model_answer_summary=str(ai_output.get("model_answer_summary") or "").strip(),
        follow_up_question=str(ai_output.get("follow_up_question") or "").strip(),
        supporting_files=supporting,
    )
