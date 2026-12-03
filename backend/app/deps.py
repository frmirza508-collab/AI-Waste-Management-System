import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.security import decode_token
from app.database import get_db
from app.models import AccountStatus, RevokedToken, Role, User

bearer = HTTPBearer(auto_error=False)


def get_token_payload(creds: HTTPAuthorizationCredentials | None = Depends(bearer),
                      db: Session = Depends(get_db)) -> dict:
    if creds is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    try:
        payload = decode_token(creds.credentials)
    except jwt.PyJWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")
    if db.get(RevokedToken, payload.get("jti")):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session ended, please log in again")
    return payload


def get_current_user(payload: dict = Depends(get_token_payload),
                     db: Session = Depends(get_db)) -> User:
    user = db.get(User, int(payload["sub"]))
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Account not found")
    if user.status != AccountStatus.active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Account suspended")
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != Role.admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin access required")
    return user


def get_current_driver(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Driver profile of the logged-in driver account (used by the driver app endpoints)."""
    from app.models import Driver

    driver = db.query(Driver).filter(Driver.user_id == user.id).first()
    if user.role != Role.driver or driver is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Driver access required")
    return driver
