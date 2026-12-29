# TaskLedger Security Specification

## Access Model Note
Per the user's explicit requirement (*"make it accessible anywhere but without sign-in needed"*), `/taskLogs/{logId}` intentionally allows unauthenticated read/write access across devices. No PII fields (`email`, `phone`, `address`, passwords) are defined in the schema. All writes are protected by strict schema, ID, type, regex, enum, length, immutability, and server-timestamp validation.

## Data Invariants
1. Every document ID must match `^[a-zA-Z0-9_\-]+$` and be 1–128 characters.
2. Every document must contain **exactly** the 8 declared fields: `name`, `task`, `date`, `monthKey`, `status`, `notes`, `createdAt`, `updatedAt`. No shadow/extra fields are permitted.
3. `name` is a non-empty string (1–80 chars); `task` is a non-empty string (1–300 chars); `notes` is a string (0–1000 chars).
4. `date` matches `^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$`, `monthKey` matches `^\d{4}-(0[1-9]|1[0-2])$`, and `monthKey == date[0:7]`.
5. `status` must strictly belong to `['Pending', 'In Progress', 'Done']`.
6. `createdAt` must equal `request.time` on create and remain immutable on update.
7. `updatedAt` must equal `request.time` on create and update.
8. Updates must use one of two explicit action branches:
   - Status toggle: `affectedKeys().hasOnly(['status', 'updatedAt'])`
   - Full edit: `affectedKeys().hasOnly(['name', 'task', 'date', 'monthKey', 'status', 'notes', 'updatedAt'])`

## Dirty Dozen Adversarial Payloads
1. **Shadow field on create** (`isAdmin: true` injected) → Denied (`hasOnly`).
2. **Oversized `name`** (81 chars) → Denied (`size() <= 80`).
3. **Oversized `task`** (301 chars) → Denied (`size() <= 300`).
4. **Oversized `notes`** (1001 chars) → Denied (`size() <= 1000`).
5. **Empty `name` or `task`** (`""`) → Denied (`size() >= 1`).
6. **Invalid `date` format** (`"12/29/2026"` or `"2026-13-40"`) → Denied (regex).
7. **Mismatched `monthKey`** (`date: "2026-12-29"`, `monthKey: "2026-11"`) → Denied (`date[0:7] == monthKey`).
8. **Invalid `status` enum** (`"Archived"`) → Denied (`in ['Pending', 'In Progress', 'Done']`).
9. **Client-spoofed `createdAt`** (past timestamp on create) → Denied (`== request.time`).
10. **Mutated `createdAt` on update** → Denied (`incoming().createdAt == existing().createdAt`).
11. **Malformed document ID** (150 chars or spaces/special chars) → Denied (`isValidId`).
12. **Value poisoning on update** (valid key `status`, numeric value `123`) → Denied (`isValidTaskLog(incoming())`).
