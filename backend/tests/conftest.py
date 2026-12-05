from uuid import UUID

import pytest

from app.core.auth import CurrentUser, get_current_user
from app.main import app

# The signed-in user for API tests that aren't about authentication itself.
TEST_USER = CurrentUser(id=UUID("11111111-1111-4111-8111-111111111111"), is_anonymous=False)


def pytest_configure(config):
    config.addinivalue_line(
        "markers",
        "real_auth: use the real token check instead of signing in as TEST_USER",
    )


@pytest.fixture(autouse=True)
def signed_in_as_test_user(request):
    """
    Sign every API request in as TEST_USER, unless the test is marked
    real_auth (tests that check missing, invalid, or forged tokens).
    """
    if request.node.get_closest_marker("real_auth"):
        yield
        return

    app.dependency_overrides[get_current_user] = lambda: TEST_USER
    yield
    app.dependency_overrides.pop(get_current_user, None)
