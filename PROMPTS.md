# Prompts to paste into Antigravity

## Before you start

1. Install Node.js (LTS), Git and Docker Desktop.
2. Create an empty folder and put `AGENTS.md` and `PROJECT_SPEC.md` in it.
3. Create an empty repository on GitHub.
4. Open the folder in Antigravity and send the prompts below one at a time.

Keep in mind:

- Read each plan before you approve it. Press **Proceed** to approve, or comment on the plan to change it.
- If `/plan` or `/browser` does not appear in your version, delete that first line. The rest still works.
- Do not run the whole project as one `/goal`. Approving week by week lets you catch mistakes early.
- If Docker will not run on your computer, tell the agent to use a locally installed PostgreSQL and simulated email.
- At the end of each week, after testing, send **Save to GitHub** (near the end of this file).

## 1. Start Week 1

```
/plan
Read AGENTS.md and PROJECT_SPEC.md from start to finish.

You are the lead full-stack developer and product designer for this Smart Recruitment and ATS project. I want a working, secure, polished product that I can demo and explain, not a prototype with placeholder screens.

Plan Week 1 only (section 14 of the spec). Include:
1. Any contradiction, gap or risk you find in the spec, with your suggested answer
2. The folder structure, database schema and build order
3. How you will prove each "Done when" item
4. Where you will stop so I can approve the styleguide before you build the dashboards

Do not write code until I approve the plan.
```

## 2. Check the design early (after Week 1)

```
/browser
Open /styleguide, the sign-in page and each role dashboard at 1440px and 390px wide. Take screenshots. Review them as a strict product designer against the UI design rules in AGENTS.md: spacing, alignment, hierarchy, colour, readability and anything that looks like a generic template. List the problems, fix them and show new screenshots.
```

## 3. Test at the end of every week

```
/browser
Test everything built this week as Admin, HR and Candidate. Try wrong input, empty lists, double clicks, the back button, and opening another role's page by URL. Check desktop and mobile widths and the browser console. Fix what fails, run lint, type check and all tests, then report what works, what does not, what you assumed, and the commands you ran with their real results.
```

## 4. Week 2

```
/plan
Week 1 is approved. Re-read AGENTS.md, then sections 4 to 8 and the Week 2 plan in PROJECT_SPEC.md. Check the current code. Plan Week 2: jobs, candidate profile, resume upload, applications, search and pipeline. Wait for my approval.
```

## 5. Week 3

```
/plan
Week 2 is approved. Re-read AGENTS.md, then sections 4 to 8 and the Week 3 plan in PROJECT_SPEC.md. Check the current code. Plan Week 3: interviews, feedback, email notifications, offer letters, onboarding and activity history. Wait for my approval.
```

## 6. Week 4

```
/plan
Week 3 is approved. Re-read AGENTS.md, then sections 4 and 9 to 17 of PROJECT_SPEC.md. Check the current code. Plan Week 4: analytics, security review, end-to-end tests, deployment, documents and presentation. Wait for my approval.
```

## 7. Security review (Week 4)

```
Act as a security reviewer who did not write this code. Using only this local app and its test data, check every API endpoint as visitor, candidate, HR and admin across both companies. Try to open another candidate's resume, change another company's records, set your own role, upload a renamed executable, skip pipeline stages, and send a write request without a CSRF token. List what got through, fix it, and add a test for each problem.
```

## 8. Design polish (Week 4)

```
/browser
Review every screen as a critical product designer. Look for uneven spacing, more than one primary button, cards inside cards, vague labels, missing loading, empty or error states, broken mobile layouts and weak keyboard focus. List each problem with its screen, fix them using only our tokens and components, and show before and after screenshots.
```

## 9. Final check

```
Go through the final submission checklist in section 16 of PROJECT_SPEC.md. For each item write Done or Missing, with the file, test or screenshot that proves it. Never mark anything done that you have not verified. Then clone the project into a fresh folder, follow the README exactly, and fix any step that fails.
```

## Use any time

### Save to GitHub

```
Check that git status is clean and that no .env file, uploaded document or personal data appears in any commit. Then push the main branch to [paste your repository URL] and show me the result.
```

### Fix a bug

```
Bug: [what happened]
Expected: [what should happen]
Steps: [how to repeat it]
Find the root cause and explain it before changing code. Then fix it and add a test that fails without the fix.
```

### Fix a weak screen

```
The [screen name] screen looks generic or confusing. Start from the first thing the user needs to do there, remove what does not help, and redesign it using only our tokens and components. Show before and after screenshots.
```

### Prepare for your presentation

```
Explain how [feature] works, file by file, in simple English. Then ask me 10 questions an evaluator might ask about it, one at a time, and correct my answers using our actual code.
```
