# Project rules: Smart Recruitment and ATS

Read @PROJECT_SPEC.md for the full requirements, and re-read the relevant sections before you plan or change anything. If the spec and these rules disagree, or an important decision is missing, ask me.

## How to work

- Build one week at a time. Show a plan, wait for my approval, then write code.
- Build in vertical slices: database, API, UI and tests for one feature before starting the next.
- Before calling a task done: run lint, type check and tests, and open the changed screens in a browser. Report real results. Never say something works if you did not run it.
- No dead buttons, TODO stubs, "coming soon" pages, hardcoded dashboard numbers or invented test output.
- Label every mock as simulated, both in the UI and in the docs.
- Ask before: changing the stack, adding a paid service or a large new dependency, deleting data or files you did not create, pushing to a remote, or force-pushing.
- I have to present and defend this project. Record non-obvious decisions in docs/decisions.md in plain English: what was chosen, why, and the trade-off.

## Stack

- Frontend: React, TypeScript, Vite, React Router, TanStack Query, TanStack Table, React Hook Form, Zod, Tailwind CSS with our own tokens, Radix UI primitives, dnd-kit, date-fns (with its time zone package), Recharts, Lucide icons.
- Backend: Node.js (current LTS), Express, TypeScript, Prisma, PostgreSQL, Zod, express-session with connect-pg-simple, argon2, helmet, express-rate-limit, csrf-sync for CSRF protection (not csurf, which is archived), multer plus file signature checks, Nodemailer, PDFKit, pino.
- Testing and tooling: Vitest, Supertest, Playwright, ESLint, Prettier, Docker Compose (PostgreSQL and Mailpit), GitHub Actions.
- Use current stable versions, commit the lockfile, and check official docs when unsure about an API.

## Code

- TypeScript strict mode. No `any` without a comment explaining why.
- Backend layers: route, controller, service, data access. Business rules and permission checks live in services. Controllers stay thin.
- Zod schemas and status types live in shared/ and are used by both frontend and backend.
- Name things after the domain (`issueOffer`, `ApplicationStatus`), not `handleData` or `helper2`.
- Comments explain why, never repeat the code. No banner comments, emoji, commented-out code or leftover console.log.
- Reuse components before creating new ones. Split files that do more than one job.
- Every schema change is a migration. Never edit a migration that is already committed.

## Security (never relax these)

- Authorize every request on the server, including ownership and company scope. Hiding a button is not security.
- Another company's or another candidate's record returns 404.
- The server decides role, company, owner and status. Reject unknown fields.
- Validate all input on the server with Zod. Client validation is only for usability.
- Passwords use argon2id. Session cookies are httpOnly, SameSite=Lax, Secure in production, rotated at sign-in, and expire.
- Uploads go to a private folder outside the web root, with random names, a size limit and a content check. Download only through an authorized endpoint.
- Secrets live in environment variables. Keep .env.example current. Never commit .env, uploads or real personal data. Never log passwords, tokens or resume contents.

## UI design

This is a work tool people use all day. Make it calm, compact where data is dense, and obvious to use. It should look like a careful product designer made it for recruiters, not like a generated template.

### Do not do this

- No purple or indigo gradients, gradient text, glows, blurred blobs or glass effects.
- No emoji in the interface. No decorative icon beside every heading.
- No giant centred hero followed by three identical feature cards.
- Do not wrap everything in cards, and never nest cards. Use spacing, headings and dividers.
- No row of identical stat cards with random icons or invented "+12%" trends.
- No marketing words such as seamless, elevate, unlock, supercharge, empower or AI-powered.
- No lorem ipsum, "John Doe" or "Acme".

### Tokens (define as CSS variables and use only these)

Colour (light theme only):
- canvas #F6F7F8, surface #FFFFFF, sunken #EEF0F2
- border #DDE1E6, input-border #868E99
- text #17202A, text-muted #55616D
- accent #0F6E6A, accent-hover #0B5754, accent-soft #E3F1F0
- success #256B43 on success-soft #E6F2EA
- warning #7A5000 on warning-soft #FBF0D9
- danger #B42318 on danger-soft #FCEBEA
- info #1D5FA8 on info-soft #E7EFF9

Stage badges: Applied neutral, Screening info, Interview warning, Selected and Offered accent, Hired success, Rejected danger, Withdrawn neutral outline. Neutral means text-muted on sunken.

Type: IBM Plex Sans, self-hosted through Fontsource. Weights 400, 500, 600. Sizes 12, 13, 14 (body), 16, 20, 28. Tabular numbers in tables and metrics. IBM Plex Mono only for IDs.

Spacing: 4, 8, 12, 16, 24, 32, 48. Radius: 4 for badges, 6 for controls, 8 for panels and dialogs. Shadows only on menus, dialogs and dragged items. Motion 120 to 180ms; respect reduced motion.

### Components

Build each one once in `frontend/src/components/ui`, show all its states on `/styleguide`, and reuse it: button (primary, secondary, quiet, danger), text input, textarea, select, checkbox, date and time field, file upload, badge, table, pagination, tabs, dialog, side panel, toast, skeleton, empty state, error state.

- Controls are 36px high, 44px on touch screens. Table rows are 44px.
- Detail pages in the staff app are at most 1200px wide. The pipeline and tables use the full width.
- One primary button per view. The danger style is only for destructive actions.
- Icons are 16 or 20px and used only where they help someone scan. An icon-only button has an accessible name and a tooltip.
- Toasts confirm finished actions. Errors stay next to what failed.

### Layout and behaviour

- Staff app: 232px left sidebar (drawer below 1024px), page title with one primary action, filters in a toolbar above the content.
- Public and candidate pages are mobile first and work at 360px. Staff pages are desktop first and stay usable at 768px.
- Forms: max width 640px, label above field, error under field, keep input after an error, button shows "Saving..." while busy.
- Tables: sticky header, sortable columns, right-aligned numbers, filters stored in the URL, pagination such as "1-20 of 143".
- Every data view has loading (skeleton shaped like the content), empty (one sentence and one next action), error (what happened and a retry) and success states.
- Confirm destructive or irreversible actions and name the record in the dialog.
- Status is always shown as text; colour is never the only signal.

### Words

Sentence case. Buttons start with a verb ("Publish job", "Send offer"). Messages are specific ("Interview moved to 8 Dec 2026, 11:00 IST"). No exclamation marks and no "Oops".

### Accessibility

Target WCAG 2.2 AA: everything works by keyboard, 2px accent focus ring, labelled controls, focus managed in dialogs, a non-drag alternative for every drag action, 44px touch targets on mobile.

## Git

- Commit after each working change using Conventional Commits, for example `feat(jobs): add publish and close actions`.
- One branch per week or feature. Before merging, summarise the changes for me to review. Merge to main only when lint, type check and tests pass.
- Use real timestamps. Never backdate, fabricate or rewrite history.

## Docs

Write like a developer explaining to a teammate: short, specific and honest about gaps. Keep README and docs/ matching the code.
