#!/bin/sh
# Starts the API in the container (see Dockerfile).
#
# First loads any sample documents that aren't in the database yet (each is
# checked against its SHA-256 in demo_documents/manifest.json). If the
# database can't be reached, the server still starts; samples load next time.
python -m scripts.seed_demo || echo "Couldn't load the sample documents now; starting the server anyway."

exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-7860}"
