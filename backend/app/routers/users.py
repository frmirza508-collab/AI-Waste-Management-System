from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.database import get_db
from app.deps import get_current_user, require_admin
from app.models import AccountStatus, Availability, Driver, Role, User
from app.schemas import (AdminCreate, AdminPasswordReset, DriverAccountCreate, Message, ProfileUpdate,
                         StatusUpdate, UserOut)

router = APIRouter(prefix="/users", tags=["Users"])


def _email_taken(db: Session, email: str, exclude_id: int | None = None) -> bool:
    q = select(User).where(User.email == email.lower())
    if exclude_id:
        q = q.where(User.id != exclude_id)
    return db.scalar(q) is not None


# ----- own profile (any logged-in user) -----
@router.get("/me", response_model=UserOut)
def get_profile(user: User = Depends(get_current_user)):
    return user


@router.patch("/me", response_model=UserOut)
def update_profile(data: ProfileUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if data.email and _email_taken(db, data.email, user.id):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already in use")
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(user, field, value.lower() if field == "email" and value else value)
    db.commit()
    return user


# ----- account management (admin only) -----
@router.post("/admins", response_model=UserOut, status_code=201)
def create_admin(data: AdminCreate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    if _email_taken(db, data.email):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already in use")
    user = User(name=data.name, email=data.email.lower(), phone=data.phone,
                password_hash=hash_password(data.password), role=Role.admin)
    db.add(user)
    db.commit()
    return user


@router.post("/drivers", response_model=UserOut, status_code=201)
def create_driver_account(data: DriverAccountCreate, db: Session = Depends(get_db),
                          _: User = Depends(require_admin)):
    driver = db.get(Driver, data.driver_id)
    if driver is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Driver profile not found")
    if driver.user_id is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "This driver already has an account")
    if _email_taken(db, data.email):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already in use")
    user = User(name=driver.name, email=data.email.lower(), phone=driver.phone,
                password_hash=hash_password(data.password), role=Role.driver)
    db.add(user)
    db.flush()
    driver.user_id = user.id
    db.commit()
    return user


@router.get("", response_model=list[UserOut])
def list_users(role: Role | None = None, status_: AccountStatus | None = Query(None, alias="status"), search: str | None = None,
               db: Session = Depends(get_db), _: User = Depends(require_admin)):
    q = select(User).order_by(User.id)
    if role:
        q = q.where(User.role == role)
    if status_:
        q = q.where(User.status == status_)
    if search:
        like = f"%{search}%"
        q = q.where(or_(User.name.ilike(like), User.email.ilike(like)))
    return db.scalars(q).all()


@router.get("/{user_id}", response_model=UserOut)
def get_user(user_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    return user


@router.patch("/{user_id}/status", response_model=UserOut)
def set_status(user_id: int, data: StatusUpdate, db: Session = Depends(get_db),
               admin: User = Depends(require_admin)):
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if user.id == admin.id and data.status == AccountStatus.suspended:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot suspend your own account")
    approving = user.status == AccountStatus.pending and data.status == AccountStatus.active
    user.status = data.status
    if approving and user.driver_profile is not None:  # approved self-registered driver can now get tasks
        user.driver_profile.availability = Availability.available
    db.commit()
    return user


@router.post("/{user_id}/reset-password", response_model=Message)
def admin_reset_password(user_id: int, data: AdminPasswordReset, db: Session = Depends(get_db),
                         _: User = Depends(require_admin)):
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    user.password_hash = hash_password(data.new_password)
    db.commit()
    return Message(message=f"Password reset for {user.email}")
