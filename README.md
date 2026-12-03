# Waste Management Backend

    python -m venv venv
    venv\Scripts\activate        (Windows)
    pip install -r requirements.txt
    copy .env.example .env
    docker compose up -d         (Postgres; ya .env me SQLite wali line use karo)
    uvicorn app.main:app --reload    (main.py abhi banana baaqi hai)

Claude Code me kholo: folder ke andar terminal me `claude` chalao, CLAUDE.md khud parh lega.
