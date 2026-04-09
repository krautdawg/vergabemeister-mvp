# vergabemeister-mvp

Clean VergabeMeister MVP repository, split out from the earlier mixed codebase that also contained an internal System 1 build-tracking dashboard.

This repo is product-only.

Included here:
- password-gated MVP preview
- case list
- case detail workspace
- case creation
- assignment
- notes
- checklist
- deadline urgency warnings
- bid / no-bid gate
- workflow transitions
- audit timeline and provenance visibility

Excluded on purpose:
- internal build-tracker dashboard
- Paperclip board monitoring UI
- repo-status widgets
- delivery-tracking overview pages

Tech stack:
- TypeScript
- Next.js 16 / React 19
- Tailwind CSS
- PostgreSQL + Prisma

## Run locally

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`.

## Required environment

- `DATABASE_URL`

## Verify

```bash
pnpm build
pnpm lint
```

## Deployment target

- `prod.vergabemeister.de`
- server: `88.99.83.132`

## Origin note

The pre-split mixed repo was archived before this repo was created. See local backup material under:
- `/home/krautdawg/backups/vergabemeister-split-2026-04-09/`
