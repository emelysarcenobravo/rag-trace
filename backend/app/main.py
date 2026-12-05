import psycopg
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.demo import router as demo_router
from app.api.routes.documents import router as documents_router
from app.api.routes.questions import router as questions_router
from app.db.database import test_connection

app = FastAPI(
    title="RagTrace API",
    description="AI-powered document research assistant",
    version="1.0.0"
)

app.include_router(
    documents_router,
    prefix="/documents",
    tags=["documents"],
)

app.include_router(
    questions_router,
    prefix="/questions",
    tags=["questions"],
)

app.include_router(
    demo_router,
    prefix="/demo",
    tags=["demo"],
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


@app.get("/")
def root():
    return {"message": "RagTrace API is running"}


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.get("/health/db")
def database_health():
    try:
        version = test_connection()

        return {
            "status": "connected",
            "database": "PostgreSQL",
            "version": version
        }

    except psycopg.Error:
        raise HTTPException(
            status_code=503,
            detail="Database connection failed."
        )