# Agent instructions

Debrief is a self-hosted PHP web app that shows a virtual airline pilot their year in review as story slides. Any vAMSYS virtual airline (VA) can host its own branded copy.

## Status

Phases 1 to 3 (plan, demo mode, real setup, login, queue, live data, console and airline data) are built. Phase 4 (updates and hardening) is nearly done. Development follows `docs/DESIGN.md`, section 11. Note the current phase here as the work moves on.

- **Published:** 0.13.2, on 2 January 2027, with the fixes of the security review. The owner updates a live copy in the console. **Collecting:** 0.13.3, with the colour of the phone's bar while the flights load and whatever the remaining live checks show. Push security fixes only right before a release, because the repository is public and they show the holes.
- **Checked with the owner's real flights** (2 January 2027): "All activities", "You and the airline" and all other numbers. Distance and passengers could only be checked for being plausible, because vAMSYS shows no yearly totals.
- **Owner's decisions to remember:** no tail fins any more (2 January 2027).
- **Open live tests:** the checklist at the end of `docs/TESTING.md`.
- **Security review:** done on 2 January 2027. All findings are fixed in 0.13.2, which is also the oldest safe version (owner's decision). Another session checked the fixes on the same day and found nothing serious.
- **Then:** version 1.0.0. Remove the note about it from `README.md` with that version.

## Read before changing anything

1. `docs/DESIGN.md`: the source of truth for what is built and how
2. `docs/VAMSYS-API.md`: API facts, including what is still unverified
3. `docs/VAMSYS-SETUP.md`: vAMSYS rules the app must respect
4. `docs/GDPR.md`: privacy rules; binding for every change. If a change affects what is loaded, stored or shared, also update `docs/PRIVACY-POLICY.md`, which VAs copy from
5. `docs/SECURITY.md`: security rules; binding for every change
6. `docs/TESTING.md`: what must be tested
7. `docs/RELEASING.md`: how releases are made, and what agents must leave to the owner
8. `docs/vendor/*.json`, if present: the vAMSYS OpenAPI files. They win over our notes on endpoints and fields. They are gitignored and must stay that way.

If a document is wrong or contradicts another, say so and propose a fix. Don't silently work around it.

## Hard rules

- **Never call the live vAMSYS API.** Use mock data. The owner does all live testing.
- **Load nothing before consent,** and never weaken that check.
- **Never store pilot data or tokens,** not even without names: no files, database, cache, logs, PHP sessions, cookies, localStorage or IndexedDB. The only exceptions are in DESIGN.md, section 4.
- **Never put secrets in the repository.** Real settings live in `var/` and `custom/`, which are gitignored.
- **This repository is public.** Never add personal information or details of a real VA, its pilots or staff: no names, email addresses, client IDs, server addresses, logos, colours, routes, registrations or screenshots. This covers code, tests, documents, examples and commit messages. Use fictional VAs, pilots and data.
- **Commits and pushes to this repository are allowed.** Pushing makes everything public, so first check the changes for secrets, personal information and details of a real VA. Never force-push.
- **Releases belong to the owner.** Agents may prepare a release, but never sign, publish, delete or re-tag one. Never ask for, read or handle a private signing key. Tests use throwaway keys and a fake GitHub.
- **Never weaken the updater's checks** or the setup code, and never add a way to skip them, not even for tests.
- **Don't guess API behaviour.** Anything marked *unverified* in VAMSYS-API.md must fail safely.
- **Read-only:** only the endpoints listed in DESIGN.md, section 5, may be called.

## Settings

Settings must survive every change of the version, in both directions.

- **A new setting is always a new entry** in `src/Config/Defaults.php`, with a default that keeps everything as it was. The same goes for every other file in `var/`.
- **Never rename, remove or move an entry, or give it another meaning or type.** If something has to work differently, add a new entry and let the old one be.
- Entries that this version doesn't know are never a mistake and never get lost when something is saved.
- When `VERSION` changes, run `php tests/settings/make.php`. It writes down the settings of this version, and the tests check that every later version still understands them. Never change or delete the file of a released version.

## Code

- PHP 8.3+, `declare(strict_types=1)`, no framework and no Composer runtime dependencies.
- Vanilla JavaScript modules and CSS, no build step, no CDN or other third-party requests.
- Must run on ordinary shared hosting and under any subpath, from one single folder. The file structure is in DESIGN.md, section 12.
- Statistics are pure functions with no network or clock access, so they can be tested.
- Comments explain why, not what.
- Escape all API and configuration text on output.

## Working style

- Work in the phases in DESIGN.md, section 11. Stop where it says to stop.
- Run the tests (`php tests/run.php`) before saying something works, and show the result, including skipped tests.
- Update the documents in the same change as the behaviour they describe.
- **You build the design, but don't make it.** See "Visual design" below.
- If a change needs more vAMSYS requests or new pilot data, say so, because that affects the queue, the consent text and GDPR.md.
- Move an item out of the *unverified* list only after the owner confirms it from a live test.

## Visual design

The owner approves all visual design. Agents make it themselves, directly on the owner's design canvas (owner's decision of 2 January 2027). This covers new screens, slides, panels, console rows, messages, emails, icons and animations, and every visible change to an approved design.

- **Something needs a design:** put it on the canvas, tell the owner, and wait for the approval before building it into the app, not even as a placeholder. Carry on with work that doesn't depend on it. For something new, show two or three different ideas first, and then the chosen one in every state.
- **Not needed** when the owner leaves the design to you, or says exactly what to change. Still show the result.
- **Allowed without a new design,** but tell the owner: fixing something that doesn't match the approved design, adapting an approved design to other screen sizes, accessibility fixes that don't change the look, and reusing an approved element unchanged.
- **An approved design can't be built as drawn, or breaks a rule in our documents:** explain why, and correct it on the canvas first. Don't change the look only in the app.

**Every design** follows `docs/DESIGN.md`, section 9, and `docs/design/source/` with its README. Use only made-up data: no secrets, personal data or details of a real VA. It needs:

- every state: normal, empty, loading, error, very long texts, smallest and largest values
- the exact texts, and which of them can be translated or changed by the VA
- the sizes: phone at 390 × 844, and desktop where it applies
- the limits: Livery style, only the calculated colours, contrast of at least 4.5:1, keyboard and screen reader, reduced motion, no third-party files, no tail fins
- open questions, with your recommendation for each

**On the canvas:** the owner's chats can change it, too, so read it again before every change, and never move or delete boards that aren't yours. Its address isn't in this repository, because the canvas is private.

**After the approval:** put the HTML source files into `docs/design/source/`, a picture into `docs/design/`, and update the README there. Build it exactly, compare the result with the picture, side by side, and tell the owner about every difference.

**Without access to the canvas,** write a prompt for Claude Design instead, in one copyable block for the owner. It must work on its own: include the address of this repository, what to read first, what is needed and where it appears, and everything from the lists above. Commit and push before, and don't change the files of that design until it is approved.
