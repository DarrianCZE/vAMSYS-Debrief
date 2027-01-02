# Security

What Debrief protects, how, and which risks remain. Binding for every change, like [GDPR.md](GDPR.md). The end says how it was reviewed.

**Main idea: what isn't there can't be stolen.** Nothing about a pilot's flying is stored, tokens live only in memory, and the one powerful secret can be removed after use.

## What is worth protecting

| What | Where | If it leaked |
|---|---|---|
| Keys for signing releases | Only on the project owner's computer, never on a server or on GitHub | **Worst case for everyone:** together with the GitHub account, someone could send their own code to every VA that updates |
| Operations API secret | `var/secret.php`, or `custom/config.php` if the VA uses it | **Worst case for one VA:** even with `ops:read`, all the airline's pilot data could be read |
| Setup code | `var/setup-code.php` for up to 24 hours | Someone could set up a new installation as their own. With a staff login too, they could redirect logins |
| Pilot's access token | PHP memory during one visit | That pilot's data could be read for up to 1 hour |
| Flights and results | PHP memory, then the pilot's browser | One pilot's data |
| Staff session | `var/` and one cookie | Someone could switch Debrief on or off, change its appearance and harmless settings, replace the secret or install a signed release, but not see pilot data, the secret or add themselves as staff |
| Staff pilot IDs | `var/settings.php`, or `custom/config.php` | Personal data of staff |
| Airline data, totals of the airline, appearance, status, queue | `var/` | Low: nothing personal |

## Rules

### Tokens and secrets

- The access token, refresh token, code and verifier never go into a file, log, error message or URL that Debrief creates. The browser never receives a token.
- The refresh token is valid for 30 days, so drop it at once and never use it. Revoking the client in Orwell stops all its tokens immediately: do this if a leak is suspected.
- Mark every parameter that carries a token, code or secret with `#[\SensitiveParameter]`, and set `zend.exception_ignore_args` to on, so they can't appear in error traces.
- Send `Referrer-Policy: no-referrer`, so the login code can't leak through links.
- Ask only for the permissions the visit needs.
- **Operations API client:** separate for Debrief, only `ops:read`, used only for the airline data download and its test. The owner's check `tools/airline-check.php` asks for it on their own computer and saves it nowhere. After a download, the console offers to remove the secret and reminds staff to revoke the client in Orwell. Debrief keeps working with the downloaded data.
- **Its token could read every pilot's data, so the code limits it.** `Address.php` has the complete list of paths Debrief may ask vAMSYS for. Of the Operations API, these are airports, fleets, aircraft, two airline-wide totals (`/statistics/airline` and `/statistics/general`), and the seven separate lists of activities. The general list stays blocked, because it also has the personal rosters that pilots make for themselves. So do registrations and logbooks of activities, because they name pilots. Everything else is refused before it is sent. Never add a path that returns single pilots, PIREPs or bookings.
- **The report of the API check leaves the installation,** so it must never contain a value from an answer. Only names of fields that we know (`src/Check/Fields.php`), types, numbers of entries, and the two servers of pictures that every airline uses are written. Any other name of a field or server could be the name or ID of somebody, or say which airline this is, so it is only counted. The text of an error from vAMSYS is never shown.
- **One exception in that report: words in fields that have a fixed list of them,** such as a status or the kind of an activity (`Expected::WORDS`). A word that we don't know is shown, because finding new ones is what the check is for. So never add a field there in which somebody can write freely.
- **The secret can be written but never read back.** It is in its own file, which a pilot's visit never opens. Pages show only when it was saved. It isn't encrypted, because the key would have to be on the same server and would protect nothing.

### Own address

- **Recommend a separate subdomain for every installation.** Browsers treat pages on the same address as one site. At `example.com/debrief/`, a hole in the VA's website or a plugin could read a pilot's results or act as signed-in staff, and neither the origin check nor the cookie path would stop it. The console shows a warning when Debrief isn't at the top of its own address.
- Take our own address from the configured redirect URI, never from the request's `Host` header.
- **Only one address for each installation.** Where the web server points to the whole folder, pages can also be opened under `public/`. Apache even leads there by itself if somebody leaves out the last slash, as in `/staff`. The start page and the console then lead to the configured address.

### Private files

