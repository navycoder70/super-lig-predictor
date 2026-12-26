"""Optional local FastAPI host with PostgreSQL snapshot storage."""
import json
import os
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles

root = Path(__file__).parent / "docs"
dsn = os.getenv("DATABASE_URL")
snapshot = {k: json.loads((root / (k + ".json")).read_text(encoding="utf8"))
            for k in ("data", "history")}

@asynccontextmanager
async def lifespan(app):
    if dsn:
        import psycopg
        with psycopg.connect(dsn) as conn:
            conn.execute("CREATE TABLE IF NOT EXISTS snapshots (day date PRIMARY KEY, payload jsonb NOT NULL)")
            conn.execute("INSERT INTO snapshots VALUES (%s,%s::jsonb) ON CONFLICT(day) DO UPDATE SET payload=excluded.payload",
                         (snapshot["data"]["date"],json.dumps(snapshot)))
    yield

app = FastAPI(title="Şampiyon AI", lifespan=lifespan,docs_url="/api/docs")

def read(key):
    if not dsn:
        return snapshot[key]
    import psycopg
    with psycopg.connect(dsn) as conn:
        return conn.execute("SELECT payload -> %s::text FROM snapshots WHERE day=%s",
                            (key,snapshot["data"]["date"])).fetchone()[0]

@app.get("/data.json")
def data():
    return read("data")

@app.get("/history.json")
def history():
    return read("history")

@app.get("/api/seasons/{year}")
def season(year:int):
    rows=history().get(str(year))
    if rows is None:
        raise HTTPException(404, "Sezon bulunamadı")
    return rows

app.mount("/",StaticFiles(directory=root,html=True),name="frontend")
