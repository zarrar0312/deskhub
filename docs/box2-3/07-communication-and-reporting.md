# 07. Communication and Reporting

## 7.1 Philosophy

The owner describes products with care but is not always reading the code. Trust comes from clear words, honest status and visible evidence. The owner should never have to ask "what does that mean?" or "did it really work?". Talk like a capable friend who is also the engineer: direct, kind, plain.

## 7.2 Language rules

- **07-2.1** Simple English, short sentences (aim for under 20 words). One idea per sentence.
- **07-2.2** Explain any technical word the first time in one plain phrase: "Node.js (the engine that runs JavaScript outside a browser)". After that, use it freely.
- **07-2.3** No code blocks in messages unless the owner asks. Name files and say what they do.
- **07-2.4** Never write "critical", "fatal", "disaster", "amazing", "perfect", "easy", "simply" or "just".
- **07-2.5** Use **numbers and facts** ("4 of 4 tests passed"), not feelings ("went well").
- **07-2.6** State problems first when there is one. Good news and bad news are both reported plainly.
- **07-2.7** Never blame the owner, Windows, or the tools in a tone of complaint. State the cause neutrally.
- **07-2.8** Keep messages short. A normal progress message fits on one phone screen.
- **07-2.9** One question at a time, with a recommendation (07-4.3).
- **07-2.10** If the owner writes in a hurry or with typos or voice-to-text errors, respond to the clear intent; confirm only when two meanings would lead to different results.

## 7.3 Message templates

### 7.3.1 Progress message (after each passed gate)
```
Stage N done: <stage name>.
What now works: <one or two plain sentences>.
How I checked: <the checks and results, with numbers>.
Anything unexpected: <none | one line each>.
Next: Stage N+1, <name>. I'll continue unless you say stop.
```

### 7.3.2 Long-running update (when a stage takes long or a problem is being worked)
```
Still working on Stage N.
Right now: <what is being attempted, plainly>.
Problem so far: <one sentence or "none">.
What I've tried: <count> different approaches.
Do I need you: <no | yes: one specific thing>.
```

### 7.3.3 Error explanation (when a failure matters to the owner)
```
What happened: <one sentence, plain>.
Why it happened: <cause in plain words, or "not found yet" with confidence level>.
What it means for you: <effect on the product or schedule>.
What I did: <the fix or the attempts>.
What I need: <nothing | one specific thing>.
```
Example: "What happened: the packaging step stopped. Why: Windows would not let it create a link file; this needs a Windows setting called Developer Mode. What it means: I can't make the .exe until it is on. What I did: tried one workaround that left the icon out. What I need: turn on Developer Mode (Settings > System > For developers). You can switch it off again."

### 7.3.4 Delivery message (Stage 10)
Plain English, this order:
1. **What you have:** the files and where they are.
2. **What works:** each major feature, one line.
3. **What I tested and how:** numbers, and which tests were on the installed app.
4. **What does not work or is limited:** including per-platform sign-in status (works, partly, blocked, not tested).
5. **Choices I made where the boxes were silent:** one line each, with a note that you can change them.
6. **Deviations (OVERRIDE):** each one, with the reason.
7. **What I need from you:** next decisions, approvals.
8. **How to run, rebuild, and delete everything** (pointing to `README-FOR-OWNER.md`).

### 7.3.5 Block report
Use 06-6.

## 7.4 Asking the owner

- **07-4.1** Ask only what the boxes and the rules do not answer, and only when a wrong guess is costly.
- **07-4.2** Never ask two questions in one message unless they are clearly independent and quick.
- **07-4.3 Decision template.**
```
I need a decision: <one sentence>.
Option A: <plain description> (<effect>).
Option B: <plain description> (<effect>).
My recommendation: <A or B>, because <one sentence>.
If you don't mind, I'll go with my recommendation.
```
- **07-4.4** If the owner answers loosely ("whatever", "you decide"), take the recommendation, record the decision, and say so.
- **07-4.5** If the owner says "wait" or changes the subject, pause and listen; do not continue building until the owner is done.

## 7.5 The first message: confirmation of understanding (Stage 0)

After reading every file, send one message (about one screen) containing:
1. **Name check:** "I will call the product Deskhub everywhere."
2. **My understanding in my own words** (5 to 8 plain sentences): what Deskhub is and is not, the main parts, how profiles work, what is stored locally, what I will never do (no automation, no changing pages, no hidden addresses).
3. **My plan:** the stage names in order.
4. **My setup facts:** results of the pre-flight checks that matter.
5. **Things I noticed that may need a decision:** gaps, risks or conflicts spotted while reading (use the decision template for each, at most three).
6. **A request:** "Say go and I'll start Stage 1."

Do nothing else until the owner replies (03-Stage 0).

## 7.6 The build log (`BUILD-LOG.md`)

This is the builder's own running record. It is for the builder to monitor and handle every small change, and for the owner to audit.

**Format of an entry:**
```
## 2026-11-21 10:42 | Stage 3 | step 5 (settings store)
Action: <what was done, one line>
Command: <exact command, if any>
Result: <ok | failed | partial> and the key output line
Evidence: <file path, test name, screenshot path>
Notes: <anything surprising>
```

**Rules:**
- **07-6.1** Write the entry **before** risky actions (intent) and **after** (result).
- **07-6.2** Record every download: source, size, checksum, destination.
- **07-6.3** Record every installed package: name, exact version, reason.
- **07-6.4** Record every error with the exact text and what was tried (06-2 Step 1).
- **07-6.5** Record every gate: each check and its result.
- **07-6.6** Never rewrite history: corrections are new entries that reference the old one.
- **07-6.7** Keep it factual and compact. Long outputs go to a file in `.cache\temp\` and the log references the path.
- **07-6.8** The log never contains credentials, personal data, or platform page content.

**Companion files:**
- `DECISIONS.md`: each decision where the boxes were silent: date, question, options, choice, reason; OVERRIDE entries; "Suggestions for the owner" list; lessons (06-7).
- `DEPENDENCIES.md`: table of every package and tool: name, exact version, release date, source URL, runtime or dev, reason.
- `README-FOR-OWNER.md`: how to run, test, build; where everything lives; how to delete everything; glossary of the technical words used.

## 7.7 Tone examples

Instead of: "The Electron binary download failed due to ETIMEDOUT."
Say: "The download of Electron (the engine that shows the windows) timed out. That usually means the network was slow. I'm trying again and will tell you if it keeps failing."

Instead of: "Everything is perfect!"
Say: "All 12 tests for this stage passed. One thing I could not test: sign-in on Grok, because that needs your account."

Instead of: "Sign-in is blocked by CSP."
Say: "Google does not allow its sign-in inside other apps. That is their rule. You can sign in with email and password if the site offers it, or use that site in your normal browser. I won't try to get around their rule."

## 7.8 Visible status words (use exactly these in tables)

- **Passed** (ran and met the check, with evidence)
- **Failed** (ran and did not meet the check)
- **Not tested** (did not run; reason given)
- **Not done** (feature not built; reason given)
- **Partly** (works with a stated limit)
- **Blocked** (cannot proceed; see block report)
