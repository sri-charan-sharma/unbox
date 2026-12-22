from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.auth import router as auth_router
from app.api.github import router as github_router
from app.api.interview import router as interview_router
from app.api.learning import router as learning_router
from app.api.repos import router as repos_router
from app.core.config import settings

app = FastAPI(
    title="UNBOX API",
    description="Backend engine for understanding software projects.",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.ALLOWED_ORIGINS),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["*"],
)


@app.middleware("http")
async def verify_origin_for_mutations(request: Request, call_next):
    """Block cross-origin mutating requests from untrusted browser origins."""
    if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        origin = request.headers.get("origin")
        if origin and origin.rstrip("/") not in settings.ALLOWED_ORIGINS:
            return JSONResponse(
                status_code=403,
                content={"detail": "Cross-origin request blocked."},
            )
    return await call_next(request)

app.include_router(auth_router)
app.include_router(github_router)
app.include_router(repos_router)
app.include_router(learning_router)
app.include_router(interview_router)

@app.get("/")
def home():
    return {
        "message": "Welcome to UNBOX",
        "status": "running"
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy"
    }