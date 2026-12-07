# Security backend foundation — not connected to the LMS UI

This is a standalone, fresh-database API prototype, **not a secured deployment of index.html**. The existing offline app stores accounts, course material and payments in browser storage. It does not call this API. Do not use it to protect real student data until all private data and routes are moved server-side, an authenticated frontend is integrated, and the system has undergone security testing.

Implemented: Argon2 password hashing; random server-side sessions (hashed token storage), Secure/HttpOnly/SameSite cookie; idle and absolute expiry; CSRF header on authenticated writes; logout revocation; role checks on each API; course/teacher/student access checks; basic login throttling; admin-only provisioning and access-log API; local SQLite with foreign keys.

## Development only

Create a virtual environment and install requirements. Set `APEX_DB` to a private path outside the web root. Initialize and bootstrap a single admin:

```
export APEX_DB=/secure/path/apex.sqlite3
flask --app app init-db
read -s APEX_ADMIN_PASSWORD; export APEX_ADMIN_PASSWORD
export APEX_ADMIN_USER=admin
flask --app app create-admin
unset APEX_ADMIN_PASSWORD
```

Production requires HTTPS with a trusted reverse proxy, a hardened WSGI server, protected persistent database and backups, access-log retention, account recovery and password reset, user/session revocation, security monitoring, encrypted storage and a security review. No proxy headers are trusted by default; login throttling uses the directly connected IP. Configure trusted proxy handling carefully before production. This API does not serve the old HTML or implement LMS payment, lesson, quiz, or report routes. The admin audit endpoint is not yet an admin dashboard. The CSRF token returned at login must be kept by the frontend and sent in `X-CSRF-Token` for every authenticated write; after a page reload the frontend must log in again until a secure token-refresh flow is added.

`flask run` is development-only. Never expose it to the internet or disable secure cookies in production. The app's private content must never be included in a public static HTML file.
