import bcrypt
import secrets
import os
import hmac
import hashlib
import json
import base64
from datetime import datetime, timedelta
from typing import Optional
from fastapi import HTTPException, Security, Depends, status, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from database import get_db_connection

security = HTTPBearer(auto_error=False)

SECRET_KEY = os.environ.get("UNIGRAM_SECRET_KEY", "unigram_campus_jwt_secret_key_2026_super_safe")

def hash_password(password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode('utf-8'), salt).decode('utf-8')

def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return bcrypt.checkpw(plain_password.encode('utf-8'), hashed_password.encode('utf-8'))
    except Exception:
        return False

def create_session_token(user_id: int, days_valid: int = 30) -> str:
    expires_at = (datetime.utcnow() + timedelta(days=days_valid)).strftime('%Y-%m-%d %H:%M:%S')
    payload_dict = {"uid": user_id, "exp": expires_at, "rnd": secrets.token_hex(8)}
    payload_bytes = json.dumps(payload_dict).encode('utf-8')
    sig = hmac.new(SECRET_KEY.encode('utf-8'), payload_bytes, hashlib.sha256).hexdigest()
    token = base64.urlsafe_b64encode(payload_bytes).decode('utf-8') + "." + sig

    try:
        conn = get_db_connection()
        conn.execute(
            "INSERT OR REPLACE INTO auth_tokens (token, user_id, expires_at) VALUES (?, ?, ?)",
            (token, user_id, expires_at)
        )
        conn.commit()
        conn.close()
    except Exception:
        pass

    return token

def verify_session_token(token: str) -> Optional[int]:
    if not token or "." not in token:
        return None
    try:
        parts = token.split(".")
        if len(parts) != 2:
            return None
        payload_b64, sig = parts
        # Fix padding if needed
        rem = len(payload_b64) % 4
        if rem > 0:
            payload_b64 += "=" * (4 - rem)
        payload_bytes = base64.urlsafe_b64decode(payload_b64.encode('utf-8'))
        expected_sig = hmac.new(SECRET_KEY.encode('utf-8'), payload_bytes, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected_sig):
            return None
        data = json.loads(payload_bytes.decode('utf-8'))
        exp = datetime.strptime(data["exp"], '%Y-%m-%d %H:%M:%S')
        if datetime.utcnow() > exp:
            return None
        return int(data["uid"])
    except Exception:
        return None

def revoke_session_token(token: str):
    try:
        conn = get_db_connection()
        conn.execute("DELETE FROM auth_tokens WHERE token = ?", (token,))
        conn.commit()
        conn.close()
    except Exception:
        pass

def get_current_user_optional(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Security(security)
) -> Optional[dict]:
    token = None
    if credentials and credentials.credentials:
        token = credentials.credentials
    elif "authorization" in request.headers:
        auth_header = request.headers.get("authorization")
        if auth_header and auth_header.lower().startswith("bearer "):
            token = auth_header[7:].strip()
    elif "Authorization" in request.headers:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.lower().startswith("bearer "):
            token = auth_header[7:].strip()
    elif "x-auth-token" in request.headers:
        token = request.headers.get("x-auth-token")
    elif "token" in request.cookies:
        token = request.cookies.get("token")
    elif "unigram_token" in request.cookies:
        token = request.cookies.get("unigram_token")
    elif "token" in request.query_params:
        token = request.query_params.get("token")

    if not token:
        return None

    # 1. Try stateless HMAC token verification first (works across Vercel serverless functions)
    uid = verify_session_token(token)
    
    conn = get_db_connection()
    user_row = None

    if uid is not None:
        user_row = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()

    # 2. Fallback to auth_tokens database table
    if not user_row:
        row = conn.execute("""
            SELECT u.*, t.expires_at as token_expires
            FROM auth_tokens t
            JOIN users u ON t.user_id = u.id
            WHERE t.token = ?
        """, (token,)).fetchone()
        if row:
            try:
                exp = datetime.strptime(row["token_expires"], '%Y-%m-%d %H:%M:%S')
                if datetime.utcnow() <= exp:
                    user_row = row
            except Exception:
                user_row = row

    conn.close()

    if not user_row:
        return None

    user = dict(user_row)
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