- Debrief is one folder, and only `public/` inside it is meant for the web. Best is to point the subdomain to `public/`. Otherwise protect the rest in two independent ways: server rules that send every request to `public/`, and file contents that reveal nothing when opened. Every file in `var/` is a `.php` file that stops before its data. Server rules alone aren't enough, because `.htaccess` has no effect on some servers.
- **The page of a version can't be opened on its own.** Files in `app/` stop at once unless `public/start.php` started them.
- **Banners of activities come from another server, so they aren't trusted.** Only addresses on `cdn.vamsys.xyz` are asked, over HTTPS, with checked certificates, without redirects or a token, and with limits for time, bytes and pixels. Like a logo, each is drawn again before it is kept, in `var/`.
- No folder is both public and writable **in normal operation.** Uploaded logos are kept in `var/` and sent by PHP. The only exception is the updater, described below.
- **The picture for links is drawn by a staff member's browser,** so the server doesn't trust it: only a PNG of exactly 2400 × 1260 pixels and at most 1 MB is taken, only for the current look, and it is drawn again before it is kept in `var/`.
- Files from `custom/` reach the browser only through a PHP script with a fixed list, never by a path from the request. Send SVG files with a Content-Security-Policy that blocks scripts.
- Files are readable only by the web server's user where the host allows it, from the moment they exist. They are written to a temporary name and then swapped in. The only exception is the setup code: if PHP and the owner's FTP login are different users, the owner couldn't open it, so others on the server may read it. On such hosts, all customers share PHP's user anyway.
- Keep staff sessions in Debrief's own file, not in PHP's session folder, which other customers of the host might be able to read. Save only a hash of the session ID.
- Read stored data as JSON. Never use `unserialize()`, and never `include` a file that the app wrote. The only exception is a signed release, described below.

### Requests

- All input is refused unless it has the expected form and length.
- Calls go only to the fixed vAMSYS host, over HTTPS, with certificates checked, without redirects, and with time and size limits.
- Everything from vAMSYS, the settings and staff is escaped on output, including in the summary image.
- Headers: strict Content-Security-Policy, `frame-ancestors 'none'`, `nosniff`, `no-store`, HSTS. HSTS lasts 30 days and doesn't include subdomains, because it affects the whole host name.
- The setup page and the console send secrets only to our own server, over HTTPS, in the request body, and only when someone saves them.

### Setup

- The setup page does nothing without the setup code: 160 random bits that only someone with access to the server's files can read. The code is created only after a check has shown that private files can't be opened from the web. A wrong code never creates one.
- **Anybody may start that check, but a stranger's result counts for nothing else.** The owner needs it before they have a code. So it is kept apart (`checks-visitor`) and is good only for writing the setup code. The security check of the console and the setup believe only somebody with a session and its request token. An answer to a question that nobody asked changes nothing. All visitors share one test file for at least five minutes, so many questions of strangers never fill the disk, and never keep staff or an owner without a login from checking. Where the server can't ask itself, the browser answers. There, a stranger could claim that the files are closed. Then a code is written too early, but its file still shows nothing when it is opened from the web.
- It works once and for 24 hours, and is compared in constant time. Too many wrong attempts slow down the guessing, but can't lock the owner out.
- Damaged, missing or deleted settings never open the setup again. Only someone with access to the server's files can start over.
- The check of our own address connects only to the server's own IP address, however the address in the request is written, so a stranger can't make the server call other sites. After the setup, it asks only for the address in the settings. Before that, it leaves addresses with a port to the browser.
- Settings that decide who gets in and where logins go need the staff login **and** a new setup code: client ID, redirect URI, privacy policy link, staff list, consent texts and the updater switch.

### Updates

This feature replaces code on the server, so it is the most sensitive part of the app.

**The exception.** Two rules above have exactly one exception: the updater may write program files into `app/` and `public/`, and the app may run them. It applies only if all of this is true:

1. A staff member started it in the console and confirmed it, with a valid session, request token and origin.
2. Debrief is off, and no other update is running.
3. The signed information has a valid Ed25519 signature from one of the two public keys in the app, the main key or the spare.
4. The signature covers the version, the SHA-256 and size of the ZIP, the minimum PHP version, the oldest safe version, and the warnings for staff, also those of earlier versions. The signed version is the one that was offered.
5. The ZIP matches the signed SHA-256, and every file matches the list inside it.

Each check happens before the next step, and nothing is unpacked before 3 to 5 are done. If one fails, or PHP's sodium or zip extension is missing, the updater refuses. There is no switch, setting or hidden way to skip a check.

**Also:**

- The repository's address is fixed in the code. Only HTTPS with checked certificates, redirects only to a fixed list of GitHub hosts, and limits for time and size.
- When unpacking, refuse absolute paths, `..`, links, files that aren't on the list, and contents that are too large. Never write to `custom/`, and in `var/` only to the updater's own files.
- Never go below the highest "oldest safe version" this installation has seen, so nobody can bring back a known hole.
- Only a version that the console offered can be installed: the newest one, or the latest earlier safe one if the installed version was withdrawn.
- While a new version is tested, the staff address also answers from the version before (`?previous`). This needs the same session and request token, ends with the update, and only the updater can start it.
- The copy of the secret made before an update is deleted as soon as the update ends.
- Never ask a VA to loosen file permissions. If the app can't change its own files, the VA installs the ZIP by hand.
- A VA can switch the updater off. Switching it on again needs a setup code.
- Agents and GitHub Actions never see a private key. Tests use throwaway keys.

