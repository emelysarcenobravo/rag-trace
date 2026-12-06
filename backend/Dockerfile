# The RagTrace API as a container, deployed to Google Cloud Run by
# .github/workflows/deploy-backend.yml.
#
# Cloud Run sends traffic to the port in $PORT (8080). No secrets are built
# into the image: the API key, database URL, and other settings are given to
# the container when it starts (Cloud Run settings and Secret Manager).
#
# Build and run locally (from backend/):
#   docker build -t ragtrace-api .
#   docker run --rm -p 8080:8080 --env-file .env ragtrace-api

FROM python:3.11-slim

# Run as an ordinary user, not root, and work in its home.
RUN useradd --create-home --uid 1000 user
USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/home/user/.cache/huggingface
WORKDIR /home/user/app

# The CPU-only build of PyTorch: the server has no GPU, and the default build
# adds several GB of GPU libraries. requirements.txt then finds torch installed.
RUN pip install --user torch --index-url https://download.pytorch.org/whl/cpu
COPY --chown=user requirements.txt .
RUN pip install --user -r requirements.txt

# Download the embedding model now, so starting the server never has to.
RUN python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('sentence-transformers/all-MiniLM-L6-v2')"
ENV HF_HUB_OFFLINE=1

COPY --chown=user . .

EXPOSE 8080
CMD ["sh", "start.sh"]
