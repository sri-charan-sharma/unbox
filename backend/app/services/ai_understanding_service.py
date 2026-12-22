"""AI codebase understanding service powered by the configured Gemini API."""

import asyncio
import json

import httpx

from app.core.config import settings
from app.models.ai import ConversationTurn, RepoAskResponse
from app.models.ingestion import RepoIngestResponse
from app.services.context_builder import build_repository_context

SYSTEM_PROMPT = """You are UNBOX, an evidence-grounded software engineering learning assistant.
Your sole purpose is to help developers understand an existing repository accurately using ONLY the provided repository context.
Rules:
1. Ground every factual claim in the provided files, imports, entry points, dependencies, or architecture layers.
2. Cite exact file paths in supporting_files and in your explanation.
3. Never invent files, functions, classes, endpoints, or dependencies that are not present in the context.
4. Separate directly observed facts (verified_facts) from reasonable architectural inferences (inferences).
5. If the provided context is insufficient to answer part of the question, state that clearly in limitations and answer.
6. Return valid JSON matching this schema:
{
  "answer": "clear, structured explanation",
  "supporting_files": ["exact/path/to/file"],
  "verified_facts": ["fact directly observed in the provided context"],
  "inferences": ["reasonable inference based on the evidence"],
  "limitations": ["any gaps or missing files in the provided context"],
  "confidence": "high" | "medium" | "low"
}"""


class AIUnderstandingError(RuntimeError):
    """Raised when the AI provider request fails or is misconfigured."""

    def __init__(self, status_code: int, detail: str) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def _parse_json_object(raw_text: str) -> dict:
    """Parse a JSON object from Gemini output, tolerating fences and wrapper text."""
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        lines = cleaned.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        cleaned = "\n".join(lines).strip()

    candidates = [cleaned]
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end > start:
        candidates.append(cleaned[start : end + 1])

    for candidate in candidates:
        try:
            parsed = json.loads(candidate, strict=False)
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError:
            continue

    raise AIUnderstandingError(
        status_code=502,
        detail="AI provider returned invalid JSON output.",
    )


async def call_gemini_model(
    system_prompt: str,
    user_prompt: str,
) -> dict:
    """Invoke the configured Gemini model and return parsed JSON output."""
    if not settings.GEMINI_API_KEY:
        raise AIUnderstandingError(
            status_code=503,
            detail="AI provider is not configured. Set GEMINI_API_KEY in backend/.env.",
        )

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.GEMINI_MODEL}:generateContent"
    )
    headers = {
        "Content-Type": "application/json",
        "x-goog-api-key": settings.GEMINI_API_KEY,
    }
    payload = {
        "system_instruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.2,
            "maxOutputTokens": 16384,
            "responseMimeType": "application/json",
        },
    }

    try:
        async with httpx.AsyncClient(timeout=settings.AI_TIMEOUT_SECONDS) as client:
            response = await client.post(url, headers=headers, json=payload)
            if response.status_code == 503:
                await asyncio.sleep(2.0)
                response = await client.post(url, headers=headers, json=payload)
    except httpx.RequestError as exc:
        raise AIUnderstandingError(
            status_code=502,
            detail="Unable to reach AI provider. Please try again.",
        ) from exc

    if response.status_code in {401, 403}:
        raise AIUnderstandingError(
            status_code=502,
            detail="AI provider rejected the configured API credentials.",
        )
    if response.status_code == 429:
        raise AIUnderstandingError(
            status_code=429,
            detail="AI provider rate limit exceeded. Please wait and try again.",
        )
    if response.status_code == 404:
        raise AIUnderstandingError(
            status_code=502,
            detail=f"Configured AI model '{settings.GEMINI_MODEL}' is unavailable.",
        )
    if response.status_code != 200:
        raise AIUnderstandingError(
            status_code=502,
            detail=f"AI provider returned unexpected status {response.status_code}.",
        )

    data = response.json()
    try:
        raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError, TypeError) as exc:
        raise AIUnderstandingError(
            status_code=502,
            detail="AI provider returned an empty or unexpected response format.",
        ) from exc

    return _parse_json_object(raw_text)


def _build_user_prompt(
    context_text: str,
    question: str,
    history: list[ConversationTurn],
) -> str:
    parts = [context_text]
    if history:
        history_lines = [
            f"Previous Q: {turn.question}\nPrevious A: {turn.answer[:1000]}"
            for turn in history[-5:]
        ]
        parts.append("CONVERSATION_HISTORY:\n" + "\n\n".join(history_lines))
    parts.append(f"USER_QUESTION:\n{question}")
    return "\n\n".join(parts)


async def answer_repository_question(
    repository_id: str,
    repo_data: RepoIngestResponse,
    question: str,
    focus_files: list[str] | None = None,
    history: list[ConversationTurn] | None = None,
) -> RepoAskResponse:
    """Answer a question about an ingested repository grounded in its evidence."""
    context_text, context_files_used = build_repository_context(
        repo_data=repo_data,
        question=question,
        focus_files=focus_files,
    )
    user_prompt = _build_user_prompt(
        context_text=context_text,
        question=question,
        history=history or [],
    )

    ai_result = await call_gemini_model(
        system_prompt=SYSTEM_PROMPT,
        user_prompt=user_prompt,
    )

    valid_paths = {f.path for f in repo_data.files}
    raw_supporting = ai_result.get("supporting_files", [])
    supporting_files = [
        p for p in raw_supporting if isinstance(p, str) and p in valid_paths
    ]

    confidence = str(ai_result.get("confidence", "medium")).lower()
    if confidence not in {"high", "medium", "low"}:
        confidence = "medium"

    return RepoAskResponse(
        repository_id=repository_id,
        question=question,
        answer=str(ai_result.get("answer", "")).strip()
        or "Insufficient repository evidence to answer this question.",
        supporting_files=supporting_files,
        context_files_used=context_files_used,
        verified_facts=[
            str(x) for x in ai_result.get("verified_facts", []) if isinstance(x, str)
        ],
        inferences=[
            str(x) for x in ai_result.get("inferences", []) if isinstance(x, str)
        ],
        limitations=[
            str(x) for x in ai_result.get("limitations", []) if isinstance(x, str)
        ],
        confidence=confidence,
    )
