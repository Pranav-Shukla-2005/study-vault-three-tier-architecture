# Study Vault — Additional Fixes

## 1. Dynamic dashboard statistics

The student dashboard no longer displays hard-coded values such as `120+`, `15+`, or `35+`.

The Home view now reads `/api/stats` and displays the actual current counts from the database for:

- Study materials/files
- Universities
- Courses

The labels also handle singular/plural values correctly (for example, `1 Course` vs `2 Courses`).

## 2. Prevent stale previous-user dashboard history

Authentication navigation now uses `location.replace()` instead of normal history-adding redirects where appropriate.

- Successful login replaces the login page with the correct dashboard.
- Logout replaces the authenticated dashboard with the public index page.
- Dashboard/admin pages re-check their session and redirect when the session is invalid.
- Pages restored from browser back/forward cache are reloaded so stale previous-user dashboard DOM is not displayed.

This prevents a logged-out user's dashboard from remaining accessible through browser Back as a stale cached page.
