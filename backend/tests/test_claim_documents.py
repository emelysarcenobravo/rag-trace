from unittest.mock import MagicMock, patch
from uuid import uuid4

from scripts import claim_documents


def database_with(rows, *, has_auth=True, user_row=None):
    """A fake get_connection whose cursor returns the given query results."""
    cursor = MagicMock()
    cursor.fetchall.return_value = rows
    cursor.fetchone.side_effect = [(has_auth,), user_row]
    connection = MagicMock()
    connection.__enter__.return_value.cursor.return_value.__enter__.return_value = cursor
    return MagicMock(return_value=connection), cursor


def executed_sql(cursor) -> list[str]:
    return [call.args[0] for call in cursor.execute.call_args_list]


def test_preview_lists_unclaimed_documents_without_changing_anything(capsys):
    user_id = uuid4()
    get_connection, cursor = database_with([(uuid4(), "essay.pdf")])

    with patch.object(claim_documents, "get_connection", get_connection):
        exit_code = claim_documents.main(["--user-id", str(user_id)])

    assert exit_code == 0
    assert not any(sql.startswith("UPDATE") for sql in executed_sql(cursor))
    output = capsys.readouterr().out
    assert "essay.pdf" in output
    assert "Preview only" in output


def test_yes_assigns_unclaimed_non_demo_documents_to_the_user(capsys):
    user_id = uuid4()
    get_connection, cursor = database_with([(uuid4(), "essay.pdf")])

    with patch.object(claim_documents, "get_connection", get_connection):
        claim_documents.main(["--user-id", str(user_id), "--yes"])

    update = cursor.execute.call_args_list[-1]
    assert update.args[0] == (
        "UPDATE documents SET owner_id = %s WHERE owner_id IS NULL AND NOT is_demo"
    )
    assert update.args[1] == (user_id,)
    assert "Assigned to user" in capsys.readouterr().out


def test_email_is_looked_up_in_supabase_auth(capsys):
    user_id = uuid4()
    get_connection, cursor = database_with([], user_row=(user_id,))

    with patch.object(claim_documents, "get_connection", get_connection):
        exit_code = claim_documents.main(["--email", "Me@Example.com"])

    assert exit_code == 0
    assert cursor.execute.call_args_list[1].args == (
        "SELECT id FROM auth.users WHERE lower(email) = lower(%s)",
        ("Me@Example.com",),
    )
    assert "no unclaimed documents" in capsys.readouterr().out


def test_unknown_email_changes_nothing(capsys):
    get_connection, cursor = database_with([], user_row=None)

    with patch.object(claim_documents, "get_connection", get_connection):
        exit_code = claim_documents.main(["--email", "nobody@example.com", "--yes"])

    assert exit_code == 1
    assert not any(sql.startswith("UPDATE") for sql in executed_sql(cursor))
    assert "Sign up in the app first" in capsys.readouterr().err
