# Krea Academic Hub

A pitch demo: one Canvas-style site that replaces Canvas, OneERP attendance and Krea Exam for SIAS. All data is made up.

- What and why: [intent/intent.md](intent/intent.md)
- Requirements: [prd.md](prd.md)
- Build checklist: [tasks.md](tasks.md)

## Run it on a laptop

Needs Node 24+.

```
npm install
npm run demo
```

Then open http://localhost:3000. No internet needed after `npm install`.

## For developers

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Browser tests (Playwright, uses installed Chrome) |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm run db` | Sync the database with `prisma/schema.prisma` |

The database is a SQLite file at `prisma/dev.db` (not in git). The screen recording in this folder is never committed.
