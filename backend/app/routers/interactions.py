import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app import crud, schemas
from app.database import get_db

router = APIRouter(prefix="/api/interactions", tags=["interactions"])


@router.post("", response_model=schemas.InteractionOut, status_code=201)
def create_interaction(payload: schemas.InteractionCreate, db: Session = Depends(get_db)):
    interaction = crud.create_interaction(db, payload)
    return interaction


@router.get("", response_model=list[schemas.InteractionOut])
def list_interactions(
    limit: int = Query(50, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return crud.list_interactions(db, limit=limit, offset=offset)


@router.get("/hcps/search", response_model=list[schemas.HCPOut])
def search_hcps(q: str = Query(..., min_length=1), db: Session = Depends(get_db)):
    return crud.search_hcps(db, q)


@router.get("/{interaction_id}", response_model=schemas.InteractionOut)
def get_interaction(interaction_id: uuid.UUID, db: Session = Depends(get_db)):
    interaction = crud.get_interaction(db, interaction_id)
    if not interaction:
        raise HTTPException(status_code=404, detail="Interaction not found")
    return interaction
