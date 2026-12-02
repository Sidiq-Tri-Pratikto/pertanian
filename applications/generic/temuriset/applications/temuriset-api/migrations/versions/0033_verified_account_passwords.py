"""Optional password verification for accounts created with an email challenge."""

import sqlalchemy as sa
from alembic import op

revision = "0033"
down_revision = "0032"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("accounts", sa.Column("password_hash", sa.String(160), nullable=True))
    op.add_column("email_codes", sa.Column("pending_password_hash", sa.String(160), nullable=True))
    op.add_column("email_codes", sa.Column("browser_token_sha256", sa.String(64), nullable=True))
    op.create_table(
        "password_login_attempts",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("email_sha256", sa.String(64), nullable=False),
        sa.Column("address_sha256", sa.String(64), nullable=False),
    )
    op.create_index("ix_password_attempt_email_time", "password_login_attempts", ["email_sha256", "created_at"])
    op.create_index("ix_password_attempt_address_time", "password_login_attempts", ["address_sha256", "created_at"])
    op.create_index("ix_password_attempt_time", "password_login_attempts", ["created_at"])


def downgrade() -> None:
    op.drop_table("password_login_attempts")
    op.drop_column("email_codes", "browser_token_sha256")
    op.drop_column("email_codes", "pending_password_hash")
    op.drop_column("accounts", "password_hash")
