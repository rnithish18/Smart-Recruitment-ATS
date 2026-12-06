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

Modern SaaS dashboard: soft pastel page background with a faint blue-violet wash, dark navy gradient sidebar with a bright gradient active item, rounded white cards with soft shadows, pastel-tinted stat tiles (blue, green, violet, amber) with a rounded icon chip, pill status badges, a gradient "Quick actions" panel, bold clear headings and generous spacing.

### Do not do this

- No glass blur, 3D renders, emoji, or animated logo; glow and neon are allowed only in the startup preloader (`#ats-preloader`), supplied brand logo (`logo-v2.png`), candidate hero orbit ring, and Career assistant button, never elsewhere in the UI; no stock, placeholder, or cartoon photos of people (the only photos are ones a candidate uploads for themselves).
- Every number, percentage, and change figure must come from real data. Show a change figure (`+2 from last week`) only when the previous period has at least 5 data points; otherwise hide it. Never show a flat or fake sparkline: hide sparklines when there is no non-zero data. Show "Not enough data" when activity history is empty.
- No marketing words such as seamless, elevate, unlock, supercharge, empower, or AI-powered. Keep match scores rule-based as "Smart match" and the assistant as "Career assistant". The word "AI" may appear only where a real model is configured and user-consented (with "AI-generated. Check before using."); while no model is connected, never write "AI" anywhere in the product or docs. No ranking or comparison with other candidates ("top N percent").
- Reduced motion turns every animation off, and nothing animated may delay content.
- No lorem ipsum, "John Doe", "Acme", or real company logos. Companies stay the fictional ones from the seed.
- Do not copy or trace any reference artwork. Draw simple original inline SVGs in the brand colours for empty states (calendar, clipboard, search).

### Tokens (define as CSS variables and use only these)

Colour (light theme canvas with dark navy sidebar):
- canvas #F4F6FB, surface #FFFFFF, border #E1E6F2
- text #111A33, text-muted #54607F
- primary #2457D6, violet #5B3FD0
- success #1F7A4D on #E5F5EC
- warning #8A5A00 on #FFF3D6
- danger #B42318 on #FDECEA
- info #1D5FA8 on #E7EFF9
- sidebar gradient: #0F1B3D to #1B2A63, text #E6EAF7, muted text #A9B4D6
- brand gradient: `linear-gradient(135deg, #2457D6, #5B3FD0)` — use on primary buttons, active sidebar item, progress bar fills, logo block, quick-actions panel, and as a subtle wash behind page headers. Never on text.

Type: IBM Plex Sans, self-hosted through Fontsource. Weights 400, 500, 600. Page titles 28 to 32px. Tabular numbers in tables and metrics. IBM Plex Mono only for IDs.

Shape & elevation:
- Cards 16px radius, controls 10px radius, badges fully rounded (`9999px` pill).
- Soft shadows on cards (`0 1px 2px rgba(17, 26, 51, 0.05), 0 8px 24px rgba(17, 26, 51, 0.06)`).
- Motion 120 to 180ms; respect `prefers-reduced-motion`.

Icons & avatars:
- Lucide icons, 20px, inside a 40px rounded tinted chip on stat tiles.
- People are shown as initials in a coloured circle, or a candidate-uploaded photo when permitted. Companies are shown as initials in a coloured rounded square.

### Components

Build each one once in `frontend/src/components/ui`, show all its states on `/styleguide`, and reuse it: button (primary, secondary, quiet, danger), text input, textarea, select, checkbox, date and time field, file upload, badge, table, pagination, tabs, dialog, side panel, toast, skeleton, empty state (with original inline SVG illustrations), error state, avatar/company initials tile, stat tile, progress bar.

### Shell, layout and behaviour

