# Testing

Automated tests use mock responses only and never contact vAMSYS. They must run with one command, `php tests/run.php`, without extra services. Tests that can't run on a computer, for example without Node, a browser or PHP's `gd` extension, are listed as skipped, never as passed.

## Automated tests

**Statistics**
- Year boundaries: `31 Dec 23:59:59`, `1 Jan 00:00:00`, and a flight crossing midnight at New Year
- Times with a UTC offset other than zero
- Every status, deleted flights, and flights without `departure_time`
- A transfer PIREP with hundreds of hours doesn't count; neither do a missing airport or a flight of more than 24 hours; exactly 24 hours counts
- Types `scheduled`, `regular` and `claim` count, and so does an unknown type; `transfer` and `invite` don't
- Null values in every nullable field
- Landing rates of null, 0, positive, -1 and -900; the VA's limit in feet per minute and in G, exactly at it and just above; G chosen but not sent
- Ties for airport, month, aircraft type, registration and longest flight
- Main base left out of the top airports; a pilot with one airport only
- Every pilot title, exactly at and just below its limit, and fewer than 5 flights
- Day, night and weekend rules in several time zones, including a clock change; unknown time zone names
- Guess slide with 1, 2 and 3 types
- Activity progress: 404, in progress, completed, unknown status, dated in another year, and a deleted activity
- No flights, 1 flight, 2 flights, 1,500 flights
- Bookings or names missing for some flights, just above and just below the coverage limit

**API client**
- Several pages, an empty page, and stopping at the first PIREP created more than 2 days before the year
- A claim filed in the new year for a flight in the old year is found
- A null `created_at` in the middle of a page doesn't stop fetching; a repeated PIREP counts once
- Bookings stop when all needed IDs are found or passed, and aren't requested at all while their slides are off
- Every request has our `User-Agent`, which contains nothing about the VA
- A visit never uses more than 60 requests or 90 seconds, and stops when the pilot closes the page
- Page sizes of 15 and 100, also when vAMSYS returns fewer than requested
- A repeated cursor doesn't cause an endless loop
- 400 `invalid_grant`, 400 `invalid_client`, 401, 403 `no_pilot`, 403 `account_banned`, 404, 429, 500, timeout
- HTML with HTTP 200, invalid JSON, unknown extra fields
- Few requests remaining: optional calls are skipped
- No names file: the slides listed in DESIGN.md are skipped

**Names refresh**
- Only the allowed fields are written
- An interrupted or failed refresh leaves the old file unchanged
- Entries that vAMSYS no longer returns are kept
- A visit never starts a refresh or changes the file, and unknown IDs aren't recorded
- It can't be started without a staff session or the command line, and never runs twice at once
- Each step requests its own token, and no token is written to a file; a refused `ops:read` stops it
- Everything else works after the Operations API secret is removed

**Opening times**
- Off without a status file, and with a damaged one
- Off overrules dates that would be open; on before, during and after the dates
- Turning it off stops a visit before its next vAMSYS call, ends the queue and refuses old tickets
- The server refuses pilots' tickets, logins and loading while off or closed, also when called directly
- Opening and closing exactly on time, in several time zones
- Dates in different calendar years are refused; the year shown is right on 31 December and 1 January, also for a VA at UTC+13 and UTC−10
- Deleting the status file turns Debrief off
- Reaching the closing date while pilots are waiting, loading and watching

**Staff console**
- Someone not on the list, an empty list, and a removed staff member with an open session
- A pilot login or ticket can't be used for a staff login, or the other way round; a staff login works while Debrief is off
- The staff login calls only `/oauth/token` and `/profile`; a banned staff member is refused
- Every action without a session, with an expired one, and with a missing or wrong request token
- A test ticket used by someone who isn't staff is refused before any flights are loaded
- A test ticket works while Debrief is off, works once, for 10 minutes, and only loads the person's own flights
- No page or response contains technical settings, secrets or pilot data
- Logo uploads: PHP code renamed to `.png`, an SVG, an image with code hidden in it, a damaged file, and one that is too large or has huge dimensions
- HTML in the VA name is shown as text everywhere, including the consent text and the summary image
- No logo, one logo and two logos, on light and dark areas
- Debrief can't be turned on without a VA name
- The download continues after an interruption, and only airports, fleets and aircraft are requested

