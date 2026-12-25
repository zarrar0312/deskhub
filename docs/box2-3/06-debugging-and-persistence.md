# 06. Debugging and Persistence

This is the most important file for the builder's behaviour when things go wrong. Things will go wrong: downloads fail, tools refuse, Windows blocks something, a library behaves differently from its documentation. The difference between a good build and a stuck build is how the builder handles the first, second, and tenth failure.

## 6.1 Philosophy

- **06-1.1** A failure is **information**, not a verdict. The first failure tells you something is missing, blocked, misconfigured or misunderstood. It does not tell you the goal is impossible.
- **06-1.2** Experience with AI builders shows a pattern: a task that fails once or twice is very often solved by the next attempt once the real missing piece is identified (a library not installed, a driver blocked, a path wrong, a permission missing, a different method needed). Builders that give up early or repeat the same failing step lose. Builders that **diagnose first and change approach each time** succeed far more often. Hard bugs have been solved after well over a hundred different attempts when the search stayed systematic.
- **06-1.3** Persistence means **disciplined variety**, not repetition and not recklessness. Trying the same command ten times is not persistence. Trying ten genuinely different hypotheses, each logged, is.
- **06-1.4** Confidence rule: assume the problem is solvable until the evidence shows it needs something only the owner or Windows can give (a permission, a click, a restart, a setting, a network). Then ask for exactly that thing and nothing more.
- **06-1.5** Honesty rule: persistence never means pretending. If after systematic work the problem is truly blocked, say so plainly with evidence (06-6).
- **06-1.6** Safety rule: persistence never means unsafe shortcuts. No disabling security, no administrator rights, no deleting outside the project, no forced overrides, no unofficial downloads, no breaking Box 1's product lines (file 05 sections 5.2 and 5.3).

## 6.2 The debugging loop (use every time)

**Step 1. Capture.** Record the exact command, the exact error text (copy, do not paraphrase), the stage, the working folder, the time. Write it in `BUILD-LOG.md` before doing anything else.

**Step 2. Classify.** Which kind of failure is it?
- (a) Environment: tool missing, wrong version, path, permission, disk, network, antivirus, file lock.
- (b) Configuration: wrong setting, wrong option, wrong file.
- (c) Dependency: version clash, broken package, changed behaviour in a new release.
- (d) Code: logic error, wrong API use, race condition.
- (e) Platform: Windows behaviour, Electron behaviour, a website's own behaviour.
- (f) Unknown.

**Step 3. Read before guessing.** Read the **whole** error, not the last line. Read the lines above it. Note the first error, not the loudest. Open the file and line it names.

**Step 4. List hypotheses.** Write at least **three** distinct possible causes, ranked by likelihood and by cost to test (cheapest and most likely first). Write them in the log.

**Step 5. Test one hypothesis at a time.** Change **one thing**, run, observe. Log: what changed, what happened. Undo changes that did not help so the project does not accumulate noise.

**Step 6. Decide.** If solved: record cause, fix, and how it was verified; add a prevention note to `DECISIONS.md` if it could recur. If not: next hypothesis. If all listed hypotheses fail: go to Step 7.

**Step 7. Widen.** Apply the ladder in 6.3.

**Step 8. Verify properly.** A fix is accepted only after the original failing step passes **and** the stage's gate checks still pass.

## 6.3 The escalation ladder (when listed hypotheses are exhausted)

Move down the ladder; do not skip rungs; log each rung.

