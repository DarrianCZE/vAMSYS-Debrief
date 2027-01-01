# Testing

Automated tests use mock responses only and never contact vAMSYS. They must run with one command, without extra services.

## Automated tests

**Statistics**
- Year boundaries: `31 Dec 23:59:59`, `1 Jan 00:00:00`, and a flight crossing midnight at New Year
- Times with a UTC offset other than zero
- Every status, deleted flights, and flights without `departure_time`
- Null values in every nullable field
- Landing rates of null, 0, positive, -1 and -900
- Ties for airport, month, aircraft type, registration and longest flight
- Main base left out of the top airports; a pilot with one airport only
- Every pilot title, exactly at and just below its limit, and fewer than 5 flights
- Day, night and weekend rules in several time zones, including a clock change; unknown time zone names
- Guess slide with 1, 2 and 3 types
- Activity progress: 404, in progress, completed, unknown status, dated in another year, and a deleted activity
- No flights, 1 flight, 2 flights, 1,500 flights
- Bookings or names missing for some flights, just above and just below the coverage limit

**API client**
- Several pages, an empty page, and stopping at the first flight before the year
- A null `departure_time` in the middle of a page doesn't stop fetching
- A repeated cursor doesn't cause an endless loop
- 400 `invalid_grant`, 400 `invalid_client`, 401, 404, 429, 500, timeout
- HTML with HTTP 200, invalid JSON, unknown extra fields
- Few requests remaining: optional calls are skipped
- No names file: the slides listed in DESIGN.md are skipped

**Names refresh**
- Only the allowed fields are written
- An interrupted or failed refresh leaves the old file unchanged
- Entries that vAMSYS no longer returns are kept
- A visit never starts a refresh or changes the file, and unknown IDs aren't recorded
- The refresh address does nothing without a key or with a wrong one, and never runs twice at once

**Queue**
- With room, the pilot continues without seeing the waiting screen
- Two visitors at exactly the same time never get the same place or exceed the limit
- Order is kept when people in the middle leave
- Waiting tickets expire after 2 minutes, admitted ones after 3; one check a minute keeps a place
- A used, expired, invented or still waiting ticket is refused before vAMSYS is called
- The place is freed after success, an error, a timeout and a refused login
- A low, missing or old remaining value, and a `429` during a visit
- 500 waiting tickets, a damaged file, and a file that can't be written
- The file never contains an IP address, browser details, a name or a pilot ID
- Wording for 0, 1, 2 and 100 pilots ahead; the number never goes up

**Consent**
- Before agreement there is no request to vAMSYS, no ticket, and no `state` or verifier
- The server refuses a missing, old or invented consent version before calling vAMSYS
- "No thanks" loads nothing
- The screen lists exactly the data that the active slides use

**Privacy**
- The response to the browser has no token, email, surname or raw flight list
- The queue file is the only file created or changed during a visit
- No cookies, `localStorage` or IndexedDB; `sessionStorage` is empty after the callback
- Errors and logs contain no code, token or pilot data

**Security**
- Wrong, missing or reused `state` is rejected
- The server refuses other origins, other methods, oversized bodies and any URL or path as input
- HTML in first name, airport name, badge name and configuration text is shown as text
- Security headers are present
- `custom/` and `var/` can't be opened in a browser

**Settings page**
- Values with quotes, backslashes, `<?php`, `?>`, `$`, line breaks and emoji produce a valid file with exactly the same values, and never run as code
- Opening a file and saving it again changes nothing
- Broken, hand-edited and unrelated files are refused with a clear message and are never run
- No network requests are made while filling in the form

**Colours**
- Text contrast is at least 4.5:1 for thousands of random colour pairs
- Difficult pairs: both dark, both pale, two identical colours, black and white, pale primary with dark secondary
- Invalid colour values give a setup error

**Configuration and interface**
- Missing or wrong settings give a clear setup error
- Installation in a subfolder works
- All slides work with the keyboard, with reduced motion and at 320 px width
- Long names and long translations don't break the layout

## Demo pilots

Fictional VA and airports. A frequent flyer, a pilot with 2 flights, one with no flights, one without landing data, and one without a names file.

## Live test checklist (owner only)

- [ ] Log in and check that the consent page shows the right scopes and privacy policy
- [ ] Compare flights, hours and distance with Phoenix and `GET /statistics`
- [ ] Check the top airports, smoothest landing and longest flight by hand
- [ ] Check aircraft types, registrations and activities against the logbook
- [ ] Reload: the app asks for a new login
- [ ] Refuse consent: a friendly message appears
- [ ] Revoke access in vAMSYS, then try again
- [ ] Test with a pilot who has many flights; note the time and number of requests
- [ ] Count requests in the Orwell API log and compare them with the expected requests per visit
- [ ] Open Debrief in many tabs at once and check the queue, also on a phone with the page in the background
- [ ] Test on iPhone, Android and desktop, and save the summary image
- [ ] Answer the unverified list in VAMSYS-API.md and update the documents. Use no real pilot data in the repository
