# The RagTrace API as a container, for Hugging Face Spaces (Docker SDK).
#
# Hugging Face runs it as user 1000 and sends traffic to port 7860.
# No secrets are built into the image: the API key, database URL, and other
# settings come from the Space's "Variables and secrets" at run time.
#
# Build and run locally (from backend/):
#   docker build -t ragtrace-api .
#   docker run --rm -p 7860:7860 --env-file .env ragtrace-api

FROM python:3.11-slim

# Hugging Face Spaces run containers as user 1000; create it and work in its home.
RUN useradd --create-home --uid 1000 user
USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/home/user/.cache/huggingface
WORKDIR /home/user/app

# The CPU-only build of PyTorch: the Space has no GPU, and the default build
# adds several GB of GPU libraries. requirements.txt then finds torch installed.
RUN pip install --user torch --index-url https://download.pytorch.org/whl/cpu
COPY --chown=user requirements.txt .
RUN pip install --user -r requirements.txt

# Download the embedding model now, so starting the server never has to.
RUN python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('sentence-transformers/all-MiniLM-L6-v2')"
ENV HF_HUB_OFFLINE=1

COPY --chown=user . .

EXPOSE 7860
CMD ["sh", "start.sh"]
