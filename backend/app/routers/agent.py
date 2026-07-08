from fastapi import APIRouter, HTTPException

from app import schemas
from app.agent.graph import run_agent
from app.models import SentimentEnum

router = APIRouter(prefix="/api/agent", tags=["agent"])


def _normalize_sentiment(value):
    if not value:
        return None
    value = str(value).strip().lower()
    return value if value in {s.value for s in SentimentEnum} else None


@router.post("/parse", response_model=schemas.AgentParseResponse)
def parse_utterance(payload: schemas.AgentParseRequest):
    if not payload.text.strip():
        raise HTTPException(status_code=400, detail="text must not be empty")

    try:
        result = run_agent(payload.text)
    except Exception as exc:  # noqa: BLE001 - surface Groq/agent errors to the client
        raise HTTPException(status_code=502, detail=f"Agent error: {exc}") from exc

    extracted = result.get("extracted", {})

    return schemas.AgentParseResponse(
        hcp_name=extracted.get("hcp_name"),
        interaction_type=extracted.get("interaction_type"),
        sentiment=_normalize_sentiment(extracted.get("sentiment")),
        topics_discussed=extracted.get("topics_discussed"),
        outcomes=extracted.get("outcomes"),
        materials=extracted.get("materials") or [],
        samples=extracted.get("samples") or [],
        suggested_follow_ups=result.get("suggested_follow_ups", []),
        assistant_message=result.get("assistant_message", ""),
    )
