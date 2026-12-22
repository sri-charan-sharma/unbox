"""Pydantic schemas for Phase 6 Intelligent Learning Path Engine."""

from typing import Literal
from pydantic import BaseModel, Field

DifficultyLevel = Literal["beginner", "intermediate", "advanced"]


class ExtractedConcept(BaseModel):
    """Deterministically extracted software engineering concept grounded in repo files."""

    id: str
    name: str
    category: str
    evidence_files: list[str] = Field(default_factory=list)
    evidence_summary: list[str] = Field(default_factory=list)
    prerequisites: list[str] = Field(default_factory=list)


class PrerequisiteEdge(BaseModel):
    """Directed edge in the concept prerequisite DAG."""

    source: str
    target: str


class CodeExample(BaseModel):
    """Repository code snippet referenced by a lesson."""

    file: str
    snippet: str
    note: str = ""


class KnowledgeCheckQuestion(BaseModel):
    """Interactive question testing comprehension of a lesson."""

    id: str
    question_type: Literal["multiple_choice", "code_comprehension", "application"]
    prompt: str
    code_snippet: str | None = None
    options: list[str] = Field(default_factory=list)
    correct_index: int = 0
    explanation: str
    referenced_files: list[str] = Field(default_factory=list)


class LearningLesson(BaseModel):
    """Structured lesson connecting general engineering concepts to repository code."""

    id: str
    title: str
    concept_id: str
    concept_introduction: str
    general_explanation: str
    repository_application: str
    code_examples: list[CodeExample] = Field(default_factory=list)
    why_it_works: str
    referenced_files: list[str] = Field(default_factory=list)
    knowledge_check: list[KnowledgeCheckQuestion] = Field(default_factory=list)


class LearningModule(BaseModel):
    """Progressive curriculum module containing ordered lessons."""

    id: str
    title: str
    learning_objectives: list[str] = Field(default_factory=list)
    concepts_covered: list[str] = Field(default_factory=list)
    prerequisites: list[str] = Field(default_factory=list)
    relevant_files: list[str] = Field(default_factory=list)
    difficulty: DifficultyLevel = "beginner"
    lessons: list[LearningLesson] = Field(default_factory=list)


class LearningPathResponse(BaseModel):
    """Full generated learning path with deterministic concepts and curriculum modules."""

    repository_id: str
    repository: str
    difficulty: DifficultyLevel
    concepts: list[ExtractedConcept] = Field(default_factory=list)
    prerequisite_graph: list[PrerequisiteEdge] = Field(default_factory=list)
    modules: list[LearningModule] = Field(default_factory=list)
    unlocked_lesson_ids: list[str] = Field(default_factory=list)
    completed_lesson_ids: list[str] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)


class LearningPathGenerateRequest(BaseModel):
    """Request payload to generate a learning path for an ingested repository."""

    repository_id: str = Field(..., min_length=3, max_length=300)
    difficulty: DifficultyLevel = "beginner"
    force_regenerate: bool = True


class SaveLearningPathRequest(BaseModel):
    """Request payload to save the current active learning path."""

    repository_id: str = Field(..., min_length=3, max_length=300)
    difficulty: DifficultyLevel = "beginner"
    title: str | None = Field(default=None, max_length=160)


class SavedLearningPathSummary(BaseModel):
    """Metadata summary for a user-saved learning path."""

    id: str
    title: str
    repository_id: str
    repository: str
    difficulty: DifficultyLevel
    saved_at: str
    module_count: int
    lesson_count: int
    completed_count: int


class KnowledgeCheckSubmitRequest(BaseModel):
    """Request payload to evaluate a lesson's knowledge check."""

    repository_id: str = Field(..., min_length=3, max_length=300)
    difficulty: DifficultyLevel = "beginner"
    lesson_id: str = Field(..., min_length=1, max_length=120)
    answers: dict[str, int] = Field(default_factory=dict)


class KnowledgeCheckQuestionResult(BaseModel):
    """Evaluation result for a single knowledge-check question."""

    question_id: str
    correct: bool
    correct_index: int
    explanation: str


class KnowledgeCheckSubmitResponse(BaseModel):
    """Evaluation summary and updated lesson unlock state."""

    lesson_id: str
    passed: bool
    score: int
    total: int
    results: list[KnowledgeCheckQuestionResult] = Field(default_factory=list)
    unlocked_lesson_ids: list[str] = Field(default_factory=list)
    completed_lesson_ids: list[str] = Field(default_factory=list)
