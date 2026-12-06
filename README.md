# RagTrace

RagTrace is a Retrieval-Augmented Generation (RAG) document research application that allows users to upload PDF documents, retrieve relevant information through semantic search, and ask questions using AI-generated answers grounded in document content.

The backend combines document processing, vector-based retrieval, and Claude-powered answer generation to provide contextual responses with source citations.

## Project Status

**Full application implemented and ready to deploy.** The React frontend and FastAPI backend support accounts, guests, and a read-only demo workspace with public-domain samples; PDF upload with private storage; semantic search; Claude answers with page-level citations; usage limits; and bot protection. See [Deployment](#deployment).

## Features

- **PDF Upload:** Upload PDF documents through a FastAPI endpoint.
- **Document Processing:** Extract text and page metadata from uploaded PDFs.
- **Text Chunking:** Split extracted text into smaller, manageable chunks.
- **Embedding Generation:** Generate semantic embeddings using Sentence Transformers.
- **Vector Storage:** Store document chunks and embeddings in PostgreSQL with pgvector.
- **Semantic Search:** Retrieve relevant document chunks using vector similarity.
- **Automated Ingestion:** Process uploaded documents through extraction, chunking, embedding, and storage.
- **AI-Powered Q&A:** Generate answers using Anthropic Claude based on retrieved document context.
- **Source Citations:** Include source document information, page numbers, and relevant excerpts in responses.
- **Retrieval Evaluation:** Evaluate retrieval performance using a test dataset and evaluation metrics.
- **Automated Testing:** Unit and integration tests using pytest.
- **Continuous Integration:** GitHub Actions runs automated checks and tests.

## Technology Stack

| Category | Technologies |
|---|---|
| Backend | Python, FastAPI |
| Database | PostgreSQL, pgvector |
| Local Database Environment | Supabase CLI, Docker |
| Document Processing | PyMuPDF |
| Embeddings | Sentence Transformers, all-MiniLM-L6-v2 |
| AI / LLM | Anthropic Claude API |
| Testing | pytest |
| Code Quality | Ruff |
| CI/CD | GitHub Actions |
| API Testing | Postman, Swagger UI |

**Planned:** React frontend and cloud deployment.

## System Architecture

```text
                 PDF Upload
                     |
                     v
             Document Processing
                     |
                     v
               Text Extraction
                     |
                     v
                Text Chunking
                     |
                     v
             Embedding Generation
                     |
                     v
           PostgreSQL + pgvector
                     |
                     v
               User Question
                     |
                     v
              Semantic Search
                     |
                     v
            Relevant Document Chunks
                     |
                     v
              Context Assembly
                     |
                     v
             Anthropic Claude API
                     |
                     v
             Grounded AI Response
                     |
                     v
             Source Citations
```

## Project Structure

```text
RagTrace/
├── .github/
│   └── workflows/
│       └── ci.yml
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   └── routes/
│   │   │       ├── documents.py
│   │   │       └── questions.py
│   │   ├── core/
│   │   │   └── config.py
│   │   ├── db/
│   │   │   ├── database.py
│   │   │   └── schema.sql
│   │   ├── services/
│   │   │   ├── answer_generation.py
│   │   │   ├── chunking.py
│   │   │   ├── document_ingestion.py
│   │   │   ├── document_processor.py
│   │   │   ├── embeddings.py
│   │   │   ├── rag_service.py
│   │   │   ├── retrieval_evaluation.py
│   │   │   ├── retrieval_evaluator.py
│   │   │   ├── semantic_search.py
│   │   │   └── vector_store.py
│   │   ├── evaluate_retrieval.py
│   │   └── main.py
│   ├── tests/
│   │   ├── fixtures/
│   │   │   └── retrieval_eval.json
│   │   ├── integration/
│   │   │   ├── check_database_connection.py
│   │   │   ├── test_document_ingestion_integration.py
│   │   │   ├── test_semantic_search_integration.py
│   │   │   └── test_vector_store_integration.py
│   │   └── [unit test files]
│   ├── requirements.txt
│   └── .env (local only, not committed)
├── supabase/
│   ├── migrations/
│   │   └── 20261203000000_initial_schema.sql
│   └── config.jsonc
├── README.md
└── docker-compose.yml
```

## Getting Started

### Prerequisites

- Python 3.11
- Docker Desktop
- Supabase CLI
- Git

### 1. Clone the repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd RagTrace
```

### 2. Start the local Supabase environment

From the project root:

```bash
supabase start
```

Check the local services:

```bash
supabase status
```

The local Supabase environment provides PostgreSQL and pgvector for development.

Supabase Studio is available at:

```text
http://localhost:54323
```

The local PostgreSQL database is available on port `54322`.

Apply any pending database migrations:

```bash
supabase migration up
```

### 3. Set up the Python environment

From the project root:

```bash
cd backend
python3.11 -m venv venv
source venv/bin/activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

### 4. Configure environment variables

Create a `.env` file inside the `backend/` directory.

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:54322/postgres

EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2

ANTHROPIC_API_KEY=your_anthropic_api_key
ANTHROPIC_MODEL=your_claude_model

# Supabase Auth: the backend checks sign-in tokens with this project's public keys.
SUPABASE_URL=http://127.0.0.1:54321

RETRIEVAL_TOP_K=3
```

Replace the Anthropic placeholders with your own API key and supported Claude model.

Every API request (except health checks) needs a Supabase sign-in token. The backend verifies it with the project's *public* signing keys (`SUPABASE_URL/auth/v1/.well-known/jwks.json`), so no Supabase secret is needed. Each user sees only their own documents plus the shared demo documents.

#### Optional: fake answers for development

Every real question uses Anthropic API credits. While working on the app, you can answer questions without calling Claude by adding this line to `backend/.env`:

```env
RAGTRACE_FAKE_ANSWERS=true
```

Document search still runs for real, so the retrieved passages and citations are genuine. Only the answer text is a placeholder, clearly labeled "Development mode: this is a fake answer. Claude was not called." No API key is needed in this mode. Remove the line (or set it to `false`) and restart the backend to get real answers again. Never enable it in a deployed environment.

**Important:** Never commit `.env` or expose API keys. The repository ignores local environment files.

### 5. Run the backend

From the `backend/` directory, with the virtual environment activated:

```bash
uvicorn app.main:app --reload
```

The API will run at:

```text
http://127.0.0.1:8000
```

Interactive API documentation:

```text
http://127.0.0.1:8000/docs
```

### 6. Run the frontend

Copy the example settings, then fill in your local Supabase values:

```bash
cd frontend
cp .env.example .env.local
npm install
```

Run `supabase status` from the repository root and copy the **API URL** and the **publishable (anon) key** into `frontend/.env.local` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. The publishable key is designed to be public; never use the secret (service role) key in the frontend. `.env.local` is ignored by git.

```bash
npm run dev
```

The app runs at `http://localhost:5173`. Visitors choose **Try the demo**, **Continue as guest** (both use Supabase anonymous sign-ins, enabled in `supabase/config.jsonc`), or **Sign in** with email and password. After changing `supabase/config.jsonc`, restart Supabase with `supabase stop && supabase start`.

### Claiming documents uploaded before accounts existed

Documents created before private documents were added have no owner, so nobody can see them. Sign up in the app, then assign them to your account from the `backend/` directory:

```bash
python -m scripts.claim_documents --email you@example.com         # preview
python -m scripts.claim_documents --email you@example.com --yes   # apply
```

It never marks documents as demo documents.

## Sample documents (demo workspace)

Every visitor (demo, guest, or account) can search five shared **sample documents**. They are read-only and marked **Sample** in the app, with a link to their source. All are public domain in the United States **and worldwide** (their authors died more than 100 years ago, or the publisher waived all rights with CC0), each PDF is far below the 10 MB upload limit, and none contains images.

| Title | Author | Genre | Source | Copyright |
| --- | --- | --- | --- | --- |
| *The Way to Wealth* | Benjamin Franklin (1706–1790) | Essay (personal finance and thrift) | [Project Gutenberg eBook #35508](https://www.gutenberg.org/ebooks/35508) | Public domain: the author died in 1790, more than 100 years ago. |
| *The Tell-Tale Heart* | Edgar Allan Poe (1809–1849) | Gothic horror (short story) | [Project Gutenberg eBook #2148](https://www.gutenberg.org/ebooks/2148) | Public domain: the author died in 1849, more than 100 years ago. |
| *The Gift of the Magi* | O. Henry (William Sydney Porter) (1862–1910) | Short story (holiday story with a twist ending) | [Project Gutenberg eBook #2776](https://www.gutenberg.org/ebooks/2776) | Public domain: the author died in 1910, more than 100 years ago. |
| *To Build a Fire* | Jack London (1876–1916) | Adventure / naturalist fiction (short story) | [Project Gutenberg eBook #2429](https://www.gutenberg.org/ebooks/2429) | Public domain: the author died in 1916, more than 100 years ago. |
| *The Digital Services Playbook* | U.S. Digital Service (United States Government) | Non-fiction (government technology and service design guidance) | [usds/playbook on GitHub](https://github.com/usds/playbook) | Public domain: CC0 1.0 Universal waiver stated by the publisher. |

Full provenance for each document is in [`backend/demo_documents/manifest.json`](backend/demo_documents/manifest.json): the exact source URL and retrieval date, the SHA-256 of the downloaded source, the edition or version used, where it was first published, translation (none; all were written in English), annotations and illustrations (none included), and every change made. Only the file format changed: the authors' words were extracted to `backend/demo_documents/text/` and laid out as text-only PDFs, and a test checks that each PDF's text matches word for word.

Load the samples into your database from the `backend/` directory:

```bash
python -m scripts.seed_demo              # loads samples that aren't loaded yet
python -m scripts.seed_demo --replace    # reloads all of them
```

To rebuild the PDFs from the texts (for example after a layout change): `python -m scripts.build_demo_pdfs`.

### Deployment settings

All optional; the defaults suit local development. Set them on the host for production (in `backend/.env` locally).

| Variable | Default | Purpose |
| --- | --- | --- |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | Frontend addresses allowed to call the API, comma-separated |
| `SUPABASE_URL` | `http://127.0.0.1:54321` | Your Supabase project's API URL (sign-in checks and PDF storage) |
| `SUPABASE_PUBLISHABLE_KEY` | *(none)* | The **publishable** key, the same public one the frontend uses. Required by hosted Supabase for PDF storage; the local stack doesn't need it. Never the secret key |
| `QUESTIONS_PER_USER_PER_HOUR` | `20` | Questions per user per hour (`0` = no limit) |
| `UPLOADS_PER_USER_PER_DAY` | `5` | Uploads per user per day (`0` = no limit) |
| `QUESTIONS_PER_DAY_SITE_WIDE` | `300` | Questions per UTC day for all users together (`0` = no limit) |
| `GUEST_DOCUMENT_HOURS` | `24` | Guest uploads are deleted after this many hours |
| `ANONYMOUS_USER_DAYS` | `30` | Unused guest/demo sign-ins (owning no documents) are removed after this many days |
| `CLEANUP_INTERVAL_MINUTES` | `60` | How often the server runs cleanup (`0` = off; run `python -m scripts.cleanup` instead) |

Only questions that call Claude count toward the question limits; suggested demo questions with a saved answer don't. Limits are stored in the database (`usage_events`), so they survive restarts. Over a limit, the API responds `429` with a `Retry-After` header and a message the app shows as is.

All public tables have row-level security enabled with no policies, so Supabase's public Data API (the publishable key used by the browser) can't read or change them; only the backend, which connects as the tables' owner, can.

### Where PDFs are kept

| Who uploaded it | The PDF | The extracted text |
| --- | --- | --- |
| Account | Private Supabase Storage bucket `documents`, in a folder named after the user | Kept |
| Guest | Not kept | Deleted after `GUEST_DOCUMENT_HOURS` |
| Sample (demo) | `backend/demo_documents/` | Kept |

The server's own disk isn't used, because Cloud Run wipes it whenever the server stops. The backend saves and reads files **as the signed-in user** (with their own access token), so the bucket's policies (`supabase/migrations/20261206000000_account_pdf_storage.sql`) decide what it may do: an account can only add, read, or delete files in its own folder; guests can't store files; the bucket is never public. No secret key is needed.

`GET /documents/{id}/file` downloads a PDF (the user's own uploads and the samples; someone else's document is a `404`), and the Documents page has a **Download PDF** button for each one. Documents uploaded by earlier versions, which kept PDFs in `backend/uploads/`, can still be downloaded while those files exist.

### Saved answers for the demo's suggested questions

So that clicking a suggested question costs no Anthropic credits, generate their answers once (about 1 cent with Claude Haiku). From `backend/`, with the samples loaded and a real Claude configuration:

```bash
python -m scripts.generate_demo_answers          # preview the questions
python -m scripts.generate_demo_answers --yes    # ask Claude and save demo_documents/saved_answers.json
```

A saved answer is only used when a fresh search returns exactly the passages it cites; otherwise Claude answers as usual.

## Database Setup

RagTrace uses PostgreSQL with the pgvector extension to store document chunks and their embeddings.

The local database is managed through the Supabase CLI and Docker.

Database schema and migration files:

- `backend/app/db/schema.sql`
- `supabase/migrations/20261203000000_initial_schema.sql`

The Supabase migration is used to initialize the database in a fresh local environment.

To stop the local Supabase services, run this command from the project root:

```bash
supabase stop
```

The local Supabase configuration and default credentials are intended for development only. They should not be exposed publicly or reused in production.

## Testing

Run the full test suite from the `backend/` directory:

```bash
python -m pytest -v
```

Run code quality checks:

```bash
ruff check app tests
```

Integration tests require the local database to be running.

Run the frontend unit and integration tests, linting, and production build from the `frontend/` directory:

```bash
npm test
npm run lint
npm run build
```

### End-to-end tests

The end-to-end tests drive a real browser (Playwright) through the full workflow: upload a PDF, see it Ready, ask a question, and check the answer's citations. From the `frontend/` directory:

```bash
npm run test:e2e
```

They need Docker running and port 5173 free (stop `npm run dev` first). The tests:

- start a throwaway Postgres + pgvector container on `127.0.0.1:54330` and delete it afterwards, so your real database is never used;
- run the real backend on port 8001 against a fake Anthropic API (`frontend/e2e/support/fake_anthropic.py`) with a dummy key, so no API key or credits are used;
- sign in through a fake Supabase Auth server (`frontend/e2e/support/fake_supabase_auth.py`), so your Supabase project is never touched;
- keep accounts' PDFs in that fake server's memory (it follows the real bucket's rules), and upload only the fictional PDFs in `frontend/e2e/fixtures/`.

The first run downloads Playwright's Chromium (`npx playwright install chromium`) and the `pgvector/pgvector` Docker image.

GitHub Actions runs three CI jobs on every pull request to `main` (`.github/workflows/ci.yml`):

- **Backend Tests:** Ruff and pytest, with a temporary Postgres + pgvector database.
- **Frontend Checks:** oxlint, the Vitest unit and integration tests, and the production build.
- **End-to-End Tests:** the Playwright workflow tests (runs after Frontend Checks pass). No API keys or secrets are needed.

## Deployment

RagTrace runs on free plans: the website on **Vercel**, the API as a Docker container on **Google Cloud Run** (`backend/Dockerfile`), and the database, sign-in, and PDF storage on **Supabase**, with **Cloudflare Turnstile** keeping bots out of sign-in. **[docs/deployment.md](docs/deployment.md)** walks through the setup step by step.

After the one-time setup:

- **Deploy backend** (`.github/workflows/deploy-backend.yml`) builds the image and deploys it to Cloud Run whenever CI passes on `main`. GitHub signs in to Google Cloud with a short-lived token (Workload Identity Federation), so no Google key is stored in GitHub; the Anthropic API key and database URL live only in Google Secret Manager.
- Vercel rebuilds the website on every merge to `main`.
- **Keep active** (`.github/workflows/keep-active.yml`) calls the API's `/health/db` every 3 days, so the free Supabase project doesn't pause.
- Cloud Run stops the server when nobody uses it (so it stays within the free allowance) and starts it on the next request; the app shows "Waking up the RagTrace server…" meanwhile and continues on its own.

To try the container locally (from `backend/`): `docker build -t ragtrace-api .` then `docker run --rm -p 8080:8080 --env-file .env ragtrace-api`. On start it loads any missing sample documents, then serves the API on port 8080.

## Development Workflow

RagTrace follows a feature-branch Git workflow:

1. Create a feature branch from `main`.
2. Implement and test the feature.
3. Run Ruff and pytest.
4. Commit and push changes.
5. Open a pull request targeting `main`.
6. Allow GitHub Actions to run CI checks.
7. Merge the pull request after successful checks.

## Roadmap

### Completed

- [x] FastAPI backend setup
- [x] PDF upload endpoint
- [x] PDF text extraction
- [x] Text chunking
- [x] Embedding generation
- [x] PostgreSQL and pgvector integration
- [x] Semantic document retrieval
- [x] Automated document ingestion pipeline
- [x] Claude-powered question answering
- [x] Context-grounded answer generation
- [x] Source citations and page metadata
- [x] Retrieval evaluation
- [x] Unit and integration testing
- [x] GitHub Actions CI
- [x] Local Supabase development environment and database migrations
- [x] React frontend
- [x] Document upload and management interface
- [x] Interactive question-and-answer interface
- [x] Accounts, guests, and a read-only demo workspace
- [x] End-to-end application testing
- [x] Production configuration and security (usage limits, private PDF storage, bot protection)
- [x] Deployment setup (Vercel, Google Cloud Run, Supabase)

### Planned

- [ ] Email confirmation for new accounts
- [ ] Keep a guest's work when they create an account

## Project Goals

RagTrace is a hands-on project focused on building practical experience with:

- Retrieval-Augmented Generation (RAG)
- Large Language Model (LLM) integration
- Semantic search and vector databases
- Backend API development
- Database design and migrations
- Automated testing and CI/CD
- Cloud deployment and application architecture