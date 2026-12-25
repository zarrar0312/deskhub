# 01. Philosophy and Definitions

The builder must understand WHY before WHAT. Every later decision that this box does not cover must be settled by these philosophies.

## 1.1 Product philosophy

**1.1.1 The problem.** Many people use several AI assistants because no single one is best at everything and each has its own free usage allowance. Today that means many apps, many tabs, many logins, constant switching. The cost is attention, not money.

**1.1.2 The idea.** One calm window. The user chooses a platform, uses its real, official page inside that window, and chooses another when they want. Router removes the switching, not the platforms.

**1.1.3 What Router is.** A container and organiser. It is the desk; the platforms are the tools on the desk.

**1.1.4 What Router is not.**
- Not a browser. It has no address bar, no bookmarks, no history, no general web browsing.
- Not a client or wrapper that re-implements any platform.
- Not an automation tool. It does not send prompts, read replies, scrape, or script any platform.
- Not a way to get around any platform's limits.
- Not a place that stores or sees the user's conversations. Conversations stay on the platform's own website.

**1.1.5 The maker's relationship to the product.** The maker uses Router every day. Any feature that does not serve daily personal use is suspect and goes to the future list (file 08).

## 1.2 Design philosophy

**1.2.1 A tool, not a toy.** The interface should feel like serious desktop software that professionals use for hours: calm, flat, precise, quiet. Nothing in it exists to impress.

**1.2.2 Reduction.** Every element must earn its place. If removing an element does not hurt the user, remove it.

**1.2.3 Black and white first.** The default is near-black and near-white with neutral greys. Colour is rare, muted, and meaningful (selection, focus, status). No neon, no saturated colours, no gradients, no glow, no glassy blur, no decorative illustration.

**1.2.4 Not a browser, visually.** The user must never feel they installed one more browser. No address field, no browser-style rectangular tabs, no back/forward/refresh toolbar. Navigation vocabulary is "platforms", "open", "switch", "profile".

**1.2.5 Honesty in the interface.** Calm does not mean hiding. The user can always see which platform they are on and the real address of the page (read-only). The product never makes a platform look like something it is not.

**1.2.6 Familiar by design.** People using this already use AI apps, so layout follows what they know: navigation on the left, content in the centre, settings at the bottom of the left navigation. Familiarity lowers learning to zero.

**1.2.7 Consistency over cleverness.** One spacing scale, one radius scale, one type scale, one set of states. Any new component reuses them.

**1.2.8 Speed is a design feature.** Switching between already-open platforms feels instant. The shell itself never shows a spinner for local actions.

## 1.3 Tool philosophy

**1.3.1 Local and private by default.** All data is on the user's laptop in one visible folder. No cloud, no telemetry, no account. The user owns the folder and can delete it.

**1.3.2 Predictable.** The same action always gives the same result. The app restores what the user last did.

**1.3.3 Quiet.** No popups that interrupt, no marketing, no notifications by default.

**1.3.4 Long-lived.** Built to be used for months and extended for six to eight months before public release. Structure, naming and logs are designed so a new change does not break old data.

## 1.4 Building philosophy (for the builder)

**1.4.1 Specify, do not guess.** Where this box gives a dimension (size, colour, default, behaviour) the builder uses it exactly. Where it is silent the builder follows the default rule in file 08 section 8.4 and records the choice in the build log.

**1.4.2 Honest failure.** Half-working features are not acceptable. A feature is either complete and tested or it is not delivered and reported plainly.

**1.4.3 Observable.** The app keeps its own detailed log (file 04) so the builder can see what actually happened, not what it assumed happened.

**1.4.4 Persistence with discipline.** When something fails, the builder finds the real cause, changes approach between attempts, and tries different hypotheses; it does not repeat the same failed step, and it reports plainly if truly blocked.

## 1.5 Definitions

| Term | Definition |
|---|---|
| Platform | One official AI website listed in the registry, for example Claude at its official address. |
| Official address | The address the platform's owner publishes for its own web app. Router stores only these. |
| Platform view | An embedded, isolated page area displaying one platform for one profile. |
| Open platform | A platform the user has opened this run and not yet closed. Appears in the open-platform strip. |
| Loaded vs suspended | Loaded = page is alive in memory. Suspended = page released to save memory; reloads when selected. |
| Profile | A local identity with its own session data. Not a security boundary (see 03-1.6). |
| Session data | Cookies, local storage and cache for one profile. Holds the user's logins on platforms. |
| Shell | Router's own interface: sidebar, strip, home, settings, dialogs. |
| Root folder | The one folder holding all Router data. |
| Toast | A small non-blocking message that disappears by itself. |
| Dialog | A blocking message requiring a choice. Used only for destructive actions. |
| Accent | The single optional muted colour used for selection and focus. |
| Chrome (window) | The window frame and title bar, not to be confused with the Chrome browser. |
