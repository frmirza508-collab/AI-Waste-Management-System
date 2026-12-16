from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.core.config import settings

# hosts such as Render hand out "postgres://..." or "postgresql://..." without a driver. SQLAlchemy 2.1 would pick
# psycopg 3 for those, but requirements.txt installs psycopg2, so name the driver explicitly.
_url = settings.database_url
for _prefix in ("postgres://", "postgresql://"):
    if _url.startswith(_prefix):
        _url = "postgresql+psycopg2://" + _url[len(_prefix):]
_connect_args = {"check_same_thread": False} if _url.startswith("sqlite") else {}
engine = create_engine(_url, connect_args=_connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def add_missing_columns(bind=None):
    """create_all() never changes a table that already exists. When a new nullable column is added to a
    model, this adds it to an existing database (e.g. an old waste.db) so nothing has to be dropped."""
    from sqlalchemy import inspect, text

    bind = bind or engine
    insp = inspect(bind)
    with bind.begin() as conn:
        for table in Base.metadata.sorted_tables:
            if not insp.has_table(table.name):
                continue
            existing = {c["name"] for c in insp.get_columns(table.name)}
            for col in table.columns:
                if col.name not in existing and col.nullable:
                    conn.execute(text(f"ALTER TABLE {table.name} ADD COLUMN {col.name} "
                                      f"{col.type.compile(bind.dialect)}"))
