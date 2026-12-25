# 06. Platform Registry

The registry is the single list of platforms Router can open. It lives in `settings\platforms.json` (file 04). The shell builds the Home grid, the strip and navigation from it. Nothing about a platform is hard-coded anywhere else.

## 6.1 Entry fields

| Field | Type | Rule |
|---|---|---|
| id | text | Lowercase letters, digits, hyphen. Unique. Never changes. Example `claude`. |
| name | text | Display name. Example `Claude`. |
| monogram | text | One uppercase letter for the tile. |
| startUrl | text | **Official** https address Router loads first. Must be https. |
| allowedHosts | list | Hosts (and their subdomains) where the page may stay inside Router. Includes the platform's own domain. |
| authHosts | list | Hosts of sign-in or identity providers the platform's login flow needs (for example a single sign-on provider). Pages here may open in the sign-in window (2.9.7). |
| enabled | boolean | Whether it appears on Home. Default true. |
| order | integer | Display order. |
| officialSite | text | Public marketing or home address shown in About. |
| notes | text | Plain English note for the builder, never shown to users. |

## 6.2 Rules

- **6.2.1 Official only.** `startUrl`, `allowedHosts`, `authHosts` and `officialSite` must come from the platform owner's own published web app. No mirrors, resellers, proxies, shortened or look-alike addresses. Ever.
- **6.2.2 Verified before release.** Before each release the builder confirms every entry still loads the platform's real page and that the addresses below are current, because addresses change. Results are recorded in the build log. Entries that fail verification are set `enabled: false` and reported to the owner.
- **6.2.3 Immutable by users in v1.** Users cannot edit addresses in v1 (see future list for custom platforms).
- **6.2.4 No tracking parameters.** `startUrl` carries no referral, affiliate or campaign parameters.
- **6.2.5 Validation at load.** Entry rejected (and logged, E-DATA-004 path) if: not https, id duplicate, host list empty, or the startUrl host is not inside allowedHosts.

## 6.3 Default entries (v1)

The hosts below are the owners' known web app addresses at the time of writing and are **starting values that must be re-verified (6.2.2)**.

| order | id | name | startUrl | allowedHosts (core) |
|---|---|---|---|---|
| 1 | chatgpt | ChatGPT | https://chatgpt.com/ | chatgpt.com, openai.com |
| 2 | claude | Claude | https://claude.ai/ | claude.ai, anthropic.com |
| 3 | gemini | Gemini | https://gemini.google.com/ | gemini.google.com, google.com |
| 4 | deepseek | DeepSeek | https://chat.deepseek.com/ | deepseek.com |
| 5 | grok | Grok | https://grok.com/ | grok.com, x.ai |
| 6 | perplexity | Perplexity | https://www.perplexity.ai/ | perplexity.ai |
| 7 | kimi | Kimi | https://www.kimi.com/ | kimi.com, moonshot.cn |

Optional entries shipped with `enabled: false` in v1 (the owner may switch them on after verification): Le Chat (Mistral), Microsoft Copilot, Meta AI.

`authHosts` values (for example Google, Microsoft, Apple, GitHub identity pages) are determined per platform during verification by observing the platform's own sign-in options, recorded in the build log, and kept to the minimum needed.

## 6.4 Navigation policy (applies to every platform view)

For every navigation or new-window request the guard decides in this order:
1. Host in the platform's `allowedHosts` → stays in the view.
2. Host in the platform's `authHosts` → stays in the view if it is a top-level sign-in navigation or opens in the small sign-in window if requested as a pop-up. The window title shows the real host.
3. Any other http/https host → opens in the user's default browser, toast T-05.
4. Any non-web scheme (file, ftp, custom app schemes) → blocked silently and logged; `mailto:` opens the default mail app.
5. Navigation to an insecure (http) page is refused and logged (E-NET-005 style message).

Decisions log host only (4.6.5).

## 6.5 Sign-in behaviour (4.3)

- **6.5.1** Router loads the platform's real sign-in; it does not create its own login form, prefill fields, capture credentials, or restyle the page.
- **6.5.2** Router identifies itself honestly as the embedded browser engine it is. It does not disguise its identity to a platform or identity provider to slip past a block.
- **6.5.3** If a platform or provider refuses an embedded sign-in, the user sees E-SIGN-001 and the options that remain legitimate: sign in with a method that platform permits embedded (for example email and password if offered), or use that platform in their normal browser. Router offers a button "Open NAME in my browser". Sessions made in the normal browser are not shared into Router.
- **6.5.4** Whether each default platform's sign-in works inside Router is **unknown until tested** on a real laptop. The builder records the result per platform (works / partly / blocked) in the build log and reports it to the owner in plain words. No claim of "works" without a real test.

## 6.6 Disclosure of independence
The shell never uses a platform's logo or brand colours, never claims affiliation, and shows the About notice (file 05 5.7).
