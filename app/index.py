"""Vercel's FastAPI entrypoint; local Uvicorn can still use app.main:app."""
from app.main import app

__all__ = ["app"]
