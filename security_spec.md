# Vela Firestore Security Specification

## 1. Data Invariants

1. **Strict Ownership Isolation**: Every document under `/users/{userId}` and its subcollections (`budgetCategories`, `transactions`, `holdings`, `snapshots`, `savingsTargets`) is readable and writable exclusively by the authenticated user whose `request.auth.uid == userId` and `data.ownerId == request.auth.uid`.
2. **Master Gate**: Every subcollection write verifies that the parent `/users/{userId}` document exists and its `uid == request.auth.uid`.
3. **Verified Identity for Writes**: All create, update, and delete operations require `request.auth.token.email_verified == true`.
4. **Immutable Ownership & Creation Timestamps**: `uid`, `ownerId`, `monthKey` (for monthly keyed docs), and `createdAt` can never be mutated on update; `createdAt` and `updatedAt` must strictly equal `request.time`.
5. **No Shadow Fields or Type Poisoning**: Every create enforces `hasAll` + `hasOnly`, every update enforces `isValid[Entity](incoming())` plus action-scoped `affectedKeys().hasOnly(...)`, every string enforces explicit `.size()` and regex bounds, and percentage savings targets are strictly clamped to `0..100`.
6. **Zero PII Exposure**: No email, phone, or physical address is stored in Firestore, and no blanket `isSignedIn()` reads or list rules exist.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Cross-User Read (`GET /users/victimUid/holdings/h1` as `attackerUid`)** -> `PERMISSION_DENIED`
2. **Identity Spoofing on Create (`POST /users/attackerUid/transactions/t1` with `ownerId: "victimUid"`)** -> `PERMISSION_DENIED`
3. **Shadow Field Injection on Create (`POST /users/u1/budgetCategories/c1` with extra `isAdmin: true`)** -> `PERMISSION_DENIED`
4. **Shadow Field Injection on Update (`PATCH /users/u1/holdings/h1` adding `verified: true`)** -> `PERMISSION_DENIED`
5. **Unverified Email Write (`POST /users/u1/transactions/t1` with `email_verified: false`)** -> `PERMISSION_DENIED`
6. **Client Timestamp Forgery (`POST /users/u1/transactions/t1` with backdated `createdAt`)** -> `PERMISSION_DENIED`
7. **Immutable Field Mutation (`PATCH /users/u1/holdings/h1` altering `ownerId` or `createdAt`)** -> `PERMISSION_DENIED`
8. **ID Poisoning (`POST /users/u1/transactions/invalid..id!@#` or >128 char ID)** -> `PERMISSION_DENIED`
9. **Oversized String DoW (`POST /users/u1/transactions/t1` with 50KB `note`)** -> `PERMISSION_DENIED`
10. **Negative / Zero Transaction Amount (`POST /users/u1/transactions/t1` with `amount: -500`)** -> `PERMISSION_DENIED`
11. **Invalid Enum or Out-of-Range Percentage (`POST /users/u1/savingsTargets/2026-11` with `mode: "percent", value: 150`)** -> `PERMISSION_DENIED`
12. **Orphaned Subcollection Write (`POST /users/u1/savingsTargets/2026-11` when `/users/u1` does not exist)** -> `PERMISSION_DENIED`
