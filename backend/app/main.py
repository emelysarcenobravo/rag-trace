import asyncio
import logging
from contextlib import asynccontextmanager

import psycopg
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.demo import router as demo_router
from app.api.routes.documents import router as documents_router
from app.api.routes.questions import router as questions_router
from app.core.settings import allowed_origins, cleanup_interval_minutes
from app.db.database import test_connection
from app.services.cleanup import run_cleanup

# Show the app's own log messages (e.g. "Cleanup finished: ...") in the
# server output, which is where Hugging Face Spaces shows logs. The HTTP
# client's per-request lines are left out: they'd log every Storage URL.
logging.basicConfig(level=logging.INFO, format="%(levelname)s:     %(name)s: %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)

logger = logging.getLogger(__name__)


async def run_cleanup_periodically(interval_minutes: int) -> None:
    """Run cleanup now and then every interval; a failure is logged, never fatal."""
    while True:
        try:
            await asyncio.to_thread(run_cleanup)
        except Exception:
            logger.exception("Cleanup failed; it will run again next interval.")
        await asyncio.sleep(interval_minutes * 60)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    interval = cleanup_interval_minutes()
    task = asyncio.create_task(run_cleanup_periodically(interval)) if interval else None
    yield
    if task is not None:
        task.cancel()


app = FastAPI(
    lifespan=lifespan,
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
    # Set CORS_ALLOWED_ORIGINS to the deployed frontend's address.
    allow_origins=allowed_origins(),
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