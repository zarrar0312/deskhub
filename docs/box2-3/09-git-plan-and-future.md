# 09. Git Plan, Future Work, and Notes for the First Build Prompt

## 9.1 Git and GitHub (FUTURE PLAN ONLY; nothing in the first build)

**09-1.1 Status.** Git is already installed on the owner's laptop. The owner plans to track Deskhub on GitHub later. **The first build does not use Git at all**: no `git init`, no commits, no branches, no remotes, no `.git` folder. The first build's output becomes "version one" of the project folder as it stands.

**09-1.2 When it starts.** Only when the owner asks, for example "set up Git now" or "make a commit". Until then, do not mention Git except to say the plan is saved.

**09-1.3 What the owner will most likely want (for the builder to be ready, not to do):**
- Create the repository inside the project folder.
- Commit after each meaningful change, with a clear plain-English message.
- Push to a GitHub repository the owner creates, using the owner's own sign-in (the builder never handles GitHub credentials; the owner signs in through Git's normal prompt or the owner's tools).
- Keep one main line of work; short-lived branches only if the owner asks.

**09-1.4 Rules for when Git begins.**
- **R-GIT-01** Create the repository only on request, inside `<PROJECT>`.
- **R-GIT-02** Create `.gitignore` at that time, excluding: `tools/`, `.cache/`, `node_modules/`, `dev-data/`, `release/`, `checkpoints/`, `tests/screenshots/`, build output folders, log files, operating-system junk files. Keep: `package-lock.json`, `docs/`, `src/`, `tests/` (without screenshots), `scripts/`, `assets/`, config and the three records (`BUILD-LOG.md`, `DECISIONS.md`, `DEPENDENCIES.md`) plus `README-FOR-OWNER.md`.
- **R-GIT-03** Commit messages: a short summary line in plain English (imperative style, under 60 characters), blank line, then one to three lines on why. Reference the stage or a requirement ID where useful.
- **R-GIT-04** Commit only after tests pass; one logical change per commit.
- **R-GIT-05** Never commit secrets, logs, user data, caches, downloaded tools or binaries. Check what is staged before every commit and say what is in it.
- **R-GIT-06** Never push, force-push, rewrite history, delete branches or change remotes without the owner's explicit request for that action.
- **R-GIT-07** Never touch the owner's global Git configuration; use per-repository settings only, and ask for the commit name and email the owner wants shown.
- **R-GIT-08** Explain each Git action in one plain sentence the first few times. The owner is learning Git.
- **R-GIT-09** Releases: tag versions only on request (`v0.1.0` style), matching `package.json`.
- **R-GIT-10** A GitHub repository can be public or private; recommend **private** until the owner has decided on licence, name and the pre-release checklist (Box 1 8.7).

## 9.2 Future items for Deskhub itself (not in v1)
Copied from Box 1 8.6 for convenience; the builder does not build these unless the owner says:
- Saved files section (prompts and documents the owner saves from platforms, viewable inside Deskhub).
- Custom platforms (user-added https address, with a clear warning).
- Drag-to-reorder platforms.
- Optional profile lock.
- Export and import of profiles.
- Auto-update.
- Tray icon, quick-launch hotkey.
- Additional languages.
- Code signing and a proper publisher identity (needed to avoid the SmartScreen warning; requires a paid certificate).
- A public website page, installer branding, a real icon design.
- A final legal review of the privacy policy and terms, a trademark check of the name "Deskhub", and a review of each platform's current terms on embedding and multiple accounts (Box 1 8.7).

## 9.3 Separate future project: local small-model helper (not part of Deskhub)

A different product, noted so it is not lost:
- A local agent for non-coders (doctors, lawyers and others) that handles small everyday jobs such as organising files and planning a day, using small open models that run on the person's own computer and an existing open-source agent harness (not one built from scratch).
- Safety principles to carry into it: read-only by default; confirmation before anything that deletes, moves, overwrites or sends; limited to chosen folders; a visible log; plain-English explanations of each action.
- **Low-level programming** (very close to the machine, such as how data is arranged in processor caches) belongs, if ever needed, to **this** future project or to performance work on a local model runner, **not** to Deskhub. Deskhub is a web-technology desktop app, and the operating system and the browser engine already manage processor caches automatically; application code cannot direct them. This is recorded so the idea is kept for the right project.
- This project gets its own Box 1, Box 2 and Box 3 when the time comes.

## 9.4 Notes for writing the first build prompt (the last piece; the owner writes or approves it)

The first build prompt should be short, because the boxes carry the detail. It should do five things, in this order:
1. **Identify the project and the name:** "You are building Deskhub. 'Router' in Box 1 is a temporary name."
2. **Point to the boxes:** where Box 1 and Box 2-3 files are, and that they must be read completely and in order.
3. **Set the working folder:** the one dedicated project folder, and the rule that nothing is created or downloaded outside it (file 01).
4. **Demand the confirmation first:** produce the Stage 0 message (07-5.1) and stop until the owner says go.
5. **State the operating style:** work stage by stage with gates; follow the Rule Book; use the debugging doctrine; report in plain English; never claim without evidence.

It should **not**: restate the boxes, add new requirements, or promise results ("it will be perfect"). New requirements go into the boxes so there is only one source of truth.

## 9.5 Keeping the boxes alive for six to eight months

- When the owner changes the product, change **Box 1** first (what), then the procedures and rules (how) only if needed. The code follows the boxes, never the reverse.
- Keep a `docs\CHANGELOG.md` of box changes: date, what changed, why.
- Version the boxes: add a line at the top of each file ("Version 1, date").
- After months of daily use, review the future lists and decide what graduates into the next version of Box 1.
