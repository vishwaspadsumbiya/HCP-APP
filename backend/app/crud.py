from sqlalchemy.orm import Session

from app import models, schemas


def get_or_create_hcp(db: Session, name: str) -> models.HCP:
    hcp = db.query(models.HCP).filter(models.HCP.name.ilike(name.strip())).first()
    if hcp:
        return hcp
    hcp = models.HCP(name=name.strip())
    db.add(hcp)
    db.flush()
    return hcp


def create_interaction(db: Session, payload: schemas.InteractionCreate) -> models.Interaction:
    hcp = get_or_create_hcp(db, payload.hcp_name)

    interaction = models.Interaction(
        hcp_id=hcp.id,
        interaction_type=payload.interaction_type,
        interaction_date=payload.interaction_date,
        interaction_time=payload.interaction_time,
        attendees=payload.attendees,
        topics_discussed=payload.topics_discussed,
        outcomes=payload.outcomes,
        sentiment=payload.sentiment,
    )
    db.add(interaction)
    db.flush()

    for m in payload.materials:
        db.add(models.Material(interaction_id=interaction.id, name=m))
    for s in payload.samples:
        db.add(models.Sample(interaction_id=interaction.id, name=s))
    for f in payload.follow_ups:
        db.add(models.FollowUp(interaction_id=interaction.id, description=f, is_ai_suggested=False))

    db.commit()
    db.refresh(interaction)
    return interaction


def list_interactions(db: Session, limit: int = 50, offset: int = 0):
    return (
        db.query(models.Interaction)
        .order_by(models.Interaction.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )


def get_interaction(db: Session, interaction_id):
    return db.query(models.Interaction).filter(models.Interaction.id == interaction_id).first()


def search_hcps(db: Session, query: str, limit: int = 10):
    return (
        db.query(models.HCP)
        .filter(models.HCP.name.ilike(f"%{query.strip()}%"))
        .limit(limit)
        .all()
    )
