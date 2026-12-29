# TaskLedger Security Specification

## Access Model Note
Per the user's explicit requirement (*"make it accessible anywhere but without sign-in needed"*), `/taskLogs/{logId}` and its `/history/{entryId}` subcollection allow unauthenticated read/write access across devices. No PII fields (`email`, `phone`, `address`, passwords) are defined in the schema.

## Data Invariants
1. Every document ID (`logId`, `entryId`) matches `^[a-zA-Z0-9_\-]+$` (1–128 chars).
2. `taskLogs/{logId}` enforces `hasAll` and `hasOnly` for declared fields (`name`, `task`, `date`, `monthKey`, `status`, `notes`, optional legacy-safe `historyCount`, `createdAt`, `updatedAt`).
3. New `taskLogs` documents must initialize `historyCount == 0` with `createdAt == request.time` and `updatedAt == request.time`.
4. Any status transition update on `taskLogs/{logId}` must increment `historyCount` by exactly `1` (treating legacy documents lacking `historyCount` as `0`) and update `updatedAt == request.time`.
5. `taskLogs/{logId}/history/{entryId}` snapshots are strictly immutable (`allow update: if false`), must match parent `logId` (`taskLogId == logId`), require non-empty `changeRemark` (1–500 chars), valid `entryKind` (`Original` | `Prior Update`), valid ISO `date`/`monthKey` coherence, `recordedAt == request.time`, and `existsAfter` on the parent document.
6. List queries are strictly bounded (`limit <= 500` on `taskLogs`, `limit <= 200` on `history`).

## Dirty Dozen Adversarial Payloads
1. **Shadow field on task create** (`isAdmin: true`) → Denied (`hasOnly`).
2. **Non-zero initial `historyCount`** (`historyCount: 5` on create) → Denied (`== 0`).
3. **Oversized `changeRemark`** (501 chars) → Denied (`size() <= 500`).
4. **Blank `changeRemark`** (`""`) → Denied (`size() >= 1`).
5. **Mismatched `taskLogId`** in history subcollection → Denied (`data.taskLogId == logId`).
6. **Attempt to mutate history snapshot** (`updateDoc`) → Denied (`allow update: if false`).
7. **Invalid `entryKind`** (`"Deleted"`) → Denied (`in ['Original', 'Prior Update']`).
8. **Silent status change bypassing `historyCount`** → Denied (`historyCount == prev + 1`).
9. **Mismatched `date` / `monthKey`** → Denied (`date[0:7] == monthKey`).
10. **Spoofed `recordedAt` timestamp** → Denied (`== request.time`).
11. **Unbounded list query** (no `limit` or `limit > 500`) → Denied.
12. **Orphan history entry** (non-existent parent `logId`) → Denied (`existsAfter`).
