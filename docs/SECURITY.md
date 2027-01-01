# Security

What Debrief protects, how, and which risks remain. Binding for every change, like [GDPR.md](GDPR.md). Reviewed as a design on 1 January 2027; the finished code needs its own review (see the end).

**Main idea: what isn't there can't be stolen.** No pilot data is stored, tokens live only in memory, and the one powerful secret can be removed after use.

## What is worth protecting

| What | Where | If it leaked |
|---|---|---|
| Operations API secret | `custom/config.php` | **Worst case:** even with `ops:read`, all the airline's pilot data could be read |
| Pilot's access token | PHP memory during one visit | That pilot's data could be read for up to 1 hour |
| Flights and results | PHP memory, then the pilot's browser | One pilot's data |
| Staff session | `var/` and one cookie | Someone could switch Debrief on or off and change its appearance, but not see pilot data |
| Staff pilot IDs | `custom/config.php` | Personal data of staff |
| Airline data, appearance, status, queue | `var/` | Low: nothing personal |

## Rules

### Tokens and secrets

- The access token, refresh token, code and verifier never go into a file, log, error message or URL that Debrief creates. The browser never receives a token.
- The refresh token is valid for 30 days, so drop it at once and never use it. Revoking the client in Orwell stops all its tokens immediately: do this if a leak is suspected.
- Mark every parameter that carries a token, code or secret with `#[\SensitiveParameter]`, and set `zend.exception_ignore_args` to on, so they can't appear in error traces.
- Send `Referrer-Policy: no-referrer`, so the login code can't leak through links.
- Ask only for the permissions the visit needs.
- **Operations API client:** separate for Debrief, only `ops:read`, used only for the airline data download. Recommend revoking it in Orwell after the yearly download; Debrief keeps working with the downloaded data. The console reminds staff while a secret is present.

### Own address

- **Recommend a separate subdomain for every installation.** Browsers treat pages on the same address as one site. At `example.com/debrief/`, a hole in the VA's website or a plugin could read a pilot's results or act as signed-in staff, and neither the origin check nor the cookie path would stop it. The console shows a warning when Debrief isn't at the top of its own address.
- Take our own address from the configured redirect URI, never from the request's `Host` header.

### Private files

- Debrief is one folder, and only `public/` inside it is meant for the web. Best is to point the subdomain to `public/`. Otherwise protect the rest in two independent ways: server rules that send every request to `public/`, and file contents that reveal nothing when opened. Every file in `var/` is a `.php` file that stops before its data. Server rules alone aren't enough, because `.htaccess` has no effect on some servers.
- No folder is both public and writable. Uploaded logos are kept in `var/` and sent by PHP.
- Files from `custom/` reach the browser only through a PHP script with a fixed list, never by a path from the request. Send SVG files with a Content-Security-Policy that blocks scripts.
- Files are readable only by the web server's user where the host allows it, written to a temporary name and then swapped in.
- Keep staff sessions in Debrief's own file, not in PHP's session folder, which other customers of the host might be able to read. Save only a hash of the session ID.
- Read stored data as JSON. Never use `unserialize()`, and never `include` a file that the app writes.

### Requests

- All input is refused unless it has the expected form and length.
- Calls go only to the fixed vAMSYS host, over HTTPS, with certificates checked, without redirects, and with time and size limits.
- Everything from vAMSYS, the settings and staff is escaped on output, including in the summary image.
- Headers: strict Content-Security-Policy, `frame-ancestors 'none'`, `nosniff`, `no-store`, HSTS. HSTS lasts 30 days and doesn't include subdomains, because it affects the whole host name.
- The settings page may not connect anywhere (`connect-src 'none'`), so a typed secret can't be sent.

### Staff

- Staff are recognised by pilot ID, never by name or email.
- **A test ticket works only for staff.** The ticket alone isn't enough, because it could be passed on. After the login, compare the pilot ID with the staff list again, before loading any flights.
- **A staff login needs a one-time login ticket** from the server. Pilot tickets and staff login tickets never work in each other's place.
- Every action checks the session, the request token and the origin on the server.
- Limit staff login attempts for the whole site, because each one uses vAMSYS requests. An attacker could use up this limit and lock staff out, so deleting `var/status.php` on the server must always turn Debrief off.
- Recommend two-factor login on staff members' vAMSYS accounts if vAMSYS offers it: whoever controls the account controls the console.

### Security check

The console runs these checks. Debrief can't be turned on while a critical one fails.

| Check | Critical |
|---|---|
| Private files can't be opened from the web, tested with a real request for a harmless test file in `var/` and `custom/` | Yes |
| HTTPS works, and HTTP leads to it | Yes |
| PHP version still gets security fixes | No, warning |
| PHP doesn't show errors to visitors | Yes |
| Debrief is at the top of its own address, not in a folder of another website | No, warning |
| Settings page removed or switched off | No, warning |
| Operations API secret still present | No, reminder |

### Code and releases

- No runtime dependencies and nothing loaded from other sites, so no third party can change the code.
- Publish checksums with each release.
- Use GitHub's secret scanning with push protection, and private vulnerability reporting.

## Remaining risks

These can't be fully solved in the app, and the VA should know them:

- **The server itself.** Whoever controls the VA's server or hosting account can change the code and see data while it is loading. Keep the hosting account well protected.
- **Tokens can't be cancelled by us.** The API documents show no way to revoke a single token, so a discarded one stays valid until it expires, up to 1 hour. The VA can revoke the whole client in Orwell.
- **Flooding.** Without storing IP addresses, Debrief can't tell one attacker from many visitors. This is easy to do: a simple script can fill the queue, and each place it never uses blocks a turn for 3 minutes. No data is at risk, but pilots can't get in. Turning Debrief off and on empties the queue; the host's protection can block the source.
- **Services in front of the server,** such as Cloudflare, can read the data in transit.
- **The pilot's own device.** Results are visible to anyone looking at the open page.
- **Backups.** The host's backups may contain `custom/` and the secret, another reason to revoke it after use.

## Before release

1. All security tests in TESTING.md pass.
2. A separate security review of the finished code, by someone or a fresh AI session that didn't write it.
3. The live checks in TESTING.md on the kind of hosting VAs will use.

No review can prove that there are no holes. If something is found, fix it, add a test for it, and publish a new release.
