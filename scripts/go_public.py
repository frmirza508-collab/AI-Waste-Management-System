"""Make this PC the public server, reachable from any Wi-Fi or mobile data, without a card or an account.

    backend\\.venv\\Scripts\\python scripts\\go_public.py            (from the project folder)

What it does:
  1. starts the backend on port 8000 (if it is not running yet)
  2. serves the admin dashboard on port 4173: dashboard at /, the API at /api, the driver web app at /driver/
     (build them first: see "Public link" in README.md)
  3. opens a free tunnel over ssh: serveo.net (fast), or localhost.run if serveo is down; no download, no account
  4. writes the link to server.json and pushes it to GitHub; the apps read that file, so phones connect by
     themselves
Serveo ends anonymous tunnels after 10 minutes. So the next tunnel is opened 7 minutes in, checked, and
published while the old one still works: server.json never points at a dead link, and an app that still
uses the old link finds the new one when the old one stops (it gets a 502 and looks again).
Free serveo links show a one-time "Continue to Site" page in browsers; the apps are not affected.
Keep this window open and the PC awake; Ctrl+C stops everything.
"""
import json
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
DASHBOARD = ROOT / "admin-dashboard"
SSH = ["ssh", "-o", "StrictHostKeyChecking=accept-new", "-o", "ServerAliveInterval=30", "-o", "ExitOnForwardFailure=yes"]
TUNNELS = [  # (ssh arguments, pattern of the public link it prints)
    (["-R", "80:127.0.0.1:4173", "serveo.net"], re.compile(r"https://[a-z0-9-]+\.serveousercontent\.com")),
    (["-R", "80:127.0.0.1:4173", "nokey@localhost.run"], re.compile(r"https://[a-z0-9]+\.(?:app\.)?lhr\.life")),
]
ROTATE_AFTER = 7 * 60  # seconds; serveo closes anonymous tunnels at 10 minutes
PAGES = "https://frmirza508-collab.github.io/AI-Waste-Management-System/"
# authored as the deployment owner (see README > Team)
GIT_AUTHOR = ["-c", "user.name=Fazal Raheem", "-c", "user.email=286319749+frmirza508-collab@users.noreply.github.com"]


def log(*parts) -> None:
    print(time.strftime("%H:%M:%S"), *parts, flush=True)


def up(url: str, timeout: float = 3) -> bool:
    try:
        with urllib.request.urlopen(url, timeout=timeout):
            return True
    except Exception:
        return False


def wait_for(url: str, seconds: int) -> bool:
    for _ in range(seconds):
        if up(url):
            return True
        time.sleep(1)
    return False


class Tunnel:
    """One ssh session to a tunnel service; reads the public link it prints."""

    def __init__(self, args: list[str], pattern: re.Pattern):
        self.service = args[-1]
        self.started = time.time()
        self.link: str | None = None
        self.last: list[str] = []
        self.has_link = threading.Event()
        self.proc = subprocess.Popen(SSH + args, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                     stdin=subprocess.DEVNULL, text=True, errors="replace")
        threading.Thread(target=self._read, args=(pattern,), daemon=True).start()

    def _read(self, pattern: re.Pattern) -> None:
        for line in self.proc.stdout:
            self.last = (self.last + [re.sub(r"\x1b\[[0-9;]*m", "", line).strip()])[-4:]
            if self.link is None and (m := pattern.search(line)):
                self.link = m.group(0)
                self.has_link.set()
        self.has_link.set()  # closed without a link

    def alive(self) -> bool:
        return self.proc.poll() is None

    def stop(self) -> None:
        if self.alive():
            self.proc.terminate()

    def report_closed(self) -> None:
        log(f"tunnel {self.link or self.service} closed after {int(time.time() - self.started)} s, last output:")
        for line in self.last:
            if line:
                print("   ", line[:200], flush=True)


def open_tunnel() -> Tunnel | None:
    """Opens a tunnel and returns it once its link answers; tries each service in turn."""
    for args, pattern in TUNNELS:
        log("opening a tunnel via", args[-1], "...")
        t = Tunnel(args, pattern)
        t.has_link.wait(30)
        if t.link and t.alive():
            for _ in range(15):  # the service needs a moment before the link answers
                if up(t.link + "/api/", timeout=10):
                    return t
                time.sleep(2)
            log("the link", t.link, "does not answer")
        t.stop()
        t.report_closed()
    return None


def publish(link: str) -> None:
    """server.json on GitHub tells the apps where the server is."""
    info = {"api": link + "/api", "dashboard": link, "driver_web": link + "/driver/",
            "updated_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    (ROOT / "server.json").write_text(json.dumps(info, indent=2) + "\n", encoding="utf-8")
    subprocess.run(["git", "add", "server.json"], cwd=ROOT)
    subprocess.run(["git", *GIT_AUTHOR, "commit", "-q", "-m", "Public link: " + link, "--", "server.json"], cwd=ROOT)
    subprocess.run(["git", "pull", "-q", "--rebase", "--autostash", "origin", "main"], cwd=ROOT)
    subprocess.run(["git", "push", "-q", "origin", "HEAD"], cwd=ROOT)
    log("published", link)
    print("  admin dashboard  ", link)
    print("  driver web app   ", link + "/driver/")
    print("  API              ", link + "/api")
    print("Fixed links (GitHub Pages, they follow this link by themselves):")
    print("  admin dashboard  ", PAGES + "admin/")
    print("  driver web app   ", PAGES + "\n", flush=True)


def main() -> None:
    procs = []
    if not up("http://localhost:8000/"):
        print("starting the backend ...")
        procs.append(subprocess.Popen([sys.executable, "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0",
                                       "--port", "8000"], cwd=BACKEND))
        if not wait_for("http://localhost:8000/", 90):
            sys.exit("the backend did not start")
    if not (DASHBOARD / "dist" / "index.html").exists():
        sys.exit("admin-dashboard/dist is missing: build it first (README > Public link)")
    if not up("http://127.0.0.1:4173/"):
        print("serving the dashboard ...")
        npx = shutil.which("npx") or shutil.which("npx.cmd") or r"D:\Development\Apps\npx.cmd"
        procs.append(subprocess.Popen([npx, "vite", "preview", "--port", "4173", "--strictPort"], cwd=DASHBOARD))
        if not wait_for("http://127.0.0.1:4173/", 60):
            sys.exit("the dashboard server did not start")

    current: Tunnel | None = None
    older: list[Tunnel] = []  # replaced tunnels, still serving apps that use their link until they close
    try:
        while True:
            if current is None or not current.alive():
                if current is not None:
                    current.report_closed()
                current = open_tunnel()
                if current is None:
                    log("no tunnel service answered, trying again in 20 s")
                    time.sleep(20)
                    continue
                publish(current.link)
            elif time.time() - current.started > ROTATE_AFTER:
                fresh = open_tunnel()
                if fresh is not None:
                    publish(fresh.link)
                    older.append(current)
                    current = fresh
            for t in [t for t in older if not t.alive()]:
                t.report_closed()
                older.remove(t)
            time.sleep(5)
    except KeyboardInterrupt:
        pass
    finally:
        for t in older + ([current] if current else []):
            t.stop()
        for p in procs:
            p.terminate()


if __name__ == "__main__":
    main()
