import bcrypt
import secrets
from datetime import datetime, timedelta
from typing import Optional
from fastapi import HTTPException, Security, Depends, status, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from database import get_db_connection

security = HTTPBearer(auto_error=False)

def hash_password(password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode('utf-8'), salt).decode('utf-8')

def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return bcrypt.checkpw(plain_password.encode('utf-8'), hashed_password.encode('utf-8'))
    except Exception:
        return False

def create_session_token(user_id: int, days_valid: int = 30) -> str:
    token = secrets.token_urlsafe(48)
    expires_at = datetime.utcnow() + timedelta(days=days_valid)
    conn = get_db_connection()
    conn.execute(
        "INSERT INTO auth_tokens (token, user_id, expires_at) VALUES (?, ?, ?)",
        (token, user_id, expires_at.strftime('%Y-%m-%d %H:%M:%S'))
    )
    conn.commit()
    conn.close()
    return token

def revoke_session_token(token: str):
    conn = get_db_connection()
    conn.execute("DELETE FROM auth_tokens WHERE token = ?", (token,))
    conn.commit()
    conn.close()

def get_current_user_optional(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Security(security)
) -> Optional[dict]:
    token = None
    if credentials:
        token = credentials.credentials
    elif "token" in request.cookies:
        token = request.cookies.get("token")
    elif "authorization" in request.headers:
        auth_header = request.headers.get("authorization")
        if auth_header and auth_header.startswith("Bearer "):
            token = auth_header.split(" ")[1]

    if not token:
        return None

    conn = get_db_connection()
    row = conn.execute("""
        SELECT u.*, t.expires_at as token_expires
        FROM auth_tokens t
        JOIN users u ON t.user_id = u.id
        WHERE t.token = ?
    """, (token,)).fetchone()
    conn.close()

    if not row:
        return None

    # Check token expiration
    try:
        exp = datetime.strptime(row["token_expires"], '%Y-%m-%d %H:%M:%S')
        if datetime.utcnow() > exp:
            return None
    except Exception:
        pass

    user = dict(row)
    # Check if suspended or banned
    if user.get("is_banned"):
        return None

    return user

def get_current_user(
    current_user: Optional[dict] = Depends(get_current_user_optional)
) -> dict:
    if not current_user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please log in.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if current_user.get("is_suspended"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account has been temporarily suspended by university moderation.",
        )
    return current_user

def require_role(allowed_roles: list):
    def role_checker(current_user: dict = Depends(get_current_user)) -> dict:
        user_role = current_user.get("role", "student")
        
        # Super admin has all permissions
        if user_role == "super_admin":
            return current_user
            
        # Admin has admin and moderator permissions
        if user_role == "admin" and ("admin" in allowed_roles or "moderator" in allowed_roles or "student" in allowed_roles):
            return current_user
            
        # Moderator has moderator and student permissions
        if user_role == "moderator" and ("moderator" in allowed_roles or "student" in allowed_roles):
            return current_user

        if user_role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied. Required role: {', '.join(allowed_roles)}",
            )
        return current_user
    return role_checker

def log_audit(admin_id: int, action: str, target_type: str, target_id: int = 0, reason: str = "", details: str = ""):
    conn = get_db_connection()
    conn.execute("""
        INSERT INTO audit_logs (admin_id, action, target_type, target_id, reason, details)
        VALUES (?, ?, ?, ?, ?, ?)
    """, (admin_id, action, target_type, target_id, reason, details))
    conn.commit()
    conn.close()
