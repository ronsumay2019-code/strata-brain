import hmac
from fastapi import Header, HTTPException, status
import firebase_admin
from firebase_admin import auth as fb_auth
from app.config import get_settings

if not firebase_admin._apps:
    firebase_admin.initialize_app()


def verify_founder(authorization: str = Header(default="")) -> dict:
    if not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="MISSING_BEARER_TOKEN",
        )

    token = authorization.removeprefix("Bearer ").strip()
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="EMPTY_BEARER_TOKEN",
        )

    try:
        decoded = fb_auth.verify_id_token(token)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"INVALID_FIREBASE_TOKEN: {exc}",
        ) from exc

    settings = get_settings()
    caller_uid = decoded.get("uid", "")
    if not hmac.compare_digest(caller_uid.encode("utf-8"), settings.ron_sumay_uid.encode("utf-8")):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="DENIED: Single-founder UID gate mismatch",
        )

    return {
        "uid": caller_uid,
        "email": decoded.get("email", ""),
        "name": decoded.get("name", "Ron Sumay"),
    }