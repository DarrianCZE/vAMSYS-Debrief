# Agent instructions

Debrief is a self-hosted PHP web app that shows a virtual airline pilot their year in review as story slides. Any vAMSYS virtual airline (VA) can host its own branded copy.

## Status

The design is approved and phase 1 (plan) is done. Demo mode (phase 2) is built and approved. Saving and sharing is built in demo mode and waits for the owner's approval. Next is the look of the setup page. Updates and the landing unit are planned in the documents but not built. Development follows the phases in `docs/DESIGN.md`, section 11. Note the current phase here as the work moves on.

## Read before changing anything

1. `docs/DESIGN.md`: the source of truth for what is built and how
2. `docs/VAMSYS-API.md`: API facts, including what is still unverified
3. `docs/VAMSYS-SETUP.md`: vAMSYS rules the app must respect
4. `docs/GDPR.md`: privacy rules; binding for every change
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
- For a change to the look or a slide, show the owner two or three options in demo mode first. After the choice, update DESIGN.md, the pictures in `docs/design/` and the files in `docs/design/source/`. Say so if it needs more vAMSYS requests or new pilot data, because that affects the queue, the consent text and GDPR.md.
- Move an item out of the *unverified* list only after the owner confirms it from a live test.
