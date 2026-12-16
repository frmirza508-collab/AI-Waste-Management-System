"""Make this PC the public server, reachable from any Wi-Fi or mobile data, without a card or an account.

    backend\\.venv\\Scripts\\python scripts\\go_public.py            (from the project folder)

What it does:
  1. starts the backend on port 8000 (if it is not running yet)
  2. serves the admin dashboard on port 4173: dashboard at /, the API at /api, the driver web app at /driver/
     (build them first: see "Public link" in README.md)
  3. opens a free tunnel over ssh: serveo.net (fast), or localhost.run if serveo is down; no download, no account
  4. writes the link to server.json and pushes it to GitHub, again whenever the link changes;
     the driver app reads that file, so phones connect by themselves
Free serveo links show a one-time "Continue to Site" page in browsers; the apps are not affected.
Keep this window open and the PC awake; Ctrl+C stops everything.
"""
import json
import re
import shutil
import subprocess
import sys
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
PAGES = "https://frmirza508-collab.github.io/AI-Waste-Management-System/"
# authored as the deployment owner (see README > Team)
GIT_AUTHOR = ["-c", "user.name=Fazal Raheem", "-c", "user.email=286319749+frmirza508-collab@users.noreply.github.com"]


def up(url: str) -> bool:
    try:
        with urllib.request.urlopen(url, timeout=3):
            return True
    except Exception:
        return False


def wait_for(url: str, seconds: int) -> bool:
    for _ in range(seconds):
        if up(url):
            return True
        time.sleep(1)
    return False


def publish(link: str) -> None:
    """server.json on GitHub tells the driver app where the server is."""
    info = {"api": link + "/api", "dashboard": link, "driver_web": link + "/driver/",
            "updated_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    (ROOT / "server.json").write_text(json.dumps(info, indent=2) + "\n", encoding="utf-8")
    subprocess.run(["git", "add", "server.json"], cwd=ROOT)
    subprocess.run(["git", *GIT_AUTHOR, "commit", "-q", "-m", "Public link: " + link, "--", "server.json"], cwd=ROOT)
    subprocess.run(["git", "pull", "-q", "--rebase", "origin", "main"], cwd=ROOT)
    subprocess.run(["git", "push", "-q", "origin", "HEAD"], cwd=ROOT)
    print("\nPublic link (it changes now and then; the app follows it by itself):")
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

    current, choice = None, 0
    try:
        while True:  # reconnect if the ssh session drops; move to the next service if one gives no link
            args, pattern = TUNNELS[choice]
            print("opening the public link via", args[-1], "...", flush=True)
            ssh = subprocess.Popen(SSH + args, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                   stdin=subprocess.DEVNULL, text=True, errors="replace")
            got_link, last = False, []
            for line in ssh.stdout:
                last = (last + [line.strip()])[-4:]
                for link in pattern.findall(line):
                    got_link = True
                    if link != current:
                        current = link
                        publish(link)
            if not got_link:
                choice = (choice + 1) % len(TUNNELS)
            # say why it closed, so drops can be traced (free serveo sessions end every ~12 minutes)
            print(time.strftime("%H:%M:%S"), "tunnel closed (ssh exit", ssh.wait(), "), last output:", flush=True)
            for line in last:
                print("   ", re.sub(r"\x1b\[[0-9;]*m", "", line)[:200], flush=True)
            print("reconnecting in 5 s ...", flush=True)
            time.sleep(5)
    except KeyboardInterrupt:
        pass
    finally:
        for p in procs:
            p.terminate()


if __name__ == "__main__":
    main()
