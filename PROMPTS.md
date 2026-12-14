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
