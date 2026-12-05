from datetime import datetime
from uuid import UUID

from sqlalchemy import Column, DateTime, String, UniqueConstraint
from sqlmodel import Field, SQLModel


class IdentityRow(SQLModel, table=True):
    __tablename__ = "auth_identities"
    __table_args__ = (UniqueConstraint("issuer", "subject"),)
    id: UUID = Field(primary_key=True)
    user_id: UUID = Field(foreign_key="users.id", ondelete="CASCADE", index=True)
    issuer: str
    subject: str


class PasswordCredentialRow(SQLModel, table=True):
    __tablename__ = "auth_password_credentials"
    user_id: UUID = Field(foreign_key="users.id", ondelete="CASCADE", primary_key=True)
    email: str = Field(sa_column=Column(String(254), nullable=False, unique=True, index=True))
    password_hash: str


class AttemptRow(SQLModel, table=True):
    __tablename__ = "auth_attempts"
    state_hash: str = Field(primary_key=True)
    verifier: str
    nonce: str
    expires_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False, index=True)
    )


class LoginRow(SQLModel, table=True):
    __tablename__ = "auth_sessions"
    token_hash: str = Field(primary_key=True)
    user_id: UUID = Field(foreign_key="users.id", ondelete="CASCADE", index=True)
    expires_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False, index=True)
    )
