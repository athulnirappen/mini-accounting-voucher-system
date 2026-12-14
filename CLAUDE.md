# CLAUDE.md — project rules (follow them strictly)

The design is in [PLAN.md](PLAN.md) and the brief is in ASSIGNMENT.md. If a request breaks a rule here, **stop and ask**. If this file and PLAN.md disagree, PLAN.md wins; point out the mismatch.

## Stack
- **Backend:** Node 20 LTS (≥18), Express 4, Mongoose 8, Zod 3, decimal.js 10, jsonwebtoken 9, bcrypt 5
- **Frontend:** React 18, Vite 5, TanStack Query 5, React Hook Form 7 + Zod, Tailwind 3, axios
- **DB:** MongoDB 7 **replica set** (Atlas M0 in prod), because transactions are required
- **Tests:** Vitest + Supertest + mongodb-memory-server (`MongoMemoryReplSet`)
- **Code:** JavaScript ESM, ESLint + Prettier
- **Deploy:** Render (API), Vercel (UI; rewrites `/api/*` to Render), Atlas

## Structure and layering
```
backend/src/  config/ middleware/ utils/ seed/
              modules/<name>/{routes,controller,service,schema,model}.js
              services/{posting,numbering,ledger}/
backend/tests/
frontend/src/ app/ layout/ features/ components/ lib/
```
- Requests flow **routes → middleware → controllers → services → models**.
- Middleware order: `authenticate → requirePermission('x.y') → validate(schema) → controller`.
- **Business logic lives only in services.** Controllers read `req`, call one service, and send the result.
- `services/posting` is pure functions only: no DB access, no `req`.

## Money
- Store every amount as an **integer in minor units** (fils). Do all maths with `utils/money.js` (decimal.js).
- Round **each line half-up to 2 dp**, then add up the rounded lines. Any difference goes to Round Off.
- The server recomputes every amount. Accept only qty, rate and % from the client.
- The worked example must give net 1,492.22, VAT 74.61, total 1,566.83 exactly.

## Branch and company
- `companyId` and `branchId` come **only from the verified token** (`req.user`). Never take them from `req.body`, `req.query` or `req.params`.
- Masters are filtered by `companyId`. Vouchers, ledger rows and counters are filtered by `companyId` **and** `branchId` on every query.
- Another branch's voucher returns **404**.
- Permissions are per branch, are loaded from the DB, and are checked by key, never by role name.

## Numbering
- **Only the server** assigns numbers, e.g. `DXB-SI-2026-00001`. There is one counter per company + branch + type + FY.
- Counters are **created in advance** (by the seed and on branch or FY creation). Saving runs `$inc` with **no upsert**, inside the **same transaction** as the voucher insert.
- A number is assigned only when a voucher becomes Posted; drafts have `number: null`.
- **Preview and next-number never increment the counter.**
- Never reuse a number or roll one back by hand; only a transaction abort undoes the `$inc`.

## Ledger
- Check **Σ Dr === Σ Cr** (integers) **before any write**. If they differ, return 422 and write nothing.
- Party rows post to the Customers / Suppliers control account **plus `partyId`**. Look accounts up by `systemKey`.
- **Edit:** in one transaction, delete the old rows and insert new ones. `version + 1`, the number is unchanged, and the type and FY cannot change.
- **Cancel:** needs a reason. Add **reversal rows** and keep the originals. Return 409 while a posted receipt is linked.
- No post, edit or cancel on or before the lock date. This check applies to both the old and the new date.
- Voucher, ledger, counter and audit writes happen **in one transaction** on every path.

## Errors and validation
- Every route validates body, query and params with **Zod** through `validate()`.
- There is one error shape, `{ error: { code, message, fields } }`, raised by throwing `AppError`.
- Status codes:
  - 400: bad input
  - 401: not logged in
  - 403: missing permission
  - 404: not found, or another branch's record
  - 409: conflict or wrong state
  - 422: a business rule fails

## Testing
- **Write the failing test first** for numbering, posting, and edit/cancel. Then write the code.
- Tests run against `MongoMemoryReplSet` with real transactions. Never mock Mongoose.
- Never weaken, skip or delete a test to make it pass. Report it instead.

## NEVER do
- Never use JS floats for money: no `+` on raw amounts, no `parseFloat` or `toFixed` maths, no decimal or string storage.
- Never read company, branch, number, status, version, FY or totals from the request.
- Never upsert a counter in the save path, or touch a counter from preview.
- Never write outside a transaction for voucher, ledger, counter or audit data.
- Never update or delete `AuditLog` rows; it is insert-only and has GET routes only.
- Never put business logic in routes, controllers or React components.
- Never hard-code `if (role === 'Admin')`.
- Never keep the access token in localStorage.
- Never commit `.env`, secrets or real passwords.
- Never add a dependency without saying why, and what the alternative is.

## Commands
| Task | Backend (`cd backend`) | Frontend (`cd frontend`) |
|---|---|---|
| Install | `npm install` | `npm install` |
| Dev | `npm run dev` | `npm run dev` |
| Test | `npm test` | `npm test` |
| Seed | `npm run seed` | — |
| Lint | `npm run lint` | `npm run lint` |
