"""Team rosters and release metadata. Git objects remain in Core."""
import uuid

from sqlalchemy import CheckConstraint, ForeignKey, ForeignKeyConstraint, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from commitverse_hub.db.base import Base
from commitverse_hub.db.models._timestamps import TimestampMixin


class Team(TimestampMixin, Base):
    __tablename__ = "teams"
    organization_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), primary_key=True)
    name: Mapped[str] = mapped_column(String(63), primary_key=True)
    __table_args__ = (CheckConstraint("length(name) > 0 AND lower(name) = name", name="team_slug"),)


class TeamMember(Base):
    __tablename__ = "team_memberships"
    organization_id: Mapped[uuid.UUID] = mapped_column(primary_key=True)
    team: Mapped[str] = mapped_column(String(63), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(primary_key=True)
    __table_args__ = (
        ForeignKeyConstraint(["organization_id", "team"], ["teams.organization_id", "teams.name"], ondelete="CASCADE"),
        ForeignKeyConstraint(["organization_id", "user_id"], ["organization_memberships.organization_id", "organization_memberships.user_id"], ondelete="CASCADE"),
        Index("ix_team_roster_member", "organization_id", "user_id"),
    )


class Release(TimestampMixin, Base):
    __tablename__ = "releases"
    repository_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("repositories.id", ondelete="RESTRICT"), primary_key=True)
    tag: Mapped[str] = mapped_column(String(255), primary_key=True)
    commit_id: Mapped[str] = mapped_column(String(40))
    notes: Mapped[str] = mapped_column(String(10000))
    author_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), index=True)
    __table_args__ = (
        CheckConstraint("length(commit_id) = 40 AND length(notes) > 0", name="release_content"),
        Index("ix_releases_timeline", "repository_id", "created_at"),
    )
