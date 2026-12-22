from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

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