import uuid
from datetime import date, time, datetime
from typing import Optional, List

from pydantic import BaseModel, ConfigDict

from app.models import SentimentEnum, InteractionTypeEnum


# ---------- Nested list-item schemas ----------

class MaterialOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    name: str


class SampleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    name: str


class FollowUpOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    description: str
    is_ai_suggested: bool


# ---------- HCP ----------

class HCPBase(BaseModel):
    name: str
    specialty: Optional[str] = None


class HCPCreate(HCPBase):
    pass


class HCPOut(HCPBase):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    created_at: datetime


# ---------- Interaction ----------

class InteractionCreate(BaseModel):
    hcp_name: str
    interaction_type: InteractionTypeEnum = InteractionTypeEnum.meeting
    interaction_date: date
    interaction_time: time
    attendees: Optional[str] = None
    topics_discussed: Optional[str] = None
    outcomes: Optional[str] = None
    sentiment: SentimentEnum = SentimentEnum.neutral
    materials: List[str] = []
    samples: List[str] = []
    follow_ups: List[str] = []


class InteractionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    hcp: HCPOut
    interaction_type: InteractionTypeEnum
    interaction_date: date
    interaction_time: time
    attendees: Optional[str]
    topics_discussed: Optional[str]
    outcomes: Optional[str]
    sentiment: SentimentEnum
    materials: List[MaterialOut]
    samples: List[SampleOut]
    follow_ups: List[FollowUpOut]
    created_at: datetime


# ---------- AI Agent ----------

class AgentParseRequest(BaseModel):
    text: str


class AgentParseResponse(BaseModel):
    hcp_name: Optional[str] = None
    interaction_type: Optional[str] = None
    sentiment: Optional[SentimentEnum] = None
    topics_discussed: Optional[str] = None
    outcomes: Optional[str] = None
    materials: List[str] = []
    samples: List[str] = []
    suggested_follow_ups: List[str] = []
    assistant_message: str
