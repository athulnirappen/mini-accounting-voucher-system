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


---

## 4. A test that passed for the wrong reason: `toEqual` ignores `undefined` keys

**What it wrote:** in block 14, `patchBody(original, values)` builds a PATCH body from the fields that changed. React Hook Form leaves **disabled** inputs out of the form values, for example the group of a system account like Sales. So `values.group` was `undefined`, and `patchBody` counted that as a change: an untouched form looked edited. The AI wrote a test for this case, `expect(patchBody(...)).toEqual({})`.

**Why it was wrong:** that test could never fail. Vitest's `toEqual` treats `{ group: undefined }` as equal to `{}`, so it passed even though the bug was still there.

**How it was caught:** the test was meant to fail first and it passed straight away, before any fix. A red-first test that starts green is a warning sign, and that is how the `toEqual` rule came to light.

**Fix:**
- The test now checks `Object.keys(patchBody(...))`, which does list a key whose value is `undefined`.
- With that check the test went red. `patchBody` was then fixed to skip `undefined` values, and it went green.

**Protected by:** `frontend/src/lib/masterForms.test.js`, "a disabled input (left out of the form values) is not a change".

---

## 5. The duplicate-key error reported `companyId` as a field the user got wrong

**What it wrote:** the error handler turns MongoDB's E11000 into `409 { error: { code: 'DUPLICATE', fields } }`, with one entry in `fields` for **every** key in the index.

**Why it was wrong:** unique indexes are scoped, for example `{companyId, code}`. So a duplicate item code returned `fields: { companyId: …, code: … }`.
- The form has no `companyId` input, so that message had nowhere to show.
- It also exposed an internal scope field, and invited the client to "fix" a value that the rules say may only come from the token.

**How it was caught:** in the block 14 smoke test, every body the master screens build was sent to a seeded API, including a duplicate code. I read the raw 409 response.

**Fix:** a test was added first, asserting that `fields` has no `companyId`; it failed. The handler now leaves out `companyId` and `branchId`, which scope the unique keys and are not user input.

**Protected by:** `backend/tests/masters.test.js`, "lists the 13 seeded accounts and creates new ones; duplicate code is 409" (`expect(dup.body.error.fields).not.toHaveProperty('companyId')`).

---

## 6. A refresh test whose assertion could not fail

**What it wrote:** in block 11, the tests were written before the API client. One test covers a request that left **before** a refresh finished and then comes back with a late 401. Its assertion was `expect(refreshCalls()).toBeLessThanOrEqual(2)`.

**Why it was wrong:** `<= 2` passes whether the client refreshes once or twice, and twice is exactly the bug this test exists to catch.
- Refresh tokens rotate, so a second refresh sends an old cookie.
- The server treats an old cookie as theft and revokes the whole login.
- So a client with that bug would pass the test and then log users out at random in production.

**How it was caught:** the failing tests were reviewed before they were committed, asking of each assertion "what wrong code would still pass this?". For this one, the answer was the very bug it was meant to stop.

**Fix:**
- The test now asserts **0** extra refreshes, and that the retry carries the new token (`Bearer new`).
- The client was then written to meet it: each request remembers the token it was sent with. On a 401, if the token has changed since, the client just retries with the new token.

**Protected by:** `frontend/src/lib/api.test.js`, "a 401 for a request that left before another refresh finished retries without refreshing again".
