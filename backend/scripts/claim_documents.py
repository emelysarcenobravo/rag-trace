"""
Give documents uploaded before accounts existed to one user.

Documents created before private documents were added have no owner, so
nobody can see them. This assigns all of them to one account. It never marks
anything as a demo document.

Run from the backend/ directory (with the virtual environment active):

    python -m scripts.claim_documents --email you@example.com          # preview
    python -m scripts.claim_documents --email you@example.com --yes    # apply

Sign up in the app first, so the account exists. If your database has no
Supabase auth schema, pass --user-id <uuid> instead of --email.
"""

import argparse
import sys
from uuid import UUID

from app.db.database import get_connection

UNCLAIMED_SQL = "owner_id IS NULL AND NOT is_demo"


def find_user_id(cursor, email: str) -> UUID | None:
    """The Supabase user id for an email (case-insensitive), or None."""
    cursor.execute("SELECT to_regclass('auth.users') IS NOT NULL")
    if not cursor.fetchone()[0]:
        raise SystemExit(
            "This database has no Supabase auth schema. Use --user-id instead of --email."
        )
    cursor.execute("SELECT id FROM auth.users WHERE lower(email) = lower(%s)", (email,))
    row = cursor.fetchone()
    return row[0] if row else None


def claim_documents(user_id: UUID, apply: bool) -> list[tuple[UUID, str]]:
    """
    The unclaimed documents (id, filename). When `apply` is true they are
    assigned to `user_id`, in a single transaction.
    """
    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute(
            f"SELECT id, filename FROM documents WHERE {UNCLAIMED_SQL} ORDER BY created_at, id"
        )
        documents = cursor.fetchall()

        if apply and documents:
            cursor.execute(
                f"UPDATE documents SET owner_id = %s WHERE {UNCLAIMED_SQL}",
                (user_id,),
            )
    return documents


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    who = parser.add_mutually_exclusive_group(required=True)
    who.add_argument("--email", help="Email of the account that should own the documents.")
    who.add_argument("--user-id", type=UUID, help="Supabase user id, if there is no auth schema.")
    parser.add_argument("--yes", action="store_true", help="Apply the change (default: preview only).")
    args = parser.parse_args(argv)

    user_id = args.user_id
    if args.email:
        with get_connection() as connection, connection.cursor() as cursor:
            user_id = find_user_id(cursor, args.email)
        if user_id is None:
            print(f"No account found for {args.email}. Sign up in the app first.", file=sys.stderr)
            return 1

    documents = claim_documents(user_id, apply=args.yes)

    if not documents:
        print("There are no unclaimed documents. Nothing to do.")
        return 0

    print(f"{len(documents)} unclaimed document(s):")
    for _document_id, filename in documents:
        print(f"  - {filename}")

    if args.yes:
        print(f"Assigned to user {user_id}. They are now private to that account.")
    else:
        print("Preview only. Run again with --yes to assign them.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
