"""Attribute invention saves to verified-account activity (spec 061).

Revision ID: 0028
Revises: 0027
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0028"
down_revision: str | None = "0027"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("saved_items", sa.Column("saved_by_account_id", sa.Uuid(), nullable=True))
    op.create_index(
        "ix_saved_items_subject_account", "saved_items", ["subject_type", "subject_id", "saved_by_account_id"]
    )
    # A legacy personal save identifies exactly one account. An organization's save cannot identify its author.
    op.execute(
        sa.text("""
            UPDATE saved_items AS saved
            SET saved_by_account_id = party.account_id
            FROM parties AS party
            WHERE saved.subject_type = 'INVENTION'
              AND saved.party_id = party.id
              AND party.kind = 'personal'
        """)
    )


def downgrade() -> None:
    op.drop_index("ix_saved_items_subject_account", table_name="saved_items")
    op.drop_column("saved_items", "saved_by_account_id")
