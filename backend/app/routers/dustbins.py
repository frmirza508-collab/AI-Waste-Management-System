from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin
from app.models import CollectionTask, Dustbin, DustbinStatus, FillLevelReading
from app.schemas import DustbinCreate, DustbinOut, DustbinUpdate, Message, ReadingOut
from app.services.simulator import record_reading
from app.services.system_settings import get_threshold
from app.services.tasks import check_thresholds

router = APIRouter(prefix="/dustbins", tags=["Dustbins"], dependencies=[Depends(require_admin)])


def get_bin_or_404(db: Session, dustbin_id: int) -> Dustbin:
    b = db.get(Dustbin, dustbin_id)
    if b is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Dustbin not found")
    return b


def to_out(b: Dustbin, threshold: float) -> DustbinOut:
    out = DustbinOut.model_validate(b)
    out.needs_collection = b.status == DustbinStatus.active and b.fill_percentage >= threshold
    return out


@router.post("", response_model=DustbinOut, status_code=201)
def create_dustbin(data: DustbinCreate, db: Session = Depends(get_db)):
    code = data.code.upper()
    if db.scalar(select(Dustbin).where(Dustbin.code == code)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Dustbin code already exists")
    b = Dustbin(**data.model_dump(exclude={"fill_percentage"}))
    b.code = code
    db.add(b)
    db.flush()
    record_reading(db, b, data.fill_percentage, simulated=False)  # starting level
    db.commit()
    check_thresholds(db)  # a bin added already full gets its task straight away
    return to_out(b, get_threshold(db))


@router.get("", response_model=list[DustbinOut])
def list_dustbins(search: str | None = None, status_: DustbinStatus | None = Query(None, alias="status"),
                  needs_collection: bool | None = None, db: Session = Depends(get_db)):
    q = select(Dustbin).order_by(Dustbin.code)
    if search:
        like = f"%{search}%"
        q = q.where(or_(Dustbin.code.ilike(like), Dustbin.location.ilike(like)))
    if status_:
        q = q.where(Dustbin.status == status_)
    threshold = get_threshold(db)
    items = [to_out(b, threshold) for b in db.scalars(q)]
    if needs_collection is not None:
        items = [i for i in items if i.needs_collection == needs_collection]
    return items


@router.get("/{dustbin_id}", response_model=DustbinOut)
def get_dustbin(dustbin_id: int, db: Session = Depends(get_db)):
    return to_out(get_bin_or_404(db, dustbin_id), get_threshold(db))


@router.patch("/{dustbin_id}", response_model=DustbinOut)
def update_dustbin(dustbin_id: int, data: DustbinUpdate, db: Session = Depends(get_db)):
    b = get_bin_or_404(db, dustbin_id)
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(b, field, value)
    db.commit()
    return to_out(b, get_threshold(db))


@router.delete("/{dustbin_id}", response_model=Message)
def delete_dustbin(dustbin_id: int, db: Session = Depends(get_db)):
    b = get_bin_or_404(db, dustbin_id)
    if db.scalar(select(CollectionTask.id).where(CollectionTask.dustbin_id == b.id).limit(1)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Dustbin has collection history; deactivate it instead")
    db.execute(delete(FillLevelReading).where(FillLevelReading.dustbin_id == b.id))
    db.delete(b)
    db.commit()
    return Message(message="Dustbin deleted")


@router.post("/{dustbin_id}/activate", response_model=DustbinOut)
def activate(dustbin_id: int, db: Session = Depends(get_db)):
    b = get_bin_or_404(db, dustbin_id)
    b.status = DustbinStatus.active
    db.commit()
    check_thresholds(db)
    return to_out(b, get_threshold(db))


@router.post("/{dustbin_id}/deactivate", response_model=DustbinOut)
def deactivate(dustbin_id: int, db: Session = Depends(get_db)):
    b = get_bin_or_404(db, dustbin_id)
    b.status = DustbinStatus.inactive
    db.commit()
    return to_out(b, get_threshold(db))


@router.get("/{dustbin_id}/readings", response_model=list[ReadingOut])
def readings(dustbin_id: int, limit: int = Query(50, ge=1, le=500), db: Session = Depends(get_db)):
    get_bin_or_404(db, dustbin_id)
    q = (select(FillLevelReading).where(FillLevelReading.dustbin_id == dustbin_id)
         .order_by(FillLevelReading.recorded_at.desc(), FillLevelReading.id.desc()).limit(limit))
    return db.scalars(q).all()
