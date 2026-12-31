from collections.abc import Generator
from datetime import datetime, timedelta, timezone
from sqlalchemy import URL, case, create_engine, event, update
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from backend.config import settings


class Base(DeclarativeBase):
    pass


def _build_engine():
    db_url = URL.create("sqlite", database=str(settings.db_path.resolve()))
    eng = create_engine(
        db_url,
        connect_args={"check_same_thread": False},
        future=True,
    )

    @event.listens_for(eng, "connect")
    def _set_sqlite_pragmas(dbapi_conn, _conn_record):
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA journal_mode = DELETE;")
        cur.execute("PRAGMA foreign_keys = ON;")
        cur.execute("PRAGMA busy_timeout = 5000;")
        cur.close()

    return eng


engine = _build_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def iso_today(days_offset: int = 0) -> str:
    return (datetime.now(timezone.utc) + timedelta(days=days_offset)).date().isoformat()


def sync_compliance_statuses(db: Session) -> None:
    from backend.models import InsuranceRecord, PucRecord

    today = iso_today(0)
    soon = iso_today(30)

    db.execute(
        update(InsuranceRecord).values(
            status=case(
                (InsuranceRecord.expiry_date < today, "Expired"),
                (InsuranceRecord.expiry_date <= soon, "Expiring Soon"),
                else_="Active",
            )
        )
    )
    db.execute(
        update(PucRecord).values(
            emission_status=case(
                (PucRecord.emission_status == "Failed", "Failed"),
                (PucRecord.expiry_date < today, "Expired"),
                (PucRecord.expiry_date <= soon, "Expiring Soon"),
                else_="Valid",
            )
        )
    )
    db.commit()


def init_db() -> None:
    import backend.models  # noqa: F401
    from backend.seed import migrate_refined_labels, seed_database_if_empty

    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        migrate_refined_labels(db)
        seed_database_if_empty(db)
