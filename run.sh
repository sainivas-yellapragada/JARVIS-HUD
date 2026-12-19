#!/usr/bin/env bash
# Web mode: creates a venv, installs deps, patches script.js, starts the server.
set -e
cd "$(dirname "$0")"
[ -d .venv ] || python -m venv .venv
. .venv/bin/activate
pip install -q fastapi "uvicorn[standard]" psutil nvidia-ml-py
python patch_script.py
exec python -m jarvis_monitor.server "$@"
