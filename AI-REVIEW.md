# AI-REVIEW.md — mistakes the AI made that I caught

Each entry: what the AI wrote, why it was wrong, how it was fixed, and the test that now protects it.

---

## 1. "Unique, sparse" compound indexes (PLAN.md)

**What it wrote:** in PLAN.md, `{companyId, idempotencyKey}` unique **sparse**, and `{companyId, systemKey}` unique **sparse**.

**Why it was wrong:** `sparse` only skips a document when it has **none** of the indexed fields. Every voucher and account has `companyId`, so they are all indexed. Every voucher saved without an idempotency key would be stored as `(companyId, null)`, so the second one fails with E11000. Accounts without a `systemKey` (every account a user creates) would hit the same error.

**How it was caught:** I wrote the model tests first, then put `sparse` back on purpose to check that the tests catch it. They failed: "allows many vouchers without an idempotency key" and the drafts test.

**Fix:** use a **partial** unique index with `partialFilterExpression: { field: { $type: 'string' } }`. The voucher `number` index uses the same pattern so that drafts (`number: null`) are not indexed. `$exists` would not work there, because a stored `null` counts as existing. PLAN.md was corrected.

**Protected by:** `backend/tests/models.test.js`, which contains:
- "allows many vouchers without an idempotency key, but not the same key twice"
- "allows many drafts without a number in the same branch"
- "allows many accounts without a systemKey, but one systemKey only once per company"

---

## 2. `Model.create([...], { session })` inside a transaction

**What it wrote:** in a transaction test, `Probe.create([{...}, {...}], { session })` to insert two documents.

**Why it was wrong:** Mongoose refuses to `create()` several documents with a session unless `ordered: true` is set, because it would otherwise run parallel inserts on one session. The test failed with "Cannot call `create()` with a session and multiple documents unless `ordered: true` is set". The ledger code would have hit the same error when inserting a voucher's rows.

**Fix:** use `insertMany(docs, { session })`, which sends one command. This is now a rule in CLAUDE.md ("Transactions").

**Protected by:** `backend/tests/transaction.test.js`, "rolls back every write when the work function throws".
