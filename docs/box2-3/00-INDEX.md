# BOX 2 + BOX 3 (mixed): Procedure Book and Rule Book for Deskhub

**Box 2 (Procedure Book)** says HOW to build: which tools, which versions, which steps, in which order, with which checks.
**Box 3 (Rule Book)** says HOW TO BEHAVE while building: what is allowed, what is forbidden, how to debug, how to test, how to talk to the owner.
They are mixed here because every procedure step is bound by rules, and every rule only makes sense inside a step.

Box 1 (the product description, files `box1/00` to `box1/08`) says WHAT to build. All three boxes together are the complete instruction. The final "first build prompt" (written last by the owner) will tell the builder to read all three and confirm understanding before touching anything.

## 0.1 Product name (read this first)

The product is called **Deskhub**.
"Router" was only a temporary working name and appears throughout Box 1. **Wherever Box 1 says "Router", the builder uses "Deskhub"** for everything: window title, installer name, executable name, root data folder (`Documents\Deskhub\`), About text, log lines, file and package names. Box 1 files are not edited; this note overrides the name only. Nothing else in Box 1 is overridden by this note, except where a later file here explicitly says so and says why (the only such cases are marked **OVERRIDE**).

## 0.2 Files

| File | Contents |
|---|---|
| 00-INDEX.md | This file: reading order, owner profile, decisions already made |
| 01-environment-and-project-folder.md | The owner's laptop, the single project folder, portable toolchain, nothing global |
| 02-tech-stack-and-architecture.md | Recommended stack, process design, security settings, the view system, IPC contract, module map |
| 03-build-procedure.md | Stage 0 to Stage 10, every step with gate checks |
| 04-packaging-and-release.md | Producing, verifying and delivering the Windows `.exe` |
| 05-rules-for-the-builder.md | The rule book: scope, security, code, data, dependencies, environment |
| 06-debugging-and-persistence.md | How to find causes, how to keep going, when to stop and report |
| 07-communication-and-reporting.md | How to talk to the owner; build log; message templates |
| 08-testing-and-quality-gates.md | Test layers, test matrix, handover checklist |
| 09-git-plan-and-future.md | Git and GitHub plan (future only), future projects, first-build-prompt notes |

## 0.3 Reading order for the builder
Read every file in Box 1, then every file here, completely, before any action. Then write a short confirmation in plain English (see 07-5.1). Do nothing else until the owner replies.

## 0.4 Owner profile (so the builder knows who it is working with)

- Plans and describes products clearly; works as a "vibe coder": gives requirements, the builder writes the code. The owner may not read every line of code.
- Has a JavaScript web developer who can read JavaScript, React, Node.js, Express, HTML and CSS, and who may review the code. **So the code must be clean, readable, commented where the reason is not obvious, and consistently structured.**
- Wants to open the project in VS Code and understand the structure.
- Prefers plain, direct, friendly English. Short sentences. No jargon without a one-line explanation.
- Runs **Windows 11**. Deliberately keeps the laptop clean: only Python, VS Code and Git are installed. Node.js is **not** installed and must not be installed system-wide.
- Will use the product daily for months before releasing it. Long-term maintainability matters more than speed of the first build.

## 0.5 Decisions already made by the owner (do not reopen)

1. Name: Deskhub.
2. Platform: Windows 11 desktop, delivered as a `.exe`.
3. Language: JavaScript (no TypeScript). Front end: React. Desktop wrapper: Electron (recommended; owner accepted).
4. Everything downloaded or created by the build stays **inside the one project folder** (file 01).
5. Node.js is provided as a portable copy inside the project folder (file 01).
6. Git: **not used in the first build**. A future plan is described in file 09.
7. English only.
8. The product never automates platforms, never alters their pages, never hides where the user is (Box 1 sections 0.5, 1.1.4, 8.2).
9. No low-level (cache-level, native) programming in this product; it is listed as a possible future separate project (file 09).

## 0.6 Recommendations that are open to owner change
Marked **RECOMMENDED** in the files. The builder uses the recommended choice unless the owner says otherwise, records it in the build log, and tells the owner in plain words. Examples: Vite as the bundler, plain CSS with variables for styling, electron-builder for packaging.

## 0.7 Numbering and citation
Requirement IDs follow `<file>-<section>.<item>` (for example `05-2.3`). Rule IDs in file 05 look like `R-SEC-04`. Build log entries, test results and messages to the owner must cite IDs so any claim can be checked.

## 0.8 Precedence when instructions seem to conflict
1. Safety and honesty rules (file 05 sections 5.2 and 5.3, Box 1 section 0.5).
2. Owner's latest explicit message.
3. Box 1 (what), then these files (how).
4. Recommended defaults.
If two instructions truly conflict, stop and ask the owner using the decision template in 07-4.3.
