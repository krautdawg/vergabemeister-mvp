# VergabeMeister MVP Repo Split Notes

Date: 2026-04-09

## Intent

Create a clean product-only repository for VergabeMeister up to the end of Milestone 3.

The internal System 1 build-tracking dashboard is intentionally excluded. Planning and tracking now live in markdown files and SiYuan, not in the product repo.

## Kept

- password gate and session auth
- `/cases`
- `/cases/[id]`
- case creation form
- case notes
- case assignment
- checklist items
- workflow transitions
- deadline urgency
- bid decision gate
- intake API routes
- Prisma schema and migrations
- case workflow domain logic

## Removed

- `/activity`
- `/tasks`
- `/agents`
- `/timeline`
- `/artifacts`
- `/api/dashboard/*`
- `lib/paperclip.ts`
- `lib/dashboard-model.ts`
- `lib/git-status.ts`
- `lib/artifacts.ts`
- `components/StatusBadge.tsx`
- founder-dashboard PRD file
- chat intake route and chat intake component

## Product stance after split

- `/` redirects to `/cases`
- login copy and shell branding refer to the Milestone 3 MVP preview
- no Paperclip board or delivery-tracking UI remains in the app