**Queue**
- With room, the pilot continues without seeing the waiting screen
- Two visitors at exactly the same time never get the same place or exceed the limit
- Order is kept when people in the middle leave
- Waiting tickets expire after 2 minutes, admitted ones after 3, loading ones after 2; one check a minute keeps a place
- The time until the next check is 5, 15 or 30 seconds, depending on the place
- A used, expired, invented or still waiting ticket is refused before vAMSYS is called
- The place is freed after success, an error, a timeout and a refused login
- A low, missing or old remaining value, and a `429` during a visit
- 200 waiting tickets, another limit in the settings, a damaged file, and a file that can't be written
- The file never contains an IP address, browser details, a name or a pilot ID
- Wording for 0, 1, 2 and 100 pilots ahead; the number never goes up

**Consent**
- Before agreement there is no request to vAMSYS, no ticket, and no `state` or verifier
- The server refuses a missing, old or invented consent version before calling vAMSYS
- "No thanks" loads nothing
- The screen lists exactly the data that the active slides use

**Privacy**
- The response to the browser has no token, email, surname or raw flight list
- For pilots, the queue file is the only file created or changed during a visit, apart from the archive of consent texts the first time a new text is shown
- No cookies for pilots, no `localStorage` or IndexedDB; `sessionStorage` is empty after the callback
- Errors and logs contain no code, token or pilot data

**Security**
- Wrong, missing or reused `state` is rejected
- The server refuses other origins, other methods, oversized bodies and any URL or path as input
- HTML in first name, airport name, badge name and configuration text is shown as text
- Security headers are present
- Force errors at every step of a visit, and search all output, logs and files for the token, code, verifier and secret
- Every file in `var/`, `custom/`, `src/`, `slides/` and `lang/` reveals nothing when opened directly, even without server rules
- Files from `custom/` can't be requested by path, only from the fixed list; an SVG logo opened directly can't run scripts
- A changed or damaged file in `var/` never runs as code
- Each security check in the console fails when its problem is created on purpose, and critical ones block turning Debrief on
- `custom/` and `var/` can't be opened in a browser

**Settings page**
- Values with quotes, backslashes, `<?php`, `?>`, `$`, line breaks and emoji produce a valid file with exactly the same values, and never run as code
- Opening a file and saving it again changes nothing
- Broken, hand-edited and unrelated files are refused with a clear message and are never run
- No network requests are made while filling in the form

**Colours**
- Text contrast is at least 4.5:1 for thousands of random colour pairs
- Difficult pairs: both dark, both pale, two identical colours, black and white, pale primary with dark secondary
- Every accepted hex and RGB form gives the same colour; `256`, negative numbers, decimals, two or four numbers, names and transparency are refused
- Invalid colour values are refused in the console, and a damaged appearance file falls back to the defaults

**Configuration and interface**
- Missing or wrong settings give a clear setup error
- Installation works with the address pointing to `public/`, to the Debrief folder, and in a subfolder
- Two neighbouring slides never have the same background, whichever slides are skipped
- All slides work with the keyboard, with reduced motion and at 320 px width
- Long names and long translations don't break the layout

## Demo pilots

Fictional VA and airports. A frequent flyer, a pilot with 2 flights, one with no flights, one without landing data, and one without a names file.

## Live test checklist (owner only)

- [ ] Before anything else: the privacy policy is updated and online, as described in GDPR.md
- [ ] Run the security check, and try to open the private files in a browser yourself
- [ ] Log in to the console with a staff and a non-staff account
- [ ] With the switch off, test as staff, and check that a normal pilot sees only the closed screen
- [ ] Turn it off while another person is in the queue or loading
- [ ] Log in and check that the consent page shows the right scopes and privacy policy
- [ ] Compare flights, hours and distance with Phoenix and `GET /statistics`
- [ ] Check the top airports, smoothest landing and longest flight by hand
- [ ] Check aircraft types, registrations and activities against the logbook
- [ ] Reload: the app asks for a new login
- [ ] Refuse consent: a friendly message appears
- [ ] Revoke access in vAMSYS, then try again
- [ ] Test with a pilot who has many flights; note the time and number of requests
- [x] Ask for 100 flights per page and note how many come back (100, on 1 January 2027)
- [ ] Test with a pilot whose hours were transferred from another VA
- [ ] Count requests in the Orwell API log and compare them with the expected requests per visit
- [ ] Open Debrief in many tabs at once and check the queue, also on a phone with the page in the background
- [ ] Test on iPhone, Android and desktop, and save the summary image
- [ ] Answer the unverified list in VAMSYS-API.md and update the documents. Use no real pilot data in the repository
