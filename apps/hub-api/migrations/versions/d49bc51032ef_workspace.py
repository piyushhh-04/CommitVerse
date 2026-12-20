"""workspace

Revision ID: d49bc51032ef
Revises: c3f7a9e5b214
Create Date: 2026-12-20 11:48:22.445601
"""

from __future__ import annotations

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd49bc51032ef'
down_revision: Union[str, None] = 'c3f7a9e5b214'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('teams',
    sa.Column('organization_id', sa.Uuid(), nullable=False),
    sa.Column('name', sa.String(length=63), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('CURRENT_TIMESTAMP'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('CURRENT_TIMESTAMP'), nullable=False),
    sa.CheckConstraint('length(name) > 0 AND lower(name) = name', name=op.f('ck_teams_team_slug')),
    sa.ForeignKeyConstraint(['organization_id'], ['organizations.id'], name=op.f('fk_teams_organization_id_organizations'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('organization_id', 'name', name=op.f('pk_teams'))
    )
    op.create_table('releases',
    sa.Column('repository_id', sa.Uuid(), nullable=False),
    sa.Column('tag', sa.String(length=255), nullable=False),
    sa.Column('commit_id', sa.String(length=40), nullable=False),
    sa.Column('notes', sa.String(length=10000), nullable=False),
    sa.Column('author_id', sa.Uuid(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('CURRENT_TIMESTAMP'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('CURRENT_TIMESTAMP'), nullable=False),
    sa.CheckConstraint('length(commit_id) = 40 AND length(notes) > 0', name=op.f('ck_releases_release_content')),
    sa.ForeignKeyConstraint(['author_id'], ['users.id'], name=op.f('fk_releases_author_id_users'), ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['repository_id'], ['repositories.id'], name=op.f('fk_releases_repository_id_repositories'), ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('repository_id', 'tag', name=op.f('pk_releases'))
    )
    op.create_index(op.f('ix_releases_author_id'), 'releases', ['author_id'], unique=False)
    op.create_index('ix_releases_timeline', 'releases', ['repository_id', 'created_at'], unique=False)
    op.create_table('team_memberships',
    sa.Column('organization_id', sa.Uuid(), nullable=False),
    sa.Column('team', sa.String(length=63), nullable=False),
    sa.Column('user_id', sa.Uuid(), nullable=False),
    sa.ForeignKeyConstraint(['organization_id', 'team'], ['teams.organization_id', 'teams.name'], name=op.f('fk_team_memberships_organization_id_teams'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['organization_id', 'user_id'], ['organization_memberships.organization_id', 'organization_memberships.user_id'], name=op.f('fk_team_memberships_organization_id_organization_memberships'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('organization_id', 'team', 'user_id', name=op.f('pk_team_memberships'))
    )
    op.create_index('ix_team_roster_member', 'team_memberships', ['organization_id', 'user_id'], unique=False)
    op.add_column('pull_request_reviews', sa.Column('source_commit', sa.String(length=40), nullable=True))
    op.create_index('ix_review_timeline', 'pull_request_reviews', ['pull_request_id', 'created_at'], unique=False)
    op.add_column('repositories', sa.Column('archived', sa.Boolean(), server_default=sa.text('false'), nullable=False))


def downgrade() -> None:
    op.drop_column('repositories', 'archived')
    op.drop_index('ix_review_timeline', table_name='pull_request_reviews')
    op.drop_column('pull_request_reviews', 'source_commit')
    op.drop_index('ix_team_roster_member', table_name='team_memberships')
    op.drop_table('team_memberships')
    op.drop_index('ix_releases_timeline', table_name='releases')
    op.drop_index(op.f('ix_releases_author_id'), table_name='releases')
    op.drop_table('releases')
    op.drop_table('teams')
