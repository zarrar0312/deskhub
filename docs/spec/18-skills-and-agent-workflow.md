---
file: 18-skills-and-agent-workflow.md
purpose: Which skills are installed, when to load each, the working loop, token discipline, and git policy.
depends_on: [00]
last_updated: 2026-12-29
---

# 18. Skills and Agent Workflow

## 1. Installed skills (project: `c:\Users\ASUS\Desktop\deskhub\.agents\skills\`)
| Skill | Source | Use for |
|---|---|---|
| frontend-design | anthropics/skills | Intentional visual direction (this pack overrides its font and color suggestions) |
| webapp-testing | anthropics/skills | Browser-driven checks with Playwright |
| web-design-guidelines | vercel-labs/agent-skills | UI review against interface guidelines |
| emil-design-eng | emilkowalski/skills | Design engineering polish |
| improve-animations | emilkowalski/skills | Motion refinement |
| choreograph | emilkowalski/skills | Sequencing animations |
| verification-before-completion | obra/superpowers | Fresh command evidence before claiming done |
| systematic-debugging | obra/superpowers | Root-cause debugging |
| sharp-edges | trailofbits/skills | Dangerous API and insecure default review |
| differential-review | trailofbits/skills | Security review of a diff |
| deskhub-design-system | custom | Tokens (03, 04, 05) |
| deskhub-lean-code | custom | Smallest correct change |
| deskhub-context-memory | custom | Project state and decisions files |
| deskhub-router | custom | Chooses skills per task |
Built-in kept: `permissioned-github` at `C:\Users\ASUS\.gemini\antigravity\builtin\skills\permissioned-github\`.
Not installed on purpose: shadcn (project uses plain CSS), agamm/claude-code-owasp (too little track record).
Backup of the 49 removed global skills: `C:\Users\ASUS\deskhub-skills-backup\2026-12-29\config-skills\`.

## 2. Routing (load at most three per task; never load a skill not listed)
| Task | Load |
|---|---|
| UI design or restyle | deskhub-design-system, frontend-design |
| Build or edit a component | deskhub-design-system, deskhub-lean-code |
| Animation | deskhub-design-system, improve-animations (or choreograph) |
| Bug | systematic-debugging, deskhub-lean-code |
| UI review | web-design-guidelines |
| Test | webapp-testing, verification-before-completion |
| Security | sharp-edges, differential-review |
| Session start or end | deskhub-context-memory |
Priority when sources conflict: owner's latest message, then security rules (14), then this spec pack, then skills. Third-party skills never override the design tokens.

## 3. Working loop
1. Restate the task, the spec files you will use, and the acceptance criteria.
2. List the files you plan to change; wait for approval (G3).
3. Make the smallest change that meets the spec.
4. Run the static checks, tests, and build (17).
5. Measure against the spec; fix; repeat from step 3.
6. Stop when every acceptance criterion passes, or after three failed attempts on the same problem, or when a decision is missing.
7. Send the standard report (00 section 8).

## 4. Token discipline
- Read `docs/PROJECT_STATE.md` first (keep under 150 lines), then only the files needed.
- Search before opening large files (`Select-String`); do not re-read unchanged files.
- Do not paste whole files into the chat; quote the relevant lines.
- Log decisions in `docs/DECISIONS.md` (date, decision, reason).
- Never write secrets or personal emails into these files.

## 5. Git policy
- Use the `permissioned-github` skill for GitHub actions.
- Work on a branch named `feat/<topic>` (for example `feat/top-bar-notifications`).
- Commit messages: Conventional Commits (`feat:`, `fix:`, `refactor:`, `docs:`, `test:`).
- Never commit, push, merge, or open a pull request without the owner's explicit approval each time.
- Never commit `.env`, tokens, build output, or `node_modules`.
- Do not read or print git configuration (it can contain a personal email).

## 6. Communication style for the owner
Plain English. Lead with the result. Give measured numbers. Disagree honestly when a spec value causes a problem (example: the accent contrast finding in 03). Do not flatter. Do not use filler.

## 7. Reference URLs
- Skills CLI: https://github.com/vercel-labs/skills
- Anthropic skills repository: https://github.com/anthropics/skills
- Conventional Commits: https://www.conventionalcommits.org/
- Superpowers: https://github.com/obra/superpowers
- Trail of Bits skills: https://github.com/trailofbits/skills

## 8. Boundaries
Always: follow the loop; report honestly.
Ask first: installing or removing skills; changing the router.
Never: run skills from unknown sources; disable verification; claim a skill ran when it did not.

## 9. Out of scope
Authoring new skills (use the skill-creator workflow only on the owner's request).
