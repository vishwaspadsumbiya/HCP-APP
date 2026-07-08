import enum
import uuid
from datetime import datetime, date, time

from sqlalchemy import (
    Column,
    String,
    Text,
    Date,
    Time,
    DateTime,
    ForeignKey,
    Boolean,
    Enum as SAEnum,
)
from sqlalchemy.orm import relationship
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.types import CHAR, TypeDecorator

from app.database import Base


class GUID(TypeDecorator):
    """Platform-independent UUID type.

    Uses Postgres' native UUID type when available, otherwise stores as a
    CHAR(36) string -- this lets the same models work against either
    Postgres or MySQL, per the "MySQL/Postgres SQL" requirement.
    """

    impl = CHAR
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            return dialect.type_descriptor(PG_UUID(as_uuid=True))
        return dialect.type_descriptor(CHAR(36))

    def process_bind_param(self, value, dialect):
        if value is None:
            return value
        if dialect.name == "postgresql":
            return str(value)
        return str(value)

    def process_result_value(self, value, dialect):
        if value is None:
            return value
        return uuid.UUID(str(value))


def gen_uuid():
    return uuid.uuid4()


class SentimentEnum(str, enum.Enum):
    positive = "positive"
    neutral = "neutral"
    negative = "negative"


class InteractionTypeEnum(str, enum.Enum):
    meeting = "Meeting"
    call = "Call"
    conference = "Conference"
    email = "Email"


class HCP(Base):
    __tablename__ = "hcps"

    id = Column(GUID, primary_key=True, default=gen_uuid)
    name = Column(String(255), nullable=False, index=True)
    specialty = Column(String(255), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    interactions = relationship("Interaction", back_populates="hcp", cascade="all, delete-orphan")


class Interaction(Base):
    __tablename__ = "interactions"

    id = Column(GUID, primary_key=True, default=gen_uuid)
    hcp_id = Column(GUID, ForeignKey("hcps.id"), nullable=False)
    interaction_type = Column(SAEnum(InteractionTypeEnum), default=InteractionTypeEnum.meeting)
    interaction_date = Column(Date, default=date.today)
    interaction_time = Column(Time, default=lambda: datetime.utcnow().time())
    attendees = Column(String(500), nullable=True)
    topics_discussed = Column(Text, nullable=True)
    outcomes = Column(Text, nullable=True)
    sentiment = Column(SAEnum(SentimentEnum), default=SentimentEnum.neutral)
    created_at = Column(DateTime, default=datetime.utcnow)

    hcp = relationship("HCP", back_populates="interactions")
    materials = relationship("Material", back_populates="interaction", cascade="all, delete-orphan")
    samples = relationship("Sample", back_populates="interaction", cascade="all, delete-orphan")
    follow_ups = relationship("FollowUp", back_populates="interaction", cascade="all, delete-orphan")


class Material(Base):
    __tablename__ = "materials"

    id = Column(GUID, primary_key=True, default=gen_uuid)
    interaction_id = Column(GUID, ForeignKey("interactions.id"), nullable=False)
    name = Column(String(255), nullable=False)

    interaction = relationship("Interaction", back_populates="materials")


class Sample(Base):
    __tablename__ = "samples"

    id = Column(GUID, primary_key=True, default=gen_uuid)
    interaction_id = Column(GUID, ForeignKey("interactions.id"), nullable=False)
    name = Column(String(255), nullable=False)

    interaction = relationship("Interaction", back_populates="samples")


class FollowUp(Base):
    __tablename__ = "follow_ups"

    id = Column(GUID, primary_key=True, default=gen_uuid)
    interaction_id = Column(GUID, ForeignKey("interactions.id"), nullable=False)
    description = Column(String(500), nullable=False)
    is_ai_suggested = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    interaction = relationship("Interaction", back_populates="follow_ups")
