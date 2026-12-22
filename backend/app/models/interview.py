"""Pydantic schemas for Interview Prep mode."""

from typing import Literal
from pydantic import BaseModel, Field

InterviewDifficulty = Literal["beginner", "intermediate", "advanced"]


class InterviewQuestion(BaseModel):
    """Project-specific open-ended interview question."""

    id: str
    topic: str
    difficulty: InterviewDifficulty
    question: str
    interviewer_intent: str
    focus_files: list[str] = Field(default_factory=list)


class InterviewGenerateRequest(BaseModel):
    """Request payload to generate interview questions for an ingested repository."""

    repository_id: str = Field(..., min_length=3, max_length=300)
    difficulty: InterviewDifficulty = "intermediate"


class InterviewGenerateResponse(BaseModel):
    """Generated set of project-specific interview questions."""

    repository_id: str
    difficulty: InterviewDifficulty
    questions: list[InterviewQuestion] = Field(default_factory=list)


class InterviewEvaluateRequest(BaseModel):
    """Request payload to evaluate a user's open-ended interview explanation."""

    repository_id: str = Field(..., min_length=3, max_length=300)
    question_id: str = Field(..., min_length=1, max_length=120)
    question: str = Field(..., min_length=5, max_length=2000)
    focus_files: list[str] = Field(default_factory=list, max_length=20)
    difficulty: InterviewDifficulty = "intermediate"
    user_answer: str = Field(..., min_length=10, max_length=4000)


class InterviewEvaluateResponse(BaseModel):
    """AI critique and follow-up question grounded in repository code."""

    question_id: str
    score: int = Field(..., ge=1, le=10)
    verdict: Literal["strong", "partial", "needs_work"]
    what_you_nailed: list[str] = Field(default_factory=list)
    what_you_missed: list[str] = Field(default_factory=list)
    model_answer_summary: str
    follow_up_question: str
    supporting_files: list[str] = Field(default_factory=list)
