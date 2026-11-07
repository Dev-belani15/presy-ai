"""
Presy AI Desktop Launcher.
Runs backend silently on 127.0.0.1:8000 and launches a standalone Desktop App window.
No terminal windows are displayed.
"""

import os
import sys
import time
import subprocess
import webbrowser
from pathlib import Path
import urllib.request
import urllib.error

PROJECT_DIR = Path(__file__).resolve().parent
BACKEND_PORT = 8000
SERVER_URL = f"http://127.0.0.1:{BACKEND_PORT}"


def is_server_running():
    try:
        req = urllib.request.Request(f"{SERVER_URL}/api/health")
        with urllib.request.urlopen(req, timeout=1.5) as response:
            return response.status == 200
    except Exception:
        return False


def is_ollama_running():
    try:
        req = urllib.request.Request("http://127.0.0.1:11434/api/tags")
        with urllib.request.urlopen(req, timeout=1.5) as response:
            return response.status == 200
    except Exception:
        return False


def start_ollama_if_needed():
    if not is_ollama_running():
        try:
            startupinfo = None
            creationflags = 0
            if os.name == "nt":
                startupinfo = subprocess.STARTUPINFO()
                startupinfo.dwFlags |= subprocess.STARTF_USESHOWWINDOW
                startupinfo.wShowWindow = 0  # SW_HIDE
                creationflags = subprocess.CREATE_NO_WINDOW

            subprocess.Popen(
                ["ollama", "serve"],
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                startupinfo=startupinfo,
                creationflags=creationflags,
            )
            time.sleep(2)
        except Exception:
            pass


def find_browser_app_executable():
    candidates = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        os.path.expandvars(r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"),
        os.path.expandvars(r"%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe"),
    ]
    for p in candidates:
        if os.path.exists(p):
            return p
    return None


def main():
    os.chdir(PROJECT_DIR)

    # 1. Start Ollama if needed
    start_ollama_if_needed()

    # 2. Start Uvicorn backend if not already running
    server_process = None
    if not is_server_running():
        startupinfo = None
        creationflags = 0
        if os.name == "nt":
            startupinfo = subprocess.STARTUPINFO()
            startupinfo.dwFlags |= subprocess.STARTF_USESHOWWINDOW
            startupinfo.wShowWindow = 0  # SW_HIDE
            creationflags = subprocess.CREATE_NO_WINDOW

        # Use python.exe to run uvicorn
        py_exe = sys.executable
        if py_exe.lower().endswith("pythonw.exe"):
            regular_py = py_exe[:-5] + ".exe"
            if os.path.exists(regular_py):
                py_exe = regular_py

        server_process = subprocess.Popen(
            [
                py_exe,
                "-m",
                "uvicorn",
                "backend.main:app",
                "--host",
                "127.0.0.1",
                "--port",
                str(BACKEND_PORT),
                "--log-level",
                "error",
            ],
            cwd=str(PROJECT_DIR),
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            startupinfo=startupinfo,
            creationflags=creationflags,
        )

        # Wait up to 10 seconds for server to start
        for _ in range(35):
            time.sleep(0.3)
            if is_server_running():
                break

    # 3. Launch the dedicated Desktop App window
    browser_exe = find_browser_app_executable()
    profile_dir = Path(os.path.expandvars(r"%LOCALAPPDATA%\PresyAI\profile"))
    profile_dir.mkdir(parents=True, exist_ok=True)

    if browser_exe:
        app_flags = [
            browser_exe,
            f"--app={SERVER_URL}",
            "--window-size=1280,860",
            f"--user-data-dir={profile_dir}",
            "--app-id=PresyAI",
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-features=Translate,OptimizationHints,MediaRouter",
            "--disable-extensions",
            "--disable-sync",
            "--disable-background-mode",
        ]
        proc = subprocess.Popen(app_flags)
        proc.wait()

        # When the user closes the window, cleanly stop the backend
        try:
            req = urllib.request.Request(f"{SERVER_URL}/api/system/quit", method="POST")
            urllib.request.urlopen(req, timeout=1.0)
        except Exception:
            pass
    else:
        webbrowser.open(SERVER_URL)


if __name__ == "__main__":
    import traceback

    try:
        main()
    except Exception:
        log_file = PROJECT_DIR / "launcher.log"
        with open(log_file, "a", encoding="utf-8") as f:
            f.write(traceback.format_exc() + "\n")


