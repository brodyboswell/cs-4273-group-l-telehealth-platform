# syntax=docker/dockerfile:1
# Container for hosting the voice agent on LiveKit Cloud (lk agent create /
# lk agent deploy, run from this voice-agent/ folder). Based on LiveKit's pip
# template (docs.livekit.io/deploy/agents/builds), pinned to Python 3.13 to
# match local development. LIVEKIT_URL / LIVEKIT_API_KEY / LIVEKIT_API_SECRET
# are injected by LiveKit Cloud; everything else comes from the agent's
# secrets (see docs/voice-agent.md, "Hosting the voice online").
ARG PYTHON_VERSION=3.13
FROM python:${PYTHON_VERSION}-slim AS base
ENV PYTHONUNBUFFERED=1
ENV PIP_DISABLE_PIP_VERSION_CHECK=1

FROM base AS build
RUN apt-get update && apt-get install -y gcc g++ python3-dev \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt ./
RUN python -m venv .venv
ENV PATH="/app/.venv/bin:$PATH"
RUN pip install --no-cache-dir -r requirements.txt
COPY . .

FROM base
ARG UID=10001
RUN adduser --disabled-password --gecos "" --home "/app" \
    --shell "/sbin/nologin" --uid "${UID}" appuser
WORKDIR /app
COPY --from=build --chown=appuser:appuser /app /app
ENV PATH="/app/.venv/bin:$PATH"
USER appuser
CMD ["python", "agent.py", "start"]
