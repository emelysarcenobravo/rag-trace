import pytest

from app.core import settings


def test_defaults_match_the_moderate_limits(monkeypatch):
    for name in ("QUESTIONS_PER_USER_PER_HOUR", "UPLOADS_PER_USER_PER_DAY",
                 "QUESTIONS_PER_DAY_SITE_WIDE", "GUEST_DOCUMENT_HOURS",
                 "ANONYMOUS_USER_DAYS", "CLEANUP_INTERVAL_MINUTES", "CORS_ALLOWED_ORIGINS"):
        monkeypatch.delenv(name, raising=False)

    assert settings.questions_per_user_per_hour() == 20
    assert settings.uploads_per_user_per_day() == 5
    assert settings.questions_per_day_site_wide() == 300
    assert settings.guest_document_hours() == 24
    assert settings.anonymous_user_days() == 30
    assert settings.cleanup_interval_minutes() == 60
    assert settings.allowed_origins() == ["http://localhost:5173"]


def test_values_can_be_changed_and_zero_turns_a_limit_off(monkeypatch):
    monkeypatch.setenv("QUESTIONS_PER_USER_PER_HOUR", "0")
    monkeypatch.setenv("UPLOADS_PER_USER_PER_DAY", " 7 ")

    assert settings.questions_per_user_per_hour() == 0
    assert settings.uploads_per_user_per_day() == 7


def test_cors_origins_are_a_comma_separated_list(monkeypatch):
    monkeypatch.setenv(
        "CORS_ALLOWED_ORIGINS", "https://ragtrace.example.com/, http://localhost:5173 ,"
    )

    assert settings.allowed_origins() == ["https://ragtrace.example.com", "http://localhost:5173"]


@pytest.mark.parametrize("value", ["lots", "-1", "2.5"])
def test_invalid_numbers_are_rejected_with_a_clear_message(monkeypatch, value):
    monkeypatch.setenv("UPLOADS_PER_USER_PER_DAY", value)

    with pytest.raises(ValueError, match="UPLOADS_PER_USER_PER_DAY"):
        settings.uploads_per_user_per_day()
