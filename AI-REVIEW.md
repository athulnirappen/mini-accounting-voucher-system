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

---

## 3. `app.set('trust proxy', 1)`: audit rows got the proxy's IP, not the user's

**What it wrote:** in block 1, `app.set('trust proxy', 1)`, with the comment "Render and Vercel sit in front of the app; trust one proxy hop".

**Why it was wrong:** the comment names two services and then trusts one hop. The real chain has four. After the first live login, the audit row held `10.28.199.10`, a Render-internal address, so every audit row would have recorded the same useless IP. The brief requires the IP in the audit trail.

**How it was caught:** I compared the audit row of a live login with my own public IP. A temporary commit (reverted right after) recorded the raw headers:
`X-Forwarded-For: <browser>, <Vercel egress>, <Cloudflare>, <Render 10.x>`, with the socket on `::1`. That is 4 proxy hops.

**Fix:** `TRUST_PROXY_HOPS` env var (1 locally, 4 on Render via render.yaml), passed to `createApp()`. Caveat (also in the README): a client that calls the Render URL directly instead of going through Vercel could spoof its IP.

**Protected by:** `backend/tests/auth.test.js`, "records the browser IP, not a proxy IP, when trusting the production hop count".
