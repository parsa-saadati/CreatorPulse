"""Isolate short-lived demo pairs, keeping the original local seed intact."""

import sqlalchemy as sa

from alembic import op

revision = "0002"
down_revision = "0001"


def upgrade():
    op.add_column("users", sa.Column("workspace_id", sa.Uuid(), nullable=True))
    op.create_check_constraint("guest_workspace", "users", "workspace_id IS NULL OR is_demo")
    op.create_unique_constraint("workspace_role", "users", ["workspace_id", "role"])
    op.drop_index("one_demo_per_role", table_name="users")
    op.create_index(
        "one_demo_per_role",
        "users",
        ["role"],
        unique=True,
        postgresql_where=sa.text("is_demo AND workspace_id IS NULL"),
    )


def downgrade():
    # Refuse to collapse multiple guest pairs into one shared demo.
    if op.get_bind().scalar(
        sa.text("SELECT EXISTS(SELECT 1 FROM users WHERE workspace_id IS NOT NULL)")
    ):
        raise RuntimeError("Retire guest workspaces before downgrade")
    op.drop_index("one_demo_per_role", table_name="users")
    op.create_index(
        "one_demo_per_role", "users", ["role"], unique=True, postgresql_where=sa.text("is_demo")
    )
    op.drop_constraint("workspace_role", "users")
    op.drop_constraint("guest_workspace", "users")
    op.drop_column("users", "workspace_id")
