# RagTrace

**An AI-powered document research application using Retrieval-Augmented Generation (RAG).**

RagTrace is a document research application designed to help users extract information from PDFs and retrieve relevant passages through semantic search. It combines document processing, text chunking, embedding generation, and vector similarity search to build the foundation for AI-powered question answering.

The project is being developed as a full-stack application, with an emphasis on learning and implementing backend engineering, machine learning, database systems, and AI integration.

> **Project status:** Backend development in progress. The core document processing and semantic retrieval components have been implemented. Automated document ingestion and AI-generated responses are planned.

---

## Table of Contents

- [Overview](#overview)
- [Current Features](#current-features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Database Setup](#database-setup)
- [Testing](#testing)
- [Development Workflow](#development-workflow)
- [Roadmap](#roadmap)

---

## Overview

Researching information across lengthy documents can be time-consuming. RagTrace aims to simplify this process by making document content searchable through semantic retrieval and, eventually, conversational AI.

Rather than relying exclusively on keyword matching, RagTrace uses vector embeddings to represent text semantically. This allows the application to retrieve document passages based on their relevance to a user's query.

The long-term goal is to allow users to upload documents, ask questions in natural language, and receive AI-generated answers supported by references to the original sources.

## Current Features

The following backend components have been implemented:

- **PDF Upload:** API endpoint for uploading PDF documents with file validation.
- **PDF Text Extraction:** Extracts text and page numbers from uploaded PDFs using PyMuPDF.
- **Token-Based Text Chunking:** Splits extracted text into manageable chunks using `tiktoken`, with configurable chunk sizes and overlap.
- **Embedding Generation:** Converts text chunks and search queries into numerical vector representations using Sentence Transformers.
- **Vector Storage:** Stores document metadata, text chunks, and 384-dimensional embeddings in PostgreSQL using pgvector.
- **Semantic Retrieval:** Retrieves relevant document passages using cosine similarity, with support for document-specific filtering and configurable result limits.
- **Automated Testing:** Unit and integration tests using pytest.
- **Continuous Integration:** GitHub Actions workflow for running backend tests and Ruff code quality checks.

## Technology Stack

| Category | Technologies |
|---|---|
| Backend | Python, FastAPI |
| Machine Learning | Sentence Transformers, PyTorch |
| Embeddings | `all-MiniLM-L6-v2` |
| Text Processing | PyMuPDF, tiktoken |
| Database | PostgreSQL 16, pgvector |
| Database Driver | psycopg 3 |
| Testing | pytest |
| Code Quality | Ruff |
| Containerization | Docker, Docker Compose |
| API Testing | Postman |
| CI/CD | GitHub Actions |
| Version Control | Git, GitHub |

**Planned technologies**

- Frontend: React
- AI-powered answer generation: Anthropic Claude API
- Hosted database and authentication: Supabase

## System Architecture

The current backend consists of independently developed services that form the foundation of the document retrieval workflow.

```mermaid
flowchart TD
    A[PDF Upload Endpoint] --> B[PDF Text Extraction]
    B --> C[Text Chunking]
    C --> D[Embedding Generation]
    D --> E[PostgreSQL + pgvector]
    F[User Search Query] --> G[Query Embedding]
    G --> H[Semantic Retrieval]
    E --> H
    H --> I[Relevant Document Chunks]
```

**Current implementation:** The individual processing and retrieval services have been implemented and tested. Connecting the upload endpoint to the complete ingestion workflow is the next development milestone.

### Semantic Retrieval

RagTrace uses cosine similarity to compare a search query's embedding against stored document chunk embeddings.

The embedding model, `sentence-transformers/all-MiniLM-L6-v2`, produces 384-dimensional vectors.

PostgreSQL with pgvector provides vector storage and similarity search capabilities.

Retrieved results include relevant document information such as:

- Original filename
- Document ID
- Extracted text
- Page number
- Chunk index
- Similarity score

## Project Structure

```text
RagTrace/
├── .github/
│   └── workflows/
│       └── ci.yml
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   └── routes/
│   │   │       └── documents.py
│   │   ├── db/
│   │   │   ├── database.py
│   │   │   └── schema.sql
│   │   ├── services/
│   │   │   ├── document_processor.py
│   │   │   ├── chunking.py
│   │   │   ├── embeddings.py
│   │   │   ├── vector_store.py
│   │   │   └── semantic_search.py
│   │   └── main.py
│   │
│   ├── tests/
│   │   ├── integration/
│   │   │   ├── check_database_connection.py
│   │   │   ├── test_semantic_search_integration.py
│   │   │   └── test_vector_store_integration.py
│   │   ├── test_main.py
│   │   ├── test_document_processor.py
│   │   ├── test_chunking.py
│   │   ├── test_embeddings.py
│   │   ├── test_vector_store.py
│   │   └── test_semantic_search.py
│   │
│   ├── uploads/
│   ├── requirements.txt
│   └── .env
│
├── docker-compose.yml
└── README.md
```

*The structure above reflects the current backend organization. Additional frontend and application components will be added as development progresses.*

## Getting Started

### Prerequisites

Install the following before setting up the project:

- Python 3.11
- Docker Desktop
- Git
- A code editor such as Visual Studio Code

### 1. Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd RagTrace
```

### 2. Start PostgreSQL

Start the local PostgreSQL database using Docker Compose:

```bash
docker compose up -d
```

Verify that the database container is running:

```bash
docker ps
```

### 3. Set Up the Python Environment

Navigate to the backend directory:

```bash
cd backend
```

Create a virtual environment:

```bash
python3.11 -m venv venv
```

Activate it:

**macOS / Linux**

```bash
source venv/bin/activate
```

Install dependencies:

```bash
python -m pip install --upgrade pip
pip install -r requirements.txt
```

### 4. Configure Environment Variables

Create a `.env` file inside the `backend/` directory.

Add the following configuration:

```env
DATABASE_URL=postgresql://ragtrace:ragtrace_dev_password@localhost:5433/ragtrace
EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2
```

Never commit your `.env` file or expose database credentials in your repository.

### 5. Initialize the Database

From the `backend/` directory, run:

```bash
psql "$DATABASE_URL" -f app/db/schema.sql
```

This initializes the database schema and enables the pgvector extension.

### 6. Verify the Database Connection

Run:

```bash
PYTHONPATH=. python tests/integration/check_database_connection.py
```

A successful connection should display the PostgreSQL version.

---

## Environment Variables

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `EMBEDDING_MODEL` | Sentence Transformers embedding model |

Additional environment variables will be introduced as AI integration and other application features are developed.

## Database Setup

RagTrace currently uses PostgreSQL 16 with the pgvector extension.

The database includes two primary tables:

### `documents`

Stores document metadata, including:

- Document ID
- Original filename
- File type
- Storage path
- Creation timestamp

### `document_chunks`

Stores extracted document passages and their associated embeddings, including:

- Chunk ID
- Document ID
- Extracted content
- 384-dimensional embedding
- Page number
- Chunk index
- Creation timestamp

The relationship between these tables allows document chunks to be associated with their original uploaded documents.

An HNSW index using cosine distance supports vector similarity search.

## Testing

RagTrace uses pytest for unit and integration testing.

### Run the Backend Test Suite

From the `backend/` directory:

```bash
python -m pytest tests/ -v
```

### Run Unit Tests

```bash
python -m pytest tests/ -v --ignore=tests/integration
```

### Run Integration Tests

Integration tests require a running PostgreSQL database with the RagTrace schema initialized.

```bash
python -m pytest tests/integration/ -v
```

### Run Code Quality Checks

```bash
ruff check app tests
```

### Continuous Integration

GitHub Actions automatically runs backend tests and Ruff checks on pushes to `main` and pull requests targeting `main`.

The CI workflow provisions a PostgreSQL instance with pgvector for integration testing.

## Development Workflow

RagTrace follows a feature-branch development workflow.

1. Start from the latest `main` branch.
2. Create a dedicated feature branch.
3. Implement the feature and corresponding tests.
4. Run pytest and Ruff locally.
5. Commit and push changes.
6. Open a pull request targeting `main`.
7. Review CI results before merging.

Example:

```bash
git switch main
git pull origin main

git switch -c feat/your-feature-name
```

## Roadmap

RagTrace is actively being developed. The following milestones represent the planned direction of the project.

- [x] Backend foundation and database configuration
- [x] PDF upload endpoint and validation
- [x] PDF text extraction
- [x] Token-based text chunking
- [x] Embedding generation
- [x] PostgreSQL vector storage
- [x] Semantic document retrieval
- [ ] Automated document ingestion pipeline
- [ ] Claude-powered question answering
- [ ] Context-grounded responses
- [ ] Source citations with document names and page numbers
- [ ] React frontend
- [ ] Document library and upload interface
- [ ] Conversational research interface
- [ ] Supabase integration
- [ ] Application deployment

---

## Project Goals

Through RagTrace, the goal is to develop practical experience with:

- Designing and building REST APIs.
- Developing modular backend services.
- Implementing machine learning and embedding pipelines.
- Working with vector databases and semantic search.
- Integrating large language models into applications.
- Writing unit and integration tests.
- Implementing CI workflows and professional Git practices.
- Building and deploying full-stack AI applications.

**RagTrace is a work in progress.**