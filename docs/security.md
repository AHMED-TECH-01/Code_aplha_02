# Security Architecture

- **Password Hashing**: `crypto.scryptSync` with per-user 16-byte random salt and `crypto.timingSafeEqual` verification.
- **Session Management**: 32-byte cryptographically random tokens stored as SHA-256 hashes in `sessions` and issued via `HttpOnly`, `SameSite=Lax` cookies (`meridian_session`).
- **Invitation & Password Reset Tokens**: High-entropy tokens stored exclusively as SHA-256 hashes (`token_hash`); single-use validation and expiration enforcement.
- **Tenant & Project Isolation**: Server-derived `user.id` and membership checks on every query and mutation; private projects check `project_members` for non-admin workspace users.
- **Attachment Safety**: MIME allowlist (`png`, `jpeg`, `webp`, `gif`, `pdf`, `txt`, `csv`, `md`, `json`, `zip`, `docx`, `xlsx`), 10 MB size limit, filename sanitization, path traversal guard (`resolveSafeStoragePath`), and 15-minute HMAC-SHA256 signed download URLs scoped to `(attachmentId, userId)`.
- **Abuse & Rate Limiting**: Sliding-window in-memory rate limiting on auth login, registration, and password reset endpoints.
