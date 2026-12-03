"""Store optional public maker credits and consent to show a pitching aggregate.

Revision ID: 0030
Revises: 0029
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0030"
down_revision: str | None = "0029"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("invention_public_pages", sa.Column("creator_name", sa.String(200), nullable=True))
    op.add_column("invention_public_pages", sa.Column("institution_name", sa.String(160), nullable=True))
    op.add_column(
        "invention_public_pages",
        sa.Column("show_pitching_activity", sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade() -> None:
    op.drop_column("invention_public_pages", "show_pitching_activity")
    op.drop_column("invention_public_pages", "institution_name")
    op.drop_column("invention_public_pages", "creator_name")
