"""
Run the regular cleanup once (the server also runs it every
CLEANUP_INTERVAL_MINUTES).

    python -m scripts.cleanup
"""

from app.services.cleanup import run_cleanup

if __name__ == "__main__":
    result = run_cleanup()
    print(
        f"Deleted {result['guest_documents']} expired guest document(s), "
        f"{result['usage_events']} old usage record(s), "
        f"and {result['anonymous_users']} unused guest/demo sign-in(s)."
    )
