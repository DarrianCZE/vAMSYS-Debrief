# Agent instructions

Debrief is a self-hosted PHP web app that shows a virtual airline pilot their year in review as story slides. Any vAMSYS virtual airline (VA) can host its own branded copy.

## Status

The design is approved and phase 1 (plan) is done. Demo mode (phase 2) is built, including saving and sharing and the map of the year. The setup page and the console settings are approved. Phase 3 (real setup, login, queue, live data, console and airline data download) is built, and the owner is testing it live: the setup and a complete visit with real flights work. The checklist at the end of `docs/TESTING.md` shows what is still open. Phase 4 has started, in the order of `docs/DESIGN.md`, section 11. The "Version" row, updates, going back and the release script are built and tested with a made-up GitHub and throwaway keys. The first release, 0.9.0, was published on 2 January 2027. The first real update in the console, to 0.9.1, worked on the owner's hosting. Since then, 13 pilot titles were added. The slide "You and the airline" and the line with a comparison on five slides are built, approved and tested with live totals, and every VA can switch them on. They are off by default, and the lines come with the slide. The owner hasn't seen them with real flights yet. The check of the vAMSYS API is built, without its page in the console. That page ("Debug tools") and a slide with all activities wait for their design. The prompts for Claude Design are from 2 January 2027, so don't change the files of these designs in `docs/design/` until they are approved. The owner decided on 2 January 2027 to use no tail fins any more. The new "Welcome", "Aircraft" and "Pilot title" are approved and built. For the slide, everything but the banners and the slide itself is built. Choosing featured activities from a list is approved and built. So are a clearer sign that the globe can be turned, and zooming it. The owner has tested the zooming in the live version. Versions 0.10.0, 0.10.1 and 0.11.0 were published on 2 January 2027. Version 0.12.0 is prepared, and the owner adds more changes to it before publishing. These are built: one picture of all slides instead of the PDF and the ZIP file (the owner left its layout to the agent and hasn't looked at it yet), a sign that the console works while Debrief is turned on, and the notes and warnings of skipped versions before an update. Next: fix what the live test shows, complete the tests, then the separate security review. Development follows the phases in `docs/DESIGN.md`, section 11. Note the current phase here as the work moves on.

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

Claude Design makes all visual design, on the owner's design canvas. An agent that can open this canvas works on it directly, as the owner decided on 2 January 2027: put new screens on it, tell the owner, and wait for the approval before building, unless the owner leaves the design to you. Without access, write a prompt as described below. This covers new screens, slides, panels, console rows, messages, emails, icons and animations, and every visible change to an approved design.

- **Something needs a design:** don't put an unapproved one into the app, not even as a placeholder. Without access to the canvas, write a prompt for Claude Design, give it to the owner in one copyable block, and wait. Carry on with work that doesn't depend on it. Collect everything the current phase needs and ask once, not screen by screen.
- **Allowed without a new design,** but tell the owner: fixing something that doesn't match the approved design, adapting an approved design to other screen sizes, accessibility fixes that don't change the look, and reusing an approved element unchanged.
- **An approved design can't be built as drawn, or breaks a rule in our documents:** explain why, and put the problem into the next prompt. Don't change the look yourself.

**The prompt** must work on its own, because Claude Design may start in a new chat and know nothing about the project. Use only made-up data: no secrets, personal data or details of a real VA. Include:

- the repository address, and what to read first: `docs/DESIGN.md`, section 9, and `docs/design/source/` with its README
- what is needed, for whom, and where it appears
- every state: normal, empty, loading, error, very long texts, smallest and largest values
- the exact texts, and which of them can be translated or changed by the VA
- the sizes: phone at 390 × 844, and desktop where it applies
- the limits: Livery style, only the calculated colours, contrast of at least 4.5:1, keyboard and screen reader, reduced motion, no third-party files
- open questions, with your recommendation for each
- what to deliver: screens on the design canvas for the owner's approval first, then the HTML source files in `docs/design/source/`, a picture in `docs/design/`, and an updated README there

**Working together:** commit and push before giving the owner the prompt, so Claude Design sees the current version. Don't change anything in `docs/design/` while a design is open. When the owner says a design is approved, pull, read the new files and build them exactly. Then compare the result with the picture, side by side, and tell the owner about every difference.
