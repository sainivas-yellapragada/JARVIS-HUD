"""Native window launcher: runs the server on a free local port and opens the HUD."""
import os
import shutil
import socket
import subprocess
import threading
import time
import webbrowser
from pathlib import Path

import uvicorn

from .server import app


def _free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


def _browser_app(url):
    """Fallback: Chromium-family browsers can open a chrome-less 'app' window."""
    for name in ("chromium", "google-chrome-stable", "brave", "vivaldi"):
        exe = shutil.which(name)
        if exe:
            prof = Path.home() / ".cache" / "jarvis-monitor" / "profile"
            subprocess.run([exe, f"--app={url}", f"--user-data-dir={prof}", "--window-size=1280,760"])
            return True
    return False


def main():
    port = _free_port()
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, log_level="warning"))
    threading.Thread(target=server.run, daemon=True).start()
    while not server.started:
        time.sleep(0.05)
    url = f"http://127.0.0.1:{port}/"

    os.environ.setdefault("WEBKIT_DISABLE_DMABUF_RENDERER", "1")  # avoids blank WebGL on NVIDIA
    try:
        import webview

        webview.create_window("J.A.R.V.I.S.", url, width=1280, height=720, background_color="#05070a")
        webview.start(gui=os.environ.get("JARVIS_GUI") or None)  # JARVIS_GUI=qt for QtWebEngine
    except ImportError:
        print("pywebview not installed, falling back to a browser window")
        if not _browser_app(url):
            webbrowser.open(url)
            print("Opened in your default browser. Ctrl+C to quit.")
            try:
                threading.Event().wait()
            except KeyboardInterrupt:
                pass
    server.should_exit = True


if __name__ == "__main__":
    main()
