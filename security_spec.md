# KLORIX TECH — AutoReels Flow Security Specification

## 1. Data Invariants
1. **Strict Owner Isolation & PII Protection**: `/users/{userId}` contains user email (PII). Only an authenticated user with `request.auth.token.email_verified == true` and `request.auth.uid == userId` may read or write their own profile. Blanket `list` on `/users` is denied.
2. **Master Gate Relational Sync**: Every document under `/users/{userId}/workflows/{workflowId}` and `/users/{userId}/runs/{runId}` requires the parent `/users/{userId}` document to exist (`exists(...)`), and `ownerId == request.auth.uid == userId`.
3. **Path Variable Hardening**: Every single-document operation (`get`, `create`, `update`, `delete`) validates `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
4. **No Shadow Fields / Anti-Update-Gap**: Every `create` enforces exact `keys().hasAll(...) && keys().hasOnly(...)`; every `update` runs `isValid[Entity](incoming())` first and explicitly allowlists mutable keys via `affectedKeys().hasOnly(...)`.
5. **Terminal State Locking**: Once an `ExecutionRun` document transitions out of `status == 'running'` to `'completed'`, `'partial'`, or `'failed'`, no further updates are permitted.
6. **Temporal Integrity & Immortal Fields**: `createdAt` must equal `request.time` on create and remain immutable on update. `updatedAt` must equal `request.time` on create and update. `uid` / `ownerId` / `workflowId` are immutable.
7. **Zero Secrets in Firestore**: Sensitive tokens (Gemini API keys, YouTube OAuth access tokens, Facebook Page Access Tokens) are strictly kept in client memory / `localStorage` and excluded from Firestore schemas.

## 2. The "Dirty Dozen" Adversarial Payloads (All MUST Return PERMISSION_DENIED)
1. **Cross-User PII Read**: User B attempts `get(/users/userA)` -> DENIED (`request.auth.uid != userId`).
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create `/users/userA` -> DENIED.
3. **Shadow Field Injection on Profile**: User A creates `/users/userA` with extra field `{"isAdmin": true}` -> DENIED (`hasOnly` check).
4. **Owner Spoofing on Workflow**: User A creates `/users/userA/workflows/wf1` with `{"ownerId": "userB"}` -> DENIED.
5. **Orphaned Subcollection Write**: User A creates `/users/userA/workflows/wf1` before `/users/userA` exists -> DENIED (Master Gate).
6. **ID Poisoning**: User A writes to `/users/userA/workflows/bad$id..1500chars` -> DENIED (`isValidId`).
7. **Denial-of-Wallet Oversized String**: User A creates `ExecutionRun` with `description` of 5000 chars (> 3000 maxLength) -> DENIED.
8. **Invalid Schedule Time Format**: User A updates `scheduleTime: "99:99"` -> DENIED (regex `^([01][0-9]|2[0-3]):[0-5][0-9]$`).
9. **Client Timestamp Forgery**: User A creates workflow with client-supplied `createdAt` instead of `serverTimestamp()` -> DENIED (`createdAt == request.time`).
10. **Immortal Field Mutation**: User A updates workflow `ownerId` or `createdAt` -> DENIED (`affectedKeys().hasOnly(...)` + immutability check).
11. **Terminal State Violation**: User A updates an `ExecutionRun` whose existing `status` is `'completed'` -> DENIED (`existing().status == 'running'`).
12. **Unscoped List Query**: User B queries `list(/users/userA/runs)` -> DENIED (`isOwner(userId) && resource.data.ownerId == request.auth.uid`).
