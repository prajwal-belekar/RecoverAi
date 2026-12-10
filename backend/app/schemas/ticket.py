from pydantic import BaseModel, ConfigDict
from typing import Optional
from datetime import datetime

class TicketCreate(BaseModel):
    title: str
    description: Optional[str] = None
    category: Optional[str] = None
    customer_name: Optional[str] = None
    customer_email: Optional[str] = None

class TicketUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None
    priority: Optional[str] = None
    category: Optional[str] = None
    sentiment: Optional[str] = None
    department: Optional[str] = None
    agent_id: Optional[int] = None

class TicketMessageCreate(BaseModel):
    message: str

class TicketResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: Optional[str] = None
    status: str
    priority: str
    category: Optional[str] = None
    sentiment: Optional[str] = None
    department: Optional[str] = None
    customer_name: Optional[str] = None
    customer_email: Optional[str] = None
    agent_id: Optional[int] = None
    workspace_id: Optional[int] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