### Staff

- Staff are recognised by pilot ID, never by name or email.
- **A test ticket works only for staff.** The ticket alone isn't enough, because it could be passed on. After the login, compare the pilot ID with the staff list again, before loading any flights.
- **A staff login needs a one-time login ticket** from the server. Pilot tickets and staff login tickets never work in each other's place.
- **The check under "Debug tools" needs a session and a ticket of its own.** After the login, the start page passes the code to the console through `sessionStorage`, because only the console has the request token. The console deletes it before it does anything else. The code works once, for 60 seconds, and only together with the verifier and the ticket.
- Every action checks the session, the request token and the origin on the server.
- Limit staff login attempts for the whole site, because each one uses vAMSYS requests. An attacker could use up this limit and lock staff out, so deleting `var/status.php` on the server must always turn Debrief off.
- Recommend two-factor login on staff members' vAMSYS accounts if vAMSYS offers it: whoever controls the account controls the console.

### Security check

The console runs these checks. Debrief can't be turned on while a critical one fails.

| Check | Critical |
|---|---|
| Private files can't be opened from the web, tested with a real request for a harmless test file in `var/`. `custom/` is in the same place, so an address that doesn't reach one doesn't reach the other | Yes |
| HTTPS works, and HTTP leads to it | Yes |
| PHP version still gets security fixes | No, warning |
| PHP doesn't show errors to visitors | Yes |
| Debrief is at the top of its own address, not in a folder of another website | No, warning |
| The setup page is closed after the setup, tested with a real request | Yes |
| Installed version is up to date and not withdrawn | No, warning. Shown in the "Version" row and the band, not with the other checks. A withdrawn version also asks before Debrief is turned on |
| PHP's sodium and zip extensions are there, so updates can be checked and unpacked | No, warning |
| Operations API secret still present | No, reminder |

### Code and releases

- No runtime dependencies and nothing loaded from other sites, so no third party can change the code.
- Every release is signed, as described in [RELEASING.md](RELEASING.md).
- Use GitHub's secret scanning with push protection, and private vulnerability reporting.

## Remaining risks

These can't be fully solved in the app, and the VA should know them:

- **The server itself.** Whoever controls the VA's server or hosting account can change the code and see data while it is loading. Keep the hosting account well protected.
- **Tokens can't be cancelled by us.** The API documents show no way to revoke a single token, so a discarded one stays valid until it expires, up to 1 hour. The VA can revoke the whole client in Orwell.
- **Flooding.** Without storing IP addresses, Debrief can't tell one attacker from many visitors. This is easy to do: a simple script can fill the queue, and each place it never uses blocks a turn for 3 minutes. No data is at risk, but pilots can't get in. Turning Debrief off and on empties the queue; the host's protection can block the source.
- **Services in front of the server,** such as Cloudflare, can read the data in transit.
- **The pilot's own device.** Results are visible to anyone looking at the open page.
- **The updater.** A host where the app can change its own files also lets a future hole in the app do so. Many shared hosts work like this anyway, with or without an updater. Someone with both the signing key and the GitHub account could send code to every VA that installs the update. Someone with only the GitHub account can't: they could hide new releases or make a version look withdrawn, but the console never installs something unsigned or unsafe.
- **Installing by hand.** Nothing checks a ZIP that somebody uploads themselves, for the first installation, on a host where Debrief can't change its own files, or for a repair. Someone with the GitHub account could put a changed file there, and the SHA-256 on the same page would fit it. So update in the console wherever it works. The GitHub account needs two-factor login, and published releases can't be changed (RELEASING.md).
- **The setup code is only as safe as the server's files.** Whoever can read them can take over the installation, but could also simply change the code.
- **Staff can change texts and links.** A stolen staff account could put a misleading text or link into Debrief. Consent texts are excluded, and links must be HTTPS.
- **Shared pictures.** Pictures can be edited, so a Debrief is never proof of anything, such as hours, rank or a smooth landing.
- **Backups.** The host's backups may contain the settings and the secret, another reason to revoke it after use. The updater's own backup is protected like the original and deleted after the next successful update.

## Reviews

- **1 January 2027:** the design.
- **2 January 2027:** the finished code, by an AI session that hadn't written it. All problems it found are fixed in 0.13.2, each with a test.
- **The same day:** those fixes, by another session. It found nothing serious, and its three small findings are fixed in 0.13.2, too.

**What no review could check:** the real vAMSYS, and whether new files are private from the very first moment on real Linux. On the owner's host, the finished files are readable only for the owner of the hosting account.

**Before every release with a change to login, tokens, setup, staff, storage or the updater,** somebody who didn't write it reviews the code, and all security tests in [TESTING.md](TESTING.md) pass ([RELEASING.md](RELEASING.md#before-every-release)).

No review can prove that there are no holes. If something is found, fix it, add a test for it, and publish a new release.
