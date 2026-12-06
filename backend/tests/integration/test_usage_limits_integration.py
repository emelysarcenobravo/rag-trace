"""Usage limits against a real database."""

from uuid import uuid4

import pytest

from app.db.database import get_connection
from app.services.usage_limits import LimitExceeded, check_and_record


@pytest.fixture
def users():
    """Fresh user ids; their usage events are removed afterwards."""
    created = []

    def new_user():
        created.append(uuid4())
        return created[-1]

    yield new_user
    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute("DELETE FROM usage_events WHERE user_id = ANY(%s)", (created,))


def events(user_id, kind):
    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute(
            "SELECT COUNT(*) FROM usage_events WHERE user_id = %s AND kind = %s", (user_id, kind)
        )
        return cursor.fetchone()[0]


def site_questions_today():
    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute(
            "SELECT COUNT(*) FROM usage_events WHERE kind = 'question'"
            " AND created_at >= date_trunc('day', NOW() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'"
        )
        return cursor.fetchone()[0]


def test_per_user_question_limit(monkeypatch, users):
    monkeypatch.setenv("QUESTIONS_PER_USER_PER_HOUR", "2")
    monkeypatch.setenv("QUESTIONS_PER_DAY_SITE_WIDE", "0")
    user, other = users(), users()

    check_and_record(user, "question")
    check_and_record(user, "question")
    with pytest.raises(LimitExceeded) as caught:
        check_and_record(user, "question")

    assert "limit of 2 questions per hour" in caught.value.message
    assert caught.value.retry_after_seconds == 3600
    assert events(user, "question") == 2  # the refused question wasn't counted
    check_and_record(other, "question")  # other users are unaffected


def test_per_user_upload_limit(monkeypatch, users):
    monkeypatch.setenv("UPLOADS_PER_USER_PER_DAY", "1")
    user = users()

    check_and_record(user, "upload")
    with pytest.raises(LimitExceeded, match="limit of 1 uploads per day"):
        check_and_record(user, "upload")
    assert events(user, "upload") == 1


def test_site_wide_daily_question_limit(monkeypatch, users):
    monkeypatch.setenv("QUESTIONS_PER_USER_PER_HOUR", "0")
    # Whatever has been asked today plus one more question.
    monkeypatch.setenv("QUESTIONS_PER_DAY_SITE_WIDE", str(site_questions_today() + 1))

    check_and_record(users(), "question")
    with pytest.raises(LimitExceeded, match="daily limit of questions"):
        check_and_record(users(), "question")


def test_zero_turns_limits_off(monkeypatch, users):
    monkeypatch.setenv("QUESTIONS_PER_USER_PER_HOUR", "0")
    monkeypatch.setenv("QUESTIONS_PER_DAY_SITE_WIDE", "0")
    user = users()

    for _ in range(5):
        check_and_record(user, "question")
    assert events(user, "question") == 5
