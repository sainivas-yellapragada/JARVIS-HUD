"""FastAPI server: serves the HUD and streams stats over a WebSocket."""
import argparse
import asyncio
import os
import threading
import time
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlparse

import uvicorn
from fastapi import FastAPI, WebSocket
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from .stats import Collector, kernel_log
from .stats import specs as read_specs

STATIC = Path(__file__).parent / "static"
INTERVAL = float(os.environ.get("JARVIS_INTERVAL", "1"))

collector = Collector(use_gpu=os.environ.get("JARVIS_NO_GPU") != "1")
latest = {}


def _poll():
    while True:
        try:
            latest.update(collector.sample())
        except Exception as e:
            latest["error"] = str(e)
        time.sleep(INTERVAL)


@asynccontextmanager
async def lifespan(_):
    threading.Thread(target=_poll, daemon=True).start()
    yield


app = FastAPI(title="J.A.R.V.I.S. monitor", lifespan=lifespan)


@app.websocket("/ws")
async def ws(sock: WebSocket):
    origin = sock.headers.get("origin")
    if origin and urlparse(origin).netloc != sock.headers.get("host"):
        await sock.close(code=1008)  # block other websites from reading your stats
        return
    await sock.accept()
    try:
        while True:
            if latest:
                await sock.send_json(latest)
            await asyncio.sleep(INTERVAL)
    except Exception:
        pass


@app.get("/api/stats")
def stats():
    return latest


@app.get("/api/logs")
def logs(boot: int = 0):
    return JSONResponse({"lines": kernel_log(boot)})


_specs = {}


@app.get("/api/specs")
def api_specs():
    if not _specs:
        _specs.update(read_specs(collector))
    return _specs


app.mount("/", StaticFiles(directory=STATIC, html=True), name="static")


def main():
    ap = argparse.ArgumentParser(prog="jarvis-monitor-web")
    ap.add_argument("--host", default="127.0.0.1", help="0.0.0.0 exposes stats to your LAN")
    ap.add_argument("--port", type=int, default=8765)
    a = ap.parse_args()
    print(f"J.A.R.V.I.S. -> http://{a.host}:{a.port}")
    uvicorn.run(app, host=a.host, port=a.port, log_level="warning")


if __name__ == "__main__":
    main()
