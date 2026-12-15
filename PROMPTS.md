# PROMPTS.md — main prompts, in order

Tool: Claude Code (VS Code extension). Each prompt is followed by one line on why I asked it.

---

## 1. Plan before code

> Read ASSIGNMENT.md. Help me write PLAN.md: modules, MongoDB models, API list, and order of work. Don't write any code yet.

**Why:** to agree on the data models, APIs and money/numbering rules with the AI before any code exists, so later prompts build on one fixed design.

---

## 2. Rules file for the AI

> Read PLAN.md and ASSIGNMENT.md. Write CLAUDE.md, the rules file you must follow for this whole project. Keep it short and strict. Include:
> - Stack and versions
> - Folder structure (backend/, frontend/) and the layering: routes → middleware → controllers → services → models. Business logic only in services.
> - Money rules: integer minor units, decimal.js, round half-up per line, never add JS floats
> - Branch rules: companyId and branchId only from req (token), never from req.body
> - Numbering rules: server only, inside the transaction, counters pre-created, preview never increments
> - Ledger rules: ΣDr must equal ΣCr before any write; edit replaces rows; cancel adds reversal rows
> - Error format and Zod validation on every route
> - Testing rules: write the test first for numbering, posting, edit/cancel
> - A "NEVER do" list
> - Commands to run (install, dev, test, seed)

**Why:** to give the AI a short, strict rules file that keeps the money, branch and numbering rules fixed for the whole project, so I don't have to repeat them in every prompt.

**Review:** I checked the first version: it was too long (about 85 lines), and the never-do list did not name `branchId` / `number` / `req.body` directly. I cut it to about one page and made those rules explicit.

---

## 3. Review the rules file, then deploy hello-world first (block 0)

