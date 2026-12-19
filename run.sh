#!/usr/bin/env bash
# Web mode: sets up a venv, installs deps, starts the server.
set -e
cd "$(dirname "$0")"

# create the venv if it doesn't exist
[ -x .venv/bin/python ] || python -m venv .venv
PY=.venv/bin/python

# some venvs (e.g. made by uv) have no pip, so add it
$PY -m pip --version >/dev/null 2>&1 || $PY -m ensurepip --upgrade >/dev/null 2>&1 || true

if $PY -m pip --version >/dev/null 2>&1; then
    $PY -m pip install -q fastapi "uvicorn[standard]" psutil nvidia-ml-py
elif command -v uv >/dev/null 2>&1; then
    uv pip install -q --python "$PY" fastapi "uvicorn[standard]" psutil nvidia-ml-py
else
    echo "No pip in .venv and uv not found. Run: rm -rf .venv  then run this script again." >&2
    exit 1
fi

# apply the script.js hooks only if the helper file exists
[ -f patch_script.py ] && $PY patch_script.py

exec $PY -m jarvis_monitor.server "$@"