# Autonomous build prompts for Antigravity

Prefer the **Auto** permission preset. Turbo has no sandbox and can reach the whole computer, and the limits below are instructions, not a lock.

## Full build

```
/goal
Build the complete Smart Recruitment ATS: all four weeks in section 14 of PROJECT_SPEC.md.

Read AGENTS.md and PROJECT_SPEC.md from start to finish. Then save this whole message to docs/autonomous-run.md so you can re-read it later.

You are the lead full-stack developer and product designer. I want a working, secure, polished product that I can demo and explain, with no placeholder screens.

AUTONOMY
- I approve your weekly plans, the styleguide and merges to main in advance. Do not wait for me.
- If a decision is missing or two rules conflict, choose the simplest secure option, record it in docs/decisions.md and continue.
- Where a rule says to ask me before doing something, do not do it. List it in docs/progress.md and continue.
- All other rules in AGENTS.md and PROJECT_SPEC.md still apply.

FIRST CHECK
I use Windows. Check that Node.js, npm, Git and Docker Desktop are installed and running, and that Git has my name and email. If anything is missing, stop before writing code and tell me exactly what to do.

FOR EACH WEEK, IN ORDER
1. Write the plan in docs/plans/week-N.md.
2. Build one feature at a time: database, API, UI and tests. Run lint, type check and tests, then commit. In Week 1, finish /styleguide and check it in the browser against the UI design rules before building other screens.
3. Test in the browser as Admin, HR and Candidate at 1440px and 390px wide. Try wrong input, empty lists and blocked pages, and check the console. Fix problems and save screenshots in docs/screenshots/.
4. Prove every "Done when" item. Merge to main only when everything passes, then start the next week.

After every task, update docs/progress.md: what is done, what is next, commands run with their real results, and blockers.

IF STUCK
After three failed attempts, mark the problem as blocked and continue with work that does not depend on it. Never delete, skip or weaken a test or security check to make something pass. Never say something works if you did not run it.

SAFETY LIMITS
- Do not open, change or delete my files outside this project folder. Package caches, test browsers and a temporary folder for the fresh clone test are fine.
- No admin commands, system-wide installs or system setting changes. Never pipe a downloaded script into a shell.
- Use only this project's Docker containers, volumes and databases. Never run a Docker prune command. If a port is busy, use another one; do not stop other programs.
- Do not push to GitHub, rewrite Git history, deploy, create accounts, use paid services or send real email. Write docs/deployment.md instead of deploying.

FINISH
Review the whole app as a security reviewer, then as a product designer, and fix what you find. Clone the project into a temporary folder, follow the README exactly and fix what fails. The goal is complete only when every item in section 16 has proof, or is marked as blocked or left for me with the reason. End with that checklist and the steps I must do myself.
```

## Resume after a stop

```
/goal
Continue the ATS build. Read AGENTS.md, PROJECT_SPEC.md, docs/autonomous-run.md and docs/progress.md. Check git status, run the tests, then continue from the first unfinished task with the same rules and limits.
```

## One week at a time

Replace the line starting "Build the complete" with the line below. Change the week number each week, and in Week 4 delete the last sentence.

```
Build only Week 1 from section 14 of PROJECT_SPEC.md, then stop and report. Skip FINISH until Week 4.
```
