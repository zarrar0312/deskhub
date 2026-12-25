# 03. Profiles and Sessions

## 3.1 Purpose
Several people (for example two brothers) share one laptop and one Router installation. Each person has their own logins on every platform. Opening Router as "User 1" shows only User 1's signed-in accounts; opening it as "User 2" shows User 2's. Like profiles on a streaming service, but fully offline.

## 3.2 Definitions
- **Profile**: a named local identity.
- **Session data**: the cookies, local storage, cache and sign-in state a profile accumulates while using platforms.
- **Isolation**: one profile can never read, use or affect another profile's session data.

## 3.3 Profile properties

| Field | Type | Rule |
|---|---|---|
| id | text | Generated once, never shown, never changes. Format `p_` plus 8 lowercase letters/digits. |
| displayName | text | 1 to 24 characters, any letters, digits, spaces, hyphen. Must be unique among profiles (case-insensitive). Default for first profile: "Me". |
| initial | text | First letter of displayName, uppercase, used in the circle avatar. |
| folderName | text | `profile-<n>-<slug>`, for example `profile-1-me`. Created once; renaming a profile changes displayName only. |
| createdAt | time | Local ISO timestamp. |
| lastUsedAt | time | Updated on each profile selection. |
| openPlatforms | list | Platform ids that were open at last quit (used only if `startup.reopenPlatforms` is on). |
| zoomLevels | map | Per-platform zoom. |

## 3.4 Rules

- **3.4.1 Count.** Minimum 1, maximum 8 profiles.
- **3.4.2 First run.** Creates the profile "Me" automatically and goes straight to Home. A short one-line hint appears once on Home: "Add more profiles in Settings if others use this laptop." Dismissed forever after one click.
- **3.4.3 Creating.** Settings > Profiles > Add profile: asks only for a name. Result: a new empty profile; no logins.
- **3.4.4 Renaming.** Allowed any time. Does not touch session data.
- **3.4.5 Deleting.** Not allowed for the last remaining profile. Requires dialog D-01. On confirm: all views of that profile closed, its session data and its folder removed, entry removed from the list. If it was the current profile, the app switches to the profile used most recently.
- **3.4.6 Switching.** See file 02 section 2.7. After a switch the new profile starts at Home with no platforms open (unless reopen setting is on, in which case its platform pills appear as sleeping, not loaded).
- **3.4.7 Sign-in.** On a profile's first open of a platform, the platform shows its own sign-in. Router never stores, reads, autofills or transmits passwords. The platform's own page handles the sign-in and Router merely retains the resulting session data inside that profile's isolated storage.
- **3.4.8 Staying signed in.** Session data persists across restarts until the platform expires it or the user clears it.
- **3.4.9 Clearing.** Settings > Data > "Clear saved logins" for the selected profile (dialog D-02). Removes only that profile's session data.

## 3.5 Isolation requirement

- **3.5.1** Each profile has exactly one isolated session store, used by every platform view opened under that profile.
- **3.5.2** Two profiles open on the same platform must not share cookies, storage or cache.
- **3.5.3** Only one profile is active at a time. Switching closes all views of the old profile before any view of the new one opens.
- **3.5.4** The isolation is acceptance-tested (file 08, tests A-P1 to A-P5). If the chosen technology cannot isolate reliably, the builder must stop and report, and not ship profiles as working.

## 3.6 Honest limits (must also be stated in the app's About text)

Profiles keep logins separate for convenience. They are **not a security lock**. Anyone who can use the same Windows user account can open any profile. v1 has no profile password. A future version may add an optional profile lock (file 08 future list).

## 3.7 Sign-in limits
Some platforms or their identity providers refuse sign-in inside embedded windows. Router does not work around this by disguising itself. See E-SIGN-001 in file 07 for what the user sees and can do.
