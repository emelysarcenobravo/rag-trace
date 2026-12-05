from unittest.mock import MagicMock, patch

from app.services import cleanup


def fake_database(has_auth_schema, rowcount=0):
    cursor = MagicMock()
    cursor.fetchone.return_value = (has_auth_schema,)
    cursor.rowcount = rowcount
    connection = MagicMock()
    connection.__enter__.return_value.cursor.return_value.__enter__.return_value = cursor
    return MagicMock(return_value=connection), cursor


def test_stale_guest_sign_ins_without_documents_are_removed_on_supabase():
    get_connection, cursor = fake_database(has_auth_schema=True, rowcount=3)

    with patch.object(cleanup, "get_connection", get_connection):
        assert cleanup.delete_stale_anonymous_users(days=30) == 3

    sql, parameters = cursor.execute.call_args.args
    assert "DELETE FROM auth.users" in sql
    assert "is_anonymous" in sql
    assert "NOT EXISTS" in sql  # never removes a guest who still owns documents
    assert parameters == (30,)


def test_databases_without_supabase_auth_are_skipped():
    get_connection, cursor = fake_database(has_auth_schema=False)

    with patch.object(cleanup, "get_connection", get_connection):
        assert cleanup.delete_stale_anonymous_users(days=30) == 0

    assert cursor.execute.call_count == 1  # only the auth schema check


def test_files_outside_the_uploads_folder_are_never_deleted(tmp_path):
    outside = tmp_path / "important.pdf"
    outside.write_bytes(b"keep me")

    cleanup._remove_upload(str(outside))
    cleanup._remove_upload("../README.md")

    assert outside.exists()
    assert (cleanup.BACKEND_DIRECTORY.parent / "README.md").exists()
