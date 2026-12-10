from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from ...database import get_db
from ...models import User, Workspace
from ...schemas.auth import UserResponse
from ...core.auth import get_current_user

router = APIRouter()


def _is_admin(db: Session, current_user: User) -> bool:
    if current_user.role in ("admin", "owner"):
        return True
    if current_user.workspace_id:
        ws = db.query(Workspace).filter(Workspace.id == current_user.workspace_id).first()
        return bool(ws and ws.owner_id == current_user.id)
    return False


def _get_member(db: Session, user_id: int, current_user) -> User:
    if not current_user.workspace_id:
        raise HTTPException(status_code=404, detail="User not found")
    user = db.query(User).filter(User.id == user_id, User.workspace_id == current_user.workspace_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


@router.get("/", response_model=list[UserResponse], status_code=200)
def list_users(skip: int = Query(0, ge=0), limit: int = Query(100, ge=1, le=500), db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    if not current_user.workspace_id:
        return []
    return db.query(User).filter(User.workspace_id == current_user.workspace_id).offset(skip).limit(limit).all()


@router.get("/{user_id}", response_model=UserResponse, status_code=200)
def get_user(user_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return _get_member(db, user_id, current_user)


@router.patch("/{user_id}", response_model=UserResponse, status_code=200)
def update_user(user_id: int, is_active: bool, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    user = _get_member(db, user_id, current_user)
    if user_id == current_user.id and not is_active:
        raise HTTPException(status_code=400, detail="You cannot deactivate your own account")
    if not _is_admin(db, current_user) and user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only workspace admins can modify other members")
    user.is_active = is_active
    db.commit()
    db.refresh(user)
    return user


@router.delete("/{user_id}", status_code=204)
def delete_user(user_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    user = _get_member(db, user_id, current_user)
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot delete your own account")
    if not _is_admin(db, current_user):
        raise HTTPException(status_code=403, detail="Only workspace admins/owners can remove members")
    db.delete(user)
    db.commit()
    return None
