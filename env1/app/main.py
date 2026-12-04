from pathlib import Path
import firebase_admin
from firebase_admin import auth as fb_auth
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from google.cloud import firestore
from app.config import get_settings
from app.flight_log import fetch_flight_logs
from app.orchestrator import execute_phase_one, execute_phase_two, execute_rerun

settings = get_settings()
if not firebase_admin._apps:
    firebase_admin.initialize_app(options={"projectId": settings.project_id})

app = FastAPI(title="Strata Brain Build 2 Core (ENV1)", version="2.1.0-env1")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ProposeRequest(BaseModel):
    objective: str = Field(..., min_length=3, max_length=2000)
    action_lane: str = Field(default="COMMAND")


class DecideRequest(BaseModel):
    decision: str = Field(..., pattern="^(APPROVE|REJECT|approve|reject)$")


class RerunRequest(BaseModel):
    wrap_id: str = Field(..., min_length=3, max_length=200)
    source_run_id: str = Field(..., min_length=3, max_length=200)


def verify_founder(authorization: str | None = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="MISSING_BEARER_TOKEN")
    token = authorization.split(" ", 1)[1].strip()
    try:
        decoded = fb_auth.verify_id_token(token)
    except Exception as exc:
        raise HTTPException(status_code=401, detail=f"INVALID_ID_TOKEN: {exc}") from exc
    if decoded.get("uid") != settings.ron_sumay_uid:
        raise HTTPException(status_code=403, detail="FOUNDER_UID_MISMATCH")
    return decoded

@app.get("/health")
def health():
    return {"status": "ok", "service": "strata-brain-env1", "env": settings.env, "project": settings.project_id, "region": settings.region}


@app.get("/api/v1/public-config")
def public_config():
    return {"firebaseConfig": settings.firebase_web_config, "projectId": settings.project_id, "region": settings.region, "env": settings.env}


@app.post("/api/v1/runs/propose")
def propose_run(req: ProposeRequest, user: dict = Depends(verify_founder)):
    try:
        return execute_phase_one(actor_uid=user["uid"], objective=req.objective, action_lane=req.action_lane)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/v1/runs/{run_id}/decide")
def decide_run(run_id: str, req: DecideRequest, user: dict = Depends(verify_founder)):
    try:
        return execute_phase_two(actor_uid=user["uid"], run_id=run_id, decision=req.decision)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/rerun")
@app.post("/api/v1/runs/rerun")
def rerun(req: RerunRequest, user: dict = Depends(verify_founder)):
    try:
        return execute_rerun(actor_uid=user["uid"], wrap_id=req.wrap_id, source_run_id=req.source_run_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/v1/runs")
def list_runs(user: dict = Depends(verify_founder)):
    db = firestore.Client(project=settings.project_id)
    items = [d.to_dict() for d in db.collection(settings.fs_collection).limit(60).stream()]
    items.sort(key=lambda x: x.get("created_at", ""), reverse=True)
    return {"runs": items[:15]}


@app.get("/api/v1/audit/logs")
def list_audit_logs(run_id: str | None = None, user: dict = Depends(verify_founder)):
    return {"logs": fetch_flight_logs(limit=50 if run_id else 25, run_id=run_id)}


# ENV 1 Control Room UI, served by this service (never from app.iamstrata.com).
WEB_DIR = Path(__file__).resolve().parent.parent / "web" / "public"
if WEB_DIR.is_dir():
    app.mount("/assets", StaticFiles(directory=WEB_DIR / "assets"), name="assets")

    @app.get("/")
    def index():
        return FileResponse(WEB_DIR / "index.html", headers={"X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin"})

    @app.get("/app.js")
    def app_js():
        return FileResponse(WEB_DIR / "app.js", media_type="text/javascript")

    @app.get("/styles.css")
    def styles_css():
        return FileResponse(WEB_DIR / "styles.css", media_type="text/css")