- Unified shell for all three roles (Admin, HR, Candidate): collapsible left sidebar (drawer below 1024px) with logo block (`Smart Recruitment ATS` on at most 2 lines and `Hire Smarter. Grow Faster.` on 1 line, fitting at standard laptop heights without clipping `My profile`), nav items with 20px icons, an optional single Candidate `"Grow your career"` shortcut card linking to `/candidate/career` (collapsed to hidden rail in icon mode), and the user card always visible at the bottom.
- Top bar: page title, search box (candidates list for HR/Admin, jobs list for Candidate), notification bell (real items + count badge hidden at zero), user menu.
- Public home and login get a slim gradient intro band with "Hire smarter. Grow faster." and four honest rule-based feature points (Smart match, One-click apply, Hiring analytics, Secure uploads).
- Every view keeps loading, empty, error, and success states, and works at 390px wide (mobile) and 1440px wide (desktop).
- Confirm destructive or irreversible actions and name the record in the dialog. Status is always shown as text.

### Words

Sentence case. Buttons start with a verb ("Publish job", "Send offer"). Messages are specific ("Interview moved to 8 Dec 2026, 11:00 IST"). No exclamation marks and no "Oops". Never write "AI".

### Accessibility

Target WCAG 2.2 AA: everything works by keyboard, 2px focus ring, labelled controls, focus managed in dialogs, a non-drag alternative for every drag action, 44px touch targets on mobile. Automated contrast test script checks every text/background pair (`>= 4.5:1`) and borders/focus rings (`>= 3:1`).

## Brand

- **Supplied sources:** Keep `docs/brand/logo-banner.png` and `docs/brand/logo-v2.png` unchanged in `docs/brand/`. Never use the full banner anywhere in the app, `README.md`, or other documentation.
- **Logo v2 & favicons:**
  - `frontend/public/brand/logo-v2.png` is an exact, unedited copy of `docs/brand/logo-v2.png` (never redrawn or recoloured). In app surfaces, render it via CSS (`object-fit` and position) inside a `40px` rounded dark tile (`#0B1442` to `#1B2A63`) beside real IBM Plex Sans `"Smart Recruitment ATS"` text.
  - Browser & manifest icons in `frontend/public/`: `favicon-32x32.png` (`32x32`), `favicon.ico` (`32x32`), `apple-touch-icon.png` (`180x180`), `icon-192.png` (`192x192`), `icon-512.png` (`512x512`), generated strictly by cropping and scaling `docs/brand/logo-v2.png` and linked in `frontend/index.html` with `frontend/public/manifest.webmanifest`. Note that fine interior detail (person/tie inside `A`) is too small to read clearly at `32x32`.
- **Where used:**
  - Sidebar logo block across Admin, HR, and Candidate (`40px` dark tile next to real `Smart Recruitment ATS` text).
  - Public header (`40px` dark tile next to `Smart Recruitment ATS`).
  - Slim intro band on public home (`/`) and sign-in (`/login`) (`40px` dark tile next to `Hire smarter. Grow faster.`).
  - Browser tab icon (`frontend/index.html`), top of `README.md`, and Slide 1 of `docs/presentation.md` (`40px` dark tile next to `Smart Recruitment ATS`).
- **Accessibility & spacing:**
  - Empty `alt=""` when displayed right beside the `Smart Recruitment ATS` product name; `alt="Smart Recruitment ATS"` when standing without the product name next to it.
  - Keep clear space of at least one-quarter of the mark's width around it (`>= 10px` for `40px`), and never render below `24px`.
- **Not allowed:**
  - Never place the product logo on candidate emails or offer letter PDFs (those use the hiring company's name).
  - Glow and neon effects are allowed only in the startup preloader (`#ats-preloader`), supplied brand logo (`logo-v2.png`), candidate hero orbit, and Career assistant trigger; never copy glow or neon effects into any other interface surfaces or controls.

## Git

- Commit after each working change using Conventional Commits, for example `feat(jobs): add publish and close actions`.
- One branch per week or feature. Before merging, summarise the changes for me to review. Merge to main only when lint, type check and tests pass.
- Use real timestamps. Never backdate, fabricate or rewrite history.

## Docs

Write like a developer explaining to a teammate: short, specific and honest about gaps. Keep README and docs/ matching the code.
