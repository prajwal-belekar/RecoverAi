"""
Pytest isolation: configure a throwaway SQLite database and deterministic
AI fallback BEFORE any test module imports the app, so the suite never
touches the developer's real resolveai.db.
"""
import os
import tempfile

_tmp = tempfile.NamedTemporaryFile(suffix="-resolveai-tests.db", delete=False)
_tmp.close()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp.name}"
os.environ.setdefault("USE_MOCK_AI", "true")
os.environ["RATE_LIMIT_ENABLED"] = "false"
os.environ.pop("OPENAI_API_KEY", None)
