from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin
from app.models import Dustbin, DustbinStatus, FillLevelReading
from app.routers.dustbins import get_bin_or_404, to_out
from app.schemas import DustbinOut, FillLevelSet, FillLevelStatus, SimulateIn, SimulateOut
from app.services import simulator
from app.services.system_settings import get_threshold
from app.services.tasks import check_thresholds

router = APIRouter(tags=["Fill levels"], dependencies=[Depends(require_admin)])


@router.get("/fill-levels/latest", response_model=list[FillLevelStatus])
def latest(db: Session = Depends(get_db)):
    threshold = get_threshold(db)
    last_id = (select(FillLevelReading.dustbin_id, func.max(FillLevelReading.id).label("rid"))
               .group_by(FillLevelReading.dustbin_id).subquery())
    rows = db.execute(select(Dustbin, FillLevelReading)
                      .outerjoin(last_id, last_id.c.dustbin_id == Dustbin.id)
                      .outerjoin(FillLevelReading, FillLevelReading.id == last_id.c.rid)
                      .where(Dustbin.status == DustbinStatus.active).order_by(Dustbin.code)).all()
    return [FillLevelStatus(dustbin_id=b.id, code=b.code, location=b.location,
                            fill_percentage=b.fill_percentage, accumulation_rate=b.accumulation_rate,
                            is_simulated=r.is_simulated if r else True,
                            needs_collection=b.fill_percentage >= threshold, threshold=threshold,
                            last_reading_at=r.recorded_at if r else None) for b, r in rows]


@router.post("/fill-levels/simulate", response_model=SimulateOut)
def simulate(data: SimulateIn, db: Session = Depends(get_db)):
    count, above = simulator.tick(db, data.hours)
    return SimulateOut(bins_updated=count, bins_above_threshold=above)


@router.put("/dustbins/{dustbin_id}/fill-level", response_model=DustbinOut)
def set_fill_level(dustbin_id: int, data: FillLevelSet, db: Session = Depends(get_db)):
    """Manual override by the admin (stored as a non-simulated reading)."""
    b = get_bin_or_404(db, dustbin_id)
    simulator.record_reading(db, b, data.fill_percentage, simulated=False)
    db.commit()
    check_thresholds(db)
    return to_out(b, get_threshold(db))
