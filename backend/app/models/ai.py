"""Pydantic schemas for Phase 5 AI codebase understanding."""

from pydantic import BaseModel, Field


class ConversationTurn(BaseModel):
    """A previous question/answer turn for follow-up context."""

    question: str = Field(..., min_length=1, max_length=2000)
    answer: str = Field(..., min_length=1, max_length=8000)


class RepoAskRequest(BaseModel):
    """Request payload for asking a question about an ingested repository."""

    repository_id: str = Field(..., min_length=3, max_length=300)
    question: str = Field(..., min_length=3, max_length=2000)
    focus_files: list[str] = Field(default_factory=list, max_length=20)
    history: list[ConversationTurn] = Field(default_factory=list, max_length=10)


class RepoAskResponse(BaseModel):
    """Evidence-grounded response from the AI codebase understanding engine."""

    repository_id: str
    question: str
    answer: str
    supporting_files: list[str] = Field(default_factory=list)
    context_files_used: list[str] = Field(default_factory=list)
    verified_facts: list[str] = Field(default_factory=list)
    inferences: list[str] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)
    confidence: str = "medium"
