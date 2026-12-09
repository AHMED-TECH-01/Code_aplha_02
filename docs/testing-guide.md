# Testing Guide

Automated integration tests verify authentication, workspace isolation, RBAC role enforcement, invitations, Kanban fractional ordering, comments/`@mentions`, signed attachment downloads, and due-date reminder idempotency.

## Running Automated Tests

```bash
npx vitest run
```

Tests automatically provision an isolated temporary SQLite database via `process.env.DATABASE_PATH` and clean it up after completion.

## Multi-User Manual Verification

1. Open two separate browser profiles (or standard + incognito window).
2. Sign in to Browser 1 as `alex.mercer@meridian.dev` (`MeridianPass123!`, Owner).
3. Sign in to Browser 2 as `priya.nair@meridian.dev` (`MeridianPass123!`, Admin).
4. Open the same project (`MRD`) in both browsers.
5. Drag a task between columns in Browser 1 -> confirm Browser 2 updates automatically via SSE and persists on reload.
6. Post a comment mentioning `@Priya Nair` in Browser 1 -> confirm Browser 2 receives a live unread notification and deep link.