> Check what it writes before you accept it: Does the "never do" list include "never read branchId or number from req.body" and "never use + on money floats"? Is it short? Aim for one page. A long rules file gets ignored.
> Commit it, and add both prompts (PLAN and CLAUDE.md) to PROMPTS.md, each with one line on why you asked it.
> Then do block 0: the hello-world deploy. Get these working before the real code:
> - backend/: an Express app with a GET /api/health route that returns { ok: true }, deployed to Render.
> - frontend/: a Vite React app showing the result of /api/health, deployed to Vercel, with a vercel.json rewrite of /api/* → your Render URL.
> - Both connected to your Atlas connection string via environment variables (never committed).

**Why:** to prove the whole path (Vercel → Render → Atlas) works on day one, so deployment problems show up before the real code exists, not at the deadline.

**Review:** the AI's first choice was Mongoose 8 and Vite 5; `npm audit` showed critical/moderate advisories, so both were upgraded (Mongoose 9, Vite 8) before any code depended on them.

---

## 4. Backend core and test harness (block 1)

> yes do it

(Approving the AI's proposed next step: "block 1: the backend core, meaning the error format, Zod `validate()`, `AppError`, the transaction helper, and Vitest with a real in-memory replica set, plus ESLint and Prettier". CLAUDE.md already requires tests first.)

**Why:** every later feature depends on one error shape, one validation path and a transaction helper that really rolls back, so these are built and tested once before any business logic.

**Review:** tests were committed red first, then the code. Zod 3 had a high-severity advisory, so Zod 4 was used. One test failed because Mongoose refuses `create([...])` with a session; the fix (`insertMany`) became a rule in CLAUDE.md.

---

## 5. Models and seed (block 2)

> ok

(Approving the AI's proposed next step: "block 2: the models and the seed script, covering the company, DXB and AUH branches, FY 2026, chart of accounts, taxes, items, parties, roles with permissions, the 4 role users, and the numbering counters created in advance".)

**Why:** every feature after this reads these models, and the live demo needs one login per role, so the data shape and the seed come before any route.

**Review:** tests committed red first. All 42 passed on the first run, so I asked for a mutation check: switching an index back to `sparse` (as PLAN.md said) and removing the audit guard both made tests fail. That showed PLAN.md itself was wrong about `sparse` (AI-REVIEW.md #1).

---

## 6. Auth and permissions (block 3)

> ok

(Approving the AI's proposed next step: "block 3: authentication (login, refresh with rotation, logout, me and switch branch), plus the permission check on each route. Its tests check each role on 3 routes, including the accountant's different role in each branch.")

**Why:** every protected route depends on `req.user` (company + branch from the token) and on permission keys loaded from the DB, so this has to be correct and tested before the first voucher route.

**Review:** tests committed red first. Mutation check: removing the "reuse revokes the family" line and the branch-membership check each made a test fail. The AI proposed an opaque refresh token instead of the JWT in PLAN.md; I accepted it and PLAN.md was updated.

---

## 7. Money and posting engine (block 4)

> ok

(Approving the AI's proposed next step: "block 4: the money and posting engine. These are pure functions with tests first, covering the worked example to the fils, CN/DN posting, journal balance and round-off.")

**Why:** the maths and the debit/credit rules are the core of an accounting app, so they live in pure functions that are tested on their own, before any route or database code can hide a mistake.

**Review:** tests committed red first, including 300 randomized vouchers that must all balance. Mutation check: switching to banker's rounding and disabling the balance gate both made tests fail. Note: the brief's worked example alone does not catch banker's rounding (none of its values end in exactly .5), so a dedicated rounding test is needed.

---

## 8. Numbering and the save transaction (block 5)

> do it now

(Approving the AI's proposed next step: "block 5: voucher numbering and the save transaction. That's preview, next-number, create and post, with the required test that 20 saves at the same moment get 20 numbers with no gaps.")

**Why:** gap-free numbering under concurrent saves is the riskiest requirement in the brief, so it gets its own block with the required test written first.

**Review:** tests committed red first. Ran the concurrency tests 5 more times (all green). Mutation checks: taking the number outside the transaction made 3 tests fail (a failed save would leave a gap). A read-then-write counter outside a transaction failed the 20-parallel test: two saves got the same number and the unique index rejected one with 409. Inside a transaction, MongoDB turns that race into a retried write conflict.

---

## 9. Edit, cancel, delete (block 6)

> ok continue

(Approving the AI's proposed next step: "block 6: edit, cancel and delete-draft. That covers edits that replace the ledger rows (version + 1, same number), cancel with reversal rows and a required reason, blocking cancel while a receipt is linked, the lock date checked on both dates, and full before/after in the audit log.")

**Why:** edit and cancel change posted money, so they need the same all-or-nothing transaction as save, and they are required test 4.

**Review:** tests committed red first. Mutation checks: an edit that appends rows instead of replacing them, skipping the old-date lock check, and removing the invoice "link guard" each made a test fail. Without the guard, a parallel "cancel invoice" and "link receipt" BOTH succeeded every time, leaving a cancelled invoice with a posted receipt still linked to it.

---

## 10. Voucher list, view, history and branch isolation (block 7)

> do it

(Approving the AI's proposed next step: "block 7: the voucher list with filters, search and server-side pagination, the single-voucher view with its ledger rows, the History endpoint, and the branch-isolation tests (required test 5).")

**Why:** the console and the History tab are the main read screens, and branch isolation (test 5) and the role matrix on real routes (test 6) can only be proven once the read routes exist.

**Review:** tests committed red first. Mutation check: removing `branchId` from the list and history queries made both isolation tests fail.

---

## 11. Master data and admin APIs (block 8)

> do it

(Approving the AI's proposed next step: "block 8: the master-data APIs (company and lock date, branches, financial years, accounts, parties, items, taxes) and the admin APIs (users, branch roles, role permissions grid). New branches and financial years create their counters in advance.")

**Why:** the voucher form, the reports and the admin screens all need these lists, and the Admin must be able to change permissions from the UI rather than through code (no `role === 'Admin'`).

**Review:** tests committed red first. Mutation checks: removing the "cannot remove user.manage from your own role" guard, the "cannot deactivate yourself" guard, and the branch/role ownership check on new users each made a test fail.

---

## 12. Reports and export (block 9)

> yes

(Approving the AI's proposed next step: "block 9: the party statement (required test 8), Trial Balance, Day Book, P&L, Balance Sheet, the all-branches view, and CSV/XLSX export.")

**Why:** reports are what the business reads, and two required tests (2: the trial balance always balances; 8: opening + rows = closing) can only be proven against real ledger rows.

**Review:** tests committed red first. Mutation checks, each made a test fail: counting the from-day in the opening balance, page 2 ignoring the rows of page 1 in its running balance, reports ignoring the branch, the Balance Sheet without profit to date, removing the `report.allBranches` check, and removing the CSV formula guard. The Excel export uses a small writer on Node's built-in zlib instead of a new dependency; a generated file was opened with Windows' own zip reader and every XML part parsed.

---

## 13. Frontend shell (block 11)

> yes

(Approving the AI's proposed next step: "block 11: the frontend shell: login, session restore on reload, top bar with branch switcher, the menu built from permissions, `<Can>`, and coming back to the same page after the session expires.")

**Why:** every later screen sits inside this shell, and the two riskiest client rules (access token in memory only; never two refresh calls at once) belong in one tested HTTP client before any screen uses it.

**Review:** tests committed red first. I tightened one of the AI's own tests before committing: the "late 401" case only asserted "at most 2 refreshes", which proved nothing; it now asserts zero refreshes and a retry with the new token. `react-router` 8 needs React 19, so the AI pinned 7.x to keep the stack's React 18. Smoke-tested through the Vite proxy against a seeded in-memory database (not Atlas): deep links, wrong password, login cookie flags, refresh rotation on reload, and branch switch surviving a reload.

---

## 14. Voucher form (block 12)

> ok

(Approving the AI's proposed next step: "block 12: the voucher form: line grid with live totals using the same money rules as the server, amounts with thousand separators, next-number preview, errors under each field, no double save, keyboard shortcuts and a Discard changes? prompt.")

**Why:** the form is where users enter money, so its live numbers must match what the server will post, and a double click must never create two vouchers.

**Review:** tests committed red first. The live-totals test imports the backend's own posting engine and compares it with the form's maths on 3,000 random lines, so "same money utils" is proven, not assumed. No double save is two guards: buttons and Ctrl+S ignore a second press while saving, and the same body always goes with the same Idempotency-Key (checked against the real API: two parallel saves gave one voucher, 201 then a 200 replay). Bodies built by the form's own helpers were posted to a seeded in-memory API: worked example 1,492.22 / 74.61 / 1,566.83 equal to the server preview, RV, JV, draft without a number, and server errors landing on form field names.

---

## 15. Voucher list, view, edit, cancel, delete (block 13)

> yes

(Approving the AI's proposed next step: "block 13: the voucher list with search, filters in the URL and paging; the view page with ledger rows and a History tab (old → new); edit, cancel and delete actions, reusing the form for edit.")

**Why:** these screens show the edit/cancel/delete rules working (same number on edit, reversal rows on cancel, drafts only deleted), which the video has to demonstrate.

**Review:** tests committed red first (URL filters, which actions each status allows, history wording). The risky part was the edit round trip: a saved voucher loaded into the form and saved unchanged produced no false diffs (only the version), and changing one rate showed exactly the affected fields old → new. Stale `If-Match` gives 409 with a "reload" message; cancel adds 3 reversal rows next to the 3 originals. One change after the smoke test: saving an edit with nothing changed no longer creates a new version and audit row.

---

## 16. Master data and admin screens (block 14)

> yes

(Approving the AI's proposed next step: "block 14: master screens (accounts, parties, items, taxes, company settings with lock date, branches and financial years) and admin screens (users with a role per branch, and the roles permission tick grid).")

**Why:** the brief requires the Admin to edit permissions from a tick grid, and the masters must be editable without touching the database.

**Review:** tests committed red first (patch bodies, form conversions, tick grid, branch-role rows). Two bugs found and fixed test-first: (1) react-hook-form leaves disabled inputs out of the values, so a system account's locked fields looked "changed"; the first test for it passed falsely because Vitest's `toEqual` ignores `undefined` keys, so it now checks `Object.keys`. (2) A duplicate-code error also reported `companyId` as a field (it is part of the unique key, not user input); the error handler now leaves the scope fields out. Every body the screens build was sent to a seeded in-memory API: create/patch, server guards (system account, FY overlap, self-lockout), a new user logging in with one role per branch, and deactivation ending her session at once.

---

## 17. Report screens (block 15)

> i think after block 15 we can get the app

(Approving the AI's proposed next step: "block 15: the report screens (Statement, Trial Balance, Day Book, P&L, Balance Sheet) with the all-branches view and CSV/XLSX download buttons.")

**Why:** this is the last required screen; after it every L1/L2 feature is usable on the live site, and what remains is documentation and the video.

**Review:** tests committed red first (report filters in the URL, which parameters each report takes, download file names that can never be a path, Dr / Cr balance wording). The screens' own query builder was run against a seeded in-memory API with vouchers in two branches: statement opening 1,566.83 Dr → closing 2,133.66 Dr, all-branches statement closing 3,700.49 Dr, TB / P&L split per branch plus combined, Balance Sheet balanced, and exports holding every row even when page 2 was on screen.

---

## 18. End-to-end check on the live site

> before that go through live site

**Why:** the tests run against an in-memory database. Only the deployed app shows that Vercel's rewrite, Render, Atlas transactions, cookies and the proxy IP all work together.

**Review:** the check was scripted through the Vercel URL, as a browser would call it, and 52 of 52 checks passed. They covered:
- deep links, and the logins and menus for each role
- the refresh cookie's flags, and refresh rotation
- the worked example in the UI maths matching the server preview, with the next number shown only as a peek
- a double save giving one voucher
- RV / JV saves, an unbalanced JV rejected, and a draft posted and then deleted
- an edit with History, and a stale `If-Match` returning 409
- a cancel adding reversal rows
- list search, and role and branch isolation
- every report, with CSV and XLSX export
- an audit row holding a public IP

The vouchers it created are tagged `LIVE-CHECK`. `npm run seed:reset` removes them before the video.

---

## 19. README, Postman collection, AI review (block 17)

> is there any pending work available

> yes

(Approving the AI's proposal: "items 1–4 now: README.md, a Postman collection, at least 5 AI-REVIEW.md entries, and the final PROMPTS.md".)

**Why:** the brief asks the README to show the save flow and its failure path, work out CN/DN, explain the indexes, warn about cold starts and list what is missing. It also asks for a Postman collection or Swagger.

**Review:**
- **README facts.** Every claim was checked against the code before it was written down: the index list, the per-step rounding, the 200 on an idempotent replay, credit limits not being enforced, and the CSV formula guard.
- **CN/DN.** The worked figures were computed by hand: a half-up VAT of 6.275 → 6.28, and 9.999 → 10.00.
- **Postman.** The collection is generated and was then run in order against a freshly seeded API: 67 of 67 requests passed and every saved id was filled in. The role-permissions request sends back the Clerk role's current list, so running the collection doesn't change the demo data.
- **AI-REVIEW #6.** The AI's first draft said a mutation test had exposed a double refresh in the client. The transcript showed otherwise: the loose test was caught in review before the client existed. The entry was rewritten to say what actually happened.

---

## 20. Toast messages (block 18)

> should we use some modern design for front end and toast message for suceess and errors

> start the remaining tasks

(Approving the AI's plan: "toasts first: our own small component, no new dependency, for successes and for errors that belong to no single field; field errors stay inline", followed by a design polish pass as a separate block.)

**Why:** most actions finished silently. A saved voucher never said which number it got, even though that is the moment the video has to show. Errors were scattered across four kinds of inline alert.

**Review:**
- **Tests first.** The tests were committed red. They cover auto-close timing, a longer time for errors, the same message not stacking, a cap of 3, pausing while the mouse is over a toast, and error wording (a 500 never shows internal detail; a 403 says "in this branch"). A mutation check broke four rules one at a time, and each was caught.
- **Browser check.** Headless Chrome drove a seeded local API through the real screens: save from the form (with a link to the voucher), edit, post a draft, cancel, set the lock date, a locked-period error, and a branch switch.
- **One fix after the screenshots.** The toast covered the voucher form's sticky Save bar, so toasts moved to the top-right, under the header.
- **No double messages.** The old saved / flash / action-error alerts were removed, so nothing is announced twice.

---

## 21. Welcome toast after login

> when i logged in it does not show any toast message why

> after loggin show success message

**Why:** after logging in, the user should see at once which branch they are in and their role there, because the role can differ per branch.

**Review:**
- **Tests first.** A real login shows "Welcome, Accountant User. You are in DXB · Dubai as Accountant." Two more tests guard against regressions: a page reload, which restores the session from the cookie, stays quiet, and a failed login shows its error inline, not as a toast.
- **Browser check.** The toast is raised on the login page, which has no toast area, and it appeared once the dashboard loaded. After a reload there was no toast.

---

## 22. Design polish (block 19)

> yes

(Approving the AI's proposed next step: "the design polish pass on the shared parts: header and sidebar, tables, status badges, buttons, login page and the voucher totals panel".)

**Why:** the UI was clean but plain. The dashboard, the first screen after login, showed only three buttons and a list of permission keys, and the phone header was broken.

**Review:** the main screens were screenshotted before and after in headless Chrome, at desktop and phone widths.
- **App shell.** A dark sidebar with a logo, an icon per menu item, and the signed-in user and their role at the bottom. On phones it becomes a drawer, hidden from Tab while closed. The branch switcher is a pill in the top bar.
- **Dashboard.** Receivables, payables, cash & bank, and profit for the current financial year, plus the latest vouchers and New voucher shortcuts.
  - The figures come from the existing Trial Balance and P&L endpoints, so the backend is unchanged.
  - Accounts are found by `systemKey` / `isCashBank`, never by name. That logic is in `lib/dashboard.js`, written test-first.
  - Each part shows only with its permission: a Clerk sees no money tiles, and was checked in the browser.
- **Login page.** A brand panel, and demo logins that say what each role can do.
- **Shared styles.** Softer cards, buttons, inputs and page titles across every screen.
- **Fixed after the screenshots:**
  - a bright default scrollbar on the dark sidebar
  - a negative receivables figure shown under "Customers owe you" (it now says "paid in advance")
  - tiles filling a phone's whole first screen (now two per row)
- **Regression.** The form save, edit, post, cancel, lock-date and branch-switch browser checks all passed again on the new layout.