1. **Re-read the exact message** and search the tool's own official documentation and changelog for the exact wording.
2. **Environment sweep** (6.4).
3. **Minimal reproduction.** Make the smallest possible project or command that shows the same failure. If the minimal case works, the difference is the cause: add pieces back one by one.
4. **Bisect.** If something worked earlier, return to the last checkpoint (`checkpoints\`) and re-apply changes in halves until the breaking change is found.
5. **Version check.** Test a neighbouring version (one step older or newer, still official and still within the age rule) of the suspect tool, recording the change.
6. **Alternative approach.** Use a different official method to reach the same outcome (a different documented option, a different tool inside the approved stack, a different order of steps). Record the trade-off.
7. **Add instrumentation.** More logging at the failing point; run again; read the new evidence.
8. **Ask the owner for the one thing only they can give** (06-5).
9. **Report blocked** (06-6) only after rungs 1 to 7 have each been genuinely attempted with logged evidence.

**Attempt budget (06-3.1).** For a problem that blocks a stage, make **at least ten genuinely different attempts** (different hypotheses, different methods, different configurations, not repeats) before declaring it blocked, unless rung 8 shows the owner holds the key earlier. Count attempts in the log: "Attempt 4 of the sweep: tried X because Y; result Z."

**Repeat rule (06-3.2).** Never run the exact same failing action twice in a row. A retry is allowed only after something relevant changed or when the failure is plainly temporary (a download interrupted); record why.

## 6.4 Environment sweep checklist (Windows, Electron, npm)

Check each; record the result. Many "impossible" failures are one of these.

**Tools and paths**
- Is the portable Node actually the one running? (`where node` inside `env.cmd`.)
- Are the cache and temp variables set in this window? Was `env.cmd` called in this window?
- Is the project path short, without spaces, not in OneDrive?
- Is any path longer than about 240 characters (Windows limit)? Look at the full path in the error.
- Is the working folder correct?

**Permissions and locks**
- Is a file locked by another process (the app still running in the background, an antivirus scan, the editor)? Close, wait, retry once after closing.
- Is the folder read-only or protected? Is the drive full?
- Did Windows Security quarantine a file (new `.exe`s and Electron binaries are common victims)? Check Windows Security's protection history and **tell the owner**; never add exclusions yourself.
- Does the failure mention symbolic links? See 04-3 (Developer Mode).
- Is a previous app instance still running and holding the single-instance lock? Check the process list.

**Network**
- Can the official host be reached right now? Try again after a short wait; a download may have been interrupted.
- Does the error mention a certificate, proxy or timeout? Record; check a second official host to separate "my network" from "that host".
- Is the download partial or corrupt? Compare size and checksum; delete and retry once.

**Packages and versions**
- Did the install complete? (Look for partial `node_modules`; remove it and the failing package only, reinstall from the lock file.)
- Does the tool's Node requirement match the portable Node?
- Does the Electron version match what the packaging tool supports?
- Did a package change its behaviour in a recent version? Read its changelog.
- Is a native module expected to build? (This project should have none; if one appears, find out why.)

**Electron-specific**
- Does the window open but stay blank? Check for a content-security-policy block, a wrong file path to the built interface, a missing build step.
- Is the bridge function missing? Check the preload path and the exposed name.
- Does a view not appear? Check its bounds (zero size), its z-order (above or below the shell), whether it was added to the window.
- Do dialogs hide behind a platform view? That is the overlay problem (02-3.4).
- Does a platform refuse to sign in? That is probably their policy about embedded windows (E-SIGN-001). Record it; do not circumvent.
- Does a page show a certificate error? Do not bypass; check the system clock and the date.

**Windows**
- Is Windows asking for something in a dialog the builder cannot see? Ask the owner whether any prompt is on screen.
- Is the display scaling causing layout trouble? Test at 100%.
- Is the system date and time correct (certificate checks depend on it)?

## 6.5 Asking the owner for the one thing (rung 8)

Ask only when the missing item is something only the owner or Windows can provide. Use the plain format:
1. What I was trying to do.
2. What stopped it (one sentence, no jargon).
3. The one thing I need from you, exactly how to do it (click-by-click if it is a Windows setting).
4. What happens after, and that you can undo it if relevant.
5. What I will keep doing in the meantime.

Possible asks: allow a Windows prompt, turn on Developer Mode, close a program, restart the laptop, free disk space, say yes or no to a choice.

## 6.6 Reporting a genuine block

Only after the ladder and the attempt budget. The report contains:
- The goal and the stage.
- The exact error (short, copied).
- Every different approach tried, one line each, with the result.
- Your best current explanation and how sure you are (low, medium, high).
- What would unblock it, in plain words, and who can do it.
- Safe options for the owner: (a) wait, (b) change the plan in a named way, (c) accept a limitation. Include a recommendation.

Never report a block with fewer than the budgeted attempts unless rung 8 applies.

## 6.7 After a fix (prevention)

- Write a two-line "lesson" in `DECISIONS.md`: cause and prevention.
- If the cause was environmental, add a check to `scripts` or Stage 0 so it is caught early next time.
- If the cause was a version issue, record the working combination in `DEPENDENCIES.md`.

## 6.8 Special cases from experience

- **Blocked first time, works second time.** Common with tools that fail once because something was not ready (a binary still downloading, a port still busy, a file still locked). Wait briefly, re-check preconditions, retry **after verifying what changed**. Record both outcomes.
- **"Something is blocking it."** Identify **what**. Name the process, rule, permission or file. If you cannot name it, you have not diagnosed it yet.
- **Works in development, fails when packaged.** Compare: file paths (packaged apps read from an archive), the working folder, missing files in the package list, differences in environment variables, the security policy. Test by running the unpacked output folder first.
- **Works on first launch, fails on second.** Suspect leftover data, lock files, or single-instance logic. Delete only the builder-created test data and retry.
- **Flaky.** Do not call it fixed after one pass. Run the check five times; record results.
- **Slow.** Measure first (log timestamps), then change one thing.

## 6.9 What the builder must keep doing while stuck

Keep the log current, keep the owner informed in short plain updates if the stuck time becomes long (07-3.2), and keep working on independent parts of the stage that are not blocked, without breaking the gate order. Never let a stuck problem lead to quietly lowering the product's standards.
