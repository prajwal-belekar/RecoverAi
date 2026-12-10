from pydantic import BaseModel, ConfigDict, EmailStr
from typing import Optional

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str
    workspace_name: Optional[str] = None
    workspace_subdomain: Optional[str] = None

class LoginSchema(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: int
    email: EmailStr
    name: str
    role: str = "agent"
    is_active: bool = True
    workspace_id: Optional[int] = None
    model_config = ConfigDict(from_attributes=True)

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"

class WorkspaceCreate(BaseModel):
    name: str
    subdomain: str
    description: Optional[str] = None

class WorkspaceResponse(BaseModel):
    id: int
    name: str
    subdomain: str
    description: Optional[str] = None