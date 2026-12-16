import hashlib
import secrets
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import create_access_token, hash_password, verify_password
from app.database import get_db
from app.deps import get_current_user, get_token_payload
from app.models import (AccountStatus, AlertType, Availability, Driver, PasswordResetToken, RevokedToken, Role, User,
                        utcnow)
from app.schemas import (ChangePasswordIn, DriverRegisterIn, ForgotPasswordIn, ForgotPasswordOut, LoginIn, Message,
                         ResetPasswordIn, TokenOut, UserOut)
from app.services.tasks import notify

router = APIRouter(prefix="/auth", tags=["Auth"])


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


@router.post("/login", response_model=TokenOut)
def login(data: LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    # the order of these checks follows the login decision table
    if user is None or not verify_password(data.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid email or password")
    if user.status == AccountStatus.suspended:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Account suspended")
    if user.status == AccountStatus.pending:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Account waiting for admin approval")
    if user.role.value != data.interface:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Access denied")
    token, _ = create_access_token(user.id, user.role.value)
    return TokenOut(access_token=token, role=user.role, name=user.name)


@router.post("/register-driver", response_model=Message, status_code=201)
def register_driver(data: DriverRegisterIn, db: Session = Depends(get_db)):
    """Driver app sign-up. Creates a driver profile and a PENDING account; the admin approves it in Accounts."""
    if db.scalar(select(User).where(User.email == data.email.lower())):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already in use")
    user = User(name=data.name, email=data.email.lower(), phone=data.phone, role=Role.driver,
                password_hash=hash_password(data.password), status=AccountStatus.pending)
    db.add(user)
    db.flush()
    driver = Driver(name=data.name, phone=data.phone, license_no=data.license_no, user_id=user.id,
                    availability=Availability.unavailable)  # gets no tasks before approval
    db.add(driver)
    db.flush()
    driver.code = f"DRV-{driver.id:03d}"
    notify(db, AlertType.registration, f"New driver registration: {data.name}",
           f"{data.name} ({data.email}) registered in the driver app. Approve or reject the account in Accounts.",
           severity="warning", driver_id=driver.id)
    db.commit()
    return Message(message="Registration received. You can log in after the admin approves your account.")


@router.post("/logout", response_model=Message)
def logout(payload: dict = Depends(get_token_payload), db: Session = Depends(get_db)):
    db.add(RevokedToken(jti=payload["jti"]))
    db.commit()
    return Message(message="Logged out")


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user


@router.post("/change-password", response_model=Message)
def change_password(data: ChangePasswordIn, user: User = Depends(get_current_user),
                    db: Session = Depends(get_db)):
    if not verify_password(data.current_password, user.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Current password is incorrect")
    user.password_hash = hash_password(data.new_password)
    db.commit()
    return Message(message="Password changed")


@router.post("/forgot-password", response_model=ForgotPasswordOut)
def forgot_password(data: ForgotPasswordIn, db: Session = Depends(get_db)):
    # same reply whether or not the email exists, so accounts cannot be discovered
    reply = ForgotPasswordOut(message="If the email is registered, a reset link has been sent")
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    if user is None:
        return reply
    token = secrets.token_urlsafe(32)
    db.add(PasswordResetToken(user_id=user.id, token_hash=_hash_token(token),
                              expires_at=utcnow() + timedelta(minutes=settings.reset_token_expire_minutes)))
    db.commit()
    # no email service in this project; in development the token is returned directly
    if settings.dev_return_reset_token:
        reply.reset_token = token
    return reply


@router.post("/reset-password", response_model=Message)
def reset_password(data: ResetPasswordIn, db: Session = Depends(get_db)):
    row = db.scalar(select(PasswordResetToken).where(PasswordResetToken.token_hash == _hash_token(data.token)))
    if row is None or row.used or row.expires_at < utcnow():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid or expired reset token")
    user = db.get(User, row.user_id)
    user.password_hash = hash_password(data.new_password)
    row.used = True
    db.commit()
    return Message(message="Password has been reset")
