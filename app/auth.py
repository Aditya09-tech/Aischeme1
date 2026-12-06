"""SQLite-backed accounts and signed bearer sessions. Never store plaintext passwords."""
import hashlib
import hmac
import os
import secrets
import sqlite3
import time
from pathlib import Path

from fastapi import Header, HTTPException
from pydantic import BaseModel, EmailStr, Field

DB_PATH = Path(os.getenv("AUTH_DB_PATH", str(Path(__file__).resolve().parent.parent / "data" / "users.db")))
SESSION_SECONDS = 7 * 24 * 3600

class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

class RegisterRequest(Credentials):
    name: str = Field(min_length=2, max_length=80)

def connect():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA busy_timeout = 10000")
    conn.execute("""CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        salt TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL
    )""")
    conn.execute("""CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        FOREIGN KEY(user_id) REFERENCES users(id)
    )""")
    return conn

def hash_password(password, salt):
    return hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1).hex()

def token_digest(token):
    return hashlib.sha256(token.encode()).hexdigest()

def public_user(row):
    return {"id": row["id"], "name": row["name"], "email": row["email"]}

def issue_session(conn, user_id):
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    conn.execute("DELETE FROM sessions WHERE expires_at <= ?", (now,))
    conn.execute("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
                 (token_digest(token), user_id, now + SESSION_SECONDS))
    return token

def register(payload: RegisterRequest):
    email = str(payload.email).lower().strip()
    salt = secrets.token_hex(16)
    with connect() as conn:
        try:
            cur = conn.execute(
                "INSERT INTO users (name, email, salt, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
                (payload.name.strip(), email, salt, hash_password(payload.password, salt), int(time.time())))
        except sqlite3.IntegrityError:
            raise HTTPException(status_code=409, detail="An account with this email already exists.")
        token = issue_session(conn, cur.lastrowid)
        user = conn.execute("SELECT * FROM users WHERE id=?", (cur.lastrowid,)).fetchone()
    return {"access_token": token, "token_type": "bearer", "user": public_user(user)}

def login(payload: Credentials):
    email = str(payload.email).lower().strip()
    with connect() as conn:
        user = conn.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
        candidate = hash_password(payload.password, user["salt"] if user else "00" * 16)
        if not user or not hmac.compare_digest(candidate, user["password_hash"]):
            raise HTTPException(status_code=401, detail="Invalid email or password.")
        token = issue_session(conn, user["id"])
    return {"access_token": token, "token_type": "bearer", "user": public_user(user)}

def authenticated_user(authorization: str | None = Header(default=None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Please sign in to continue.")
    token = authorization[7:].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Invalid session.")
    with connect() as conn:
        user = conn.execute("""SELECT users.* FROM sessions
            JOIN users ON users.id=sessions.user_id
            WHERE sessions.token_hash=? AND sessions.expires_at>?""",
            (token_digest(token), int(time.time()))).fetchone()
    if user is None:
        raise HTTPException(status_code=401, detail="Session expired. Please sign in again.")
    return public_user(user)

def logout(authorization: str | None = Header(default=None)):
    if authorization and authorization.startswith("Bearer "):
        with connect() as conn:
            conn.execute("DELETE FROM sessions WHERE token_hash=?", (token_digest(authorization[7:].strip()),))
    return {"ok": True}
