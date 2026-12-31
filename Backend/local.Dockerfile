FROM python:3.13-slim-bookworm AS base
WORKDIR /srv
ENV PYTHONPATH=/srv PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN pip install --no-cache-dir uv
COPY Core/pyproject.toml Core/poetry.lock Core/
COPY Prompt_Updater/pyproject.toml Prompt_Updater/poetry.lock Prompt_Updater/
COPY ML_Service/pyproject.toml ML_Service/poetry.lock ML_Service/
RUN python - <<'PY'
import tomllib
from pathlib import Path

for service in ("Core", "Prompt_Updater", "ML_Service"):
    path = Path(service)
    project = tomllib.loads((path / "pyproject.toml").read_text())
    packages = tomllib.loads((path / "poetry.lock").read_text())["package"]
    versions = {p["name"]: p["version"] for p in packages}
    requirements = []
    for name, spec in project["tool"]["poetry"]["dependencies"].items():
        if name in ("python", "opencv-python-headless", "ultralytics"):
            continue
        extras = "[" + ",".join(spec["extras"]) + "]" if isinstance(spec, dict) else ""
        requirements.append(f"{name}{extras}=={versions[name]}")
    (path / "requirements.txt").write_text("\n".join(requirements))
PY

FROM base AS api
RUN uv pip install --system --no-cache -r Core/requirements.txt -r Prompt_Updater/requirements.txt

FROM base AS worker
ENV YOLO_CONFIG_DIR=/tmp/ultralytics
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*
RUN uv pip install --system --no-cache --index-url https://download.pytorch.org/whl/cpu torch==2.11.0 torchvision==0.26.0
RUN uv pip install --system --no-cache -r ML_Service/requirements.txt ultralytics==8.4.71

FROM alpine/minio:RELEASE.2025-10-15T17-29-55Z AS storage
USER root
RUN apk add --no-cache minio-client
USER 1000
ENV MC_CONFIG_DIR=/tmp/mc
ENTRYPOINT ["/bin/sh", "-ec"]
