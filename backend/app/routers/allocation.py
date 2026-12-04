from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin
from app.ml.allocation_model import DriverAllocationModel, train_and_save
from app.ml.trainer import SYNTHETIC_NOTE
from app.models import OPEN_TASK_STATUSES
from app.routers.tasks import get_task_or_404
from app.schemas import ModelInfo, SuggestionsOut
from app.services.allocation import suggest_drivers

router = APIRouter(prefix="/allocation", tags=["ML allocation"], dependencies=[Depends(require_admin)])


@router.get("/tasks/{task_id}/suggestions", response_model=SuggestionsOut)
def suggestions(task_id: int, top_k: int = Query(5, ge=1, le=20), db: Session = Depends(get_db)):
    """Ranked drivers for a task. Confirm one with POST /tasks/{id}/assign."""
    task = get_task_or_404(db, task_id)
    if task.status not in OPEN_TASK_STATUSES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Task is closed")
    return SuggestionsOut(task_id=task.id, suggestions=suggest_drivers(db, task, top_k), note=SYNTHETIC_NOTE)


@router.get("/model", response_model=ModelInfo)
def model_info():
    return DriverAllocationModel.get().info


@router.post("/model/retrain", response_model=ModelInfo)
def retrain(tasks_per_scenario: int = Query(500, ge=10, le=2000)):
    """Regenerate the synthetic dataset and retrain (takes a few seconds)."""
    train_and_save(tasks_per_scenario=tasks_per_scenario)
    return DriverAllocationModel.reload().info
