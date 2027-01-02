# Testing

Automated tests use mock responses only and never contact vAMSYS. They must run with one command, `php tests/run.php`, without extra services. For complete visits, `tests/fake-vamsys.php` plays vAMSYS on this computer. The real address is fixed in the code, so the tests change it in their own temporary copy of the app. `php tests/run.php php` runs only the quick PHP tests. What goes wrong on a server is in `tests/php/trouble.php` and `tests/browser/trouble.test.mjs`. Tests that can't run on a computer, for example without Node, a browser or PHP's `gd` extension, are listed as skipped, never as passed.

## Automated tests

**Statistics**
- Year boundaries: `31 Dec 23:59:59`, `1 Jan 00:00:00`, and a flight crossing midnight at New Year
- Times with a UTC offset other than zero
- Every status, deleted flights, and flights without `departure_time`
- A transfer PIREP with hundreds of hours doesn't count; neither do a missing airport or a flight of more than 24 hours; exactly 24 hours counts
- Types `scheduled`, `regular` and `claim` count, and so does an unknown type; `transfer` and `invite` don't
- Null values in every nullable field
- Landing rates of null, 0, positive, -1 and -900; the VA's limit in feet per minute: just below, exactly at and just above it, and 0. Written as -50 and as 50, it means the same
- Ties for airport, month, aircraft type, registration and longest flight
- Main base left out of the top airports; a pilot with one airport only
- Every pilot title, exactly at and just below its limit, and fewer than 5 flights. Each rule is tested alone, so that no other can hide it
- The standard order of the titles, pilots who fit several rules, and rules whose data is missing
- Title numbers are rounded down and say the same as the other slides
- Day, night and weekend rules in several time zones, including a clock change; unknown time zone names
- Guess slide with 1, 2 and 3 types. A wrong answer is red, but not with similar VA colours, and its text stays readable
- Featured activities: answered by the flights, asked only where they can't be, and left out if an answer is missing
- Activity progress: 404, in progress, completed in every spelling, unknown status, dated in another year, and a deleted activity
- No flights, 1 flight, 2 flights, 1,500 flights
- Three flights with every type and month only once: no "Aircraft" and no "Busiest month". Both are there as soon as one type or month has 2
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

**Figures of the airline and the comparison**
- Every limit exactly and just below it: 10 landings, the coverage limit, 5% softer, 1 in 200, 20 pilots, 500 accepted PIREPs and 20% of them
- A softer and a harder pilot, equal values, and an average of 0, positive or missing; landings that the VA leaves out still count here
- Another year, another or unclear period, a failed or refused request, and older files without the figures: the comparison is skipped, and the names are still downloaded
- The download makes exactly 2 more requests, and a visit none
- Only the listed fields are saved, and never the number of pilots
- No other path of the Operations API can be asked, also not by mistake
- Without the slide "You and the airline", which is off by default, an update changes neither a pilot's story nor the consent text. Files of the airline's figures from older versions still work, and the console suggests a new download
- Flight time, distance, passengers, cargo and the longest flight: exactly at each limit and just below it, missing totals, and bookings that are only partly known
- The consent text names exactly what the slides in use compare
- The lines are there only while the slide "You and the airline" is on: in the story, the consent text and the live preview of the console. A slide that doesn't say that it compares never gets the airline's totals
- Flight time is compared as credited time; a missing or strange one counts as 0
- The pilot's hours are credited time. A missing or strange one is replaced with the flight time, and so are all if the airline credits nothing
- The field has exactly as many aircraft as the sentence says, from 2 to 200, and none covers another or the text
- The line covers nothing and is never cut off, with very long names and texts, in every size, and in saved pictures. Without it, the slide is as before
- First the digits, then the aircraft; nothing moves with reduced motion
- The owner's check shows only the airline's figures, and never the secret or token

**All activities**
- Dates, leeway, airports in both forms, legs that open later, networks, fleets, single aircraft, landing rate and distance: just inside and just outside
- Where a flight can't answer a condition, or it can't be read, vAMSYS is asked, but only if everything else fits, and never more than 10 times. If some couldn't be asked, the number says so
- A large airline: the download waits for free requests, starts the lists again, and gives up after a few tries without losing the names
- Registrations are needed where the activity asks for one; personal rosters only with a flown leg
- Several pages, an endless list, and a list that fails: older activities stay, and never a part as the whole
- The general list with the personal rosters of other pilots is never downloaded, neither for the airline data nor by the check of the API
- Every state of the design on a phone, a small phone, a phone on its side and a desktop: nothing is cut off, and at least 85% of a banner is seen, or all of it beside the name
- Banners: only from the picture server, without a token; wrong, broken and huge files, and a file that hides something; known ones aren't loaded again and old ones go; an interrupted download continues
- A visit loads no banner, and the browser asks only our own server

**Check of the vAMSYS API**
- A missing field, another type, a new field and a new word are found, and reported once; a small or empty sample is no change
- The report and the saved shape never contain a value, a name, an ID, the secret, a token or the text of an error. That includes names and IDs in the place of a field name, names of servers that could say which airline it is, and names that an older version saved
- Calls that fail are in the report, and the others go on
- The fields Debrief needs are compared with the files in `docs/vendor/`. Without these files, the test is listed as skipped
- Registrations and logbooks, which name pilots, can't be asked for
- If other tools have used up the requests, no problem is reported and nothing is remembered
- In the console: the whole check with both logins, each step skipped, no secret, a refused one, a refused login, somebody else's account, a busy vAMSYS, and Debrief on. Somebody who isn't on the staff list has only their profile read
- Nothing stays in `sessionStorage`, each part needs at most 20 requests, and "back" leads to the overview

**Links in other apps**
- Title, text and whole addresses, with and without a picture; the VA name is text; nothing without a name
- The picture is drawn again after a change of the look, and an old one is never shown
- A wrong key, another size and a file that is no picture are refused

**The bars of the browser**
- On a phone, they have the colour of the first row of pixels on every slide, screen, and page of the console and the setup, in several colour pairs; around the card on a large screen, they are grey
- By hand, because only a real phone shows it: Safari and Brave on iOS, Chrome and Firefox on Android

**Welcome, Aircraft and Pilot title**
- The drawing reaches the bottom and side edges and never covers text, with the shortest and longest texts, on phones, low windows, large screens, and in saved pictures
- Each registration has its type code, on the slide and for screen readers. Aircraft without a code stay level with the others
- Without registrations, there is one aircraft and no second heading

**Aircraft, focus frame and tab title**
- Nose, middle and tail of each aircraft are on its line or band, on phones, low windows, large screens, and in saved pictures
- Headings that get the focus show no frame, and controls do
- The tab has the VA's name once, also if the page title contains it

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
- The download continues after an interruption, and only airports, fleets and aircraft are requested. Of each airport, only the listed fields are kept

**Queue**
- With room, the pilot continues without seeing the waiting screen
- Two visitors at exactly the same time never get the same place or exceed the limit
- Order is kept when people in the middle leave
- Waiting tickets expire after 2 minutes, admitted ones after 3, loading ones after 2; one check a minute keeps a place
- A turn that no page picks up expires after 75 seconds; a page that picks it up late still has 3 minutes
- A closed page gives up its place within seconds, while it waits and during its turn; a reload keeps it, and so does leaving for the login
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
- Both answers are always seen, with the shortest and the longest text, from 320 × 460 to a desktop. On a phone of 390 × 844, the whole text is seen without scrolling. Where it scrolls, its end can be reached, also with the keyboard

**Privacy**
- The response to the browser has no token, email, surname or raw flight list
- For pilots, the queue file is the only file created or changed during a visit, apart from the archive of consent texts the first time a new text is shown. The secret's file isn't even opened
- No cookies for pilots, no `localStorage` or IndexedDB; `sessionStorage` is empty after the callback
- Errors and logs contain no code, token or pilot data, also if vAMSYS repeats them in an answer
- A visit ends when the pilot closes the page

**Security**
- Wrong, missing or reused `state` is rejected
- The server refuses other origins, other methods, oversized bodies and any URL or path as input
- HTML in first name, airport name, badge name and configuration text is shown as text
- Security headers are present
- Force errors at every step of a visit, and search all output, logs and files for the token, code, verifier and secret
- Every file in `var/`, `custom/` and `app/` reveals nothing when opened directly, even without server rules
- Files from `custom/` can't be requested by path, only from the fixed list; an SVG logo opened directly can't run scripts
- A changed or damaged file in `var/` never runs as code
- Each security check in the console fails when its problem is created on purpose, and critical ones block turning Debrief on
- `custom/` and `var/` can't be opened in a browser

**Map of the year**
- Statistics: both directions count as one route, flights back to the same airport are no route, ties, and the most flown route
- Skipped without airline data, with one airport, without a position for the main base, and just below the coverage limit; shown exactly at it, and with 1 and 2 flights
- Missing, impossible and 0, 0 positions; a names file from before the map still works, and the console suggests a new download
- The download makes no extra request for the map
- One route, hundreds of routes, short-haul and worldwide pilots, across the 180° meridian, near both poles, and airports on exactly opposite sides of the Earth: no broken numbers, and the first view always shows the main base
- No code covers another one or an airport, and never more than 7 in the first view
- On the globe: a tap changes the slide, a drag never does, and it starts after about 6 pixels. On the heading, beside the globe and at the bottom: swipes work as before
- Arrow keys turn the globe only while it has the focus; "Reset view" brings back the first view; the focus outline is visible
- Turning pauses the story, and it stays paused
- The sign: the hand moves twice and the globe with it, no code comes or goes, and the story goes on. The first drag, pinch, wheel, key or button ends it for good
- Two fingers: the place between them stays there, one may be beside the globe and come first or second, the other goes on turning when one is lifted, and they are never a tap or swipe, also not during a drag
- The wheel zooms over the globe only, and keeps the place under it. Ctrl and plus still zoom the browser
- The buttons: equal steps to the closest view and back, the one that does nothing stays focusable, a press is no tap, and around them taps and swipes work
- The focus order: globe, "Reset view", "Zoom in", "Zoom out"
- One route, a regional, a worldwide and a southern pilot, and many airports close together: at 390 x 844, 393 x 660, 320 x 568 and on a desktop, no airport or code is under the sign or the buttons
- A VA's own version of the old text `map.look` is no mistake
- With reduced motion, the map is finished at once, doesn't roll on, and zooms in one step; the sign stands still
- When nothing moves, nothing is drawn; turning makes no request and stores nothing
- Saved pictures show the first view, also after turning, with the airports in the same places as on the slide, with "beyond the horizon" and without the sign and buttons
- The browser gets no dates, times or single flights; screen readers get the routes, the most flown one and the main base
- Text on land and sea is readable with thousands of colour pairs

**Saving and sharing**
- Saving causes no network request, and nothing stays behind in the page
- With "Show my name" off, the name is in neither picture nor file name, also with a translation that lacks the version without it
- The picture of all slides has no gap for any number of slides, keeps the order, has the summary at the bottom right, and is the same on every screen
- It looks like its layout, a long name ends before the plane, and the file is small enough for chats
- The guess slide shows its answer; progress bars and buttons are missing
- The pictures match the slides on screen, with long names, all colour pairs and a logo
- The panel: the focus moves in, stays in, and returns; Escape closes it; the slides are paused
- Without the phone's share menu, the picture is downloaded

**Setup page**
- Without the right code, nothing can be read or saved: no code, a wrong, expired, used and guessed one, and after many wrong attempts the right one still works
- Two people setting up at once: the second entry of the code ends the first session
- No code is created, and no input accepted, over plain HTTP or while private files can be opened from the web
- After the setup, every setup address refuses, also with damaged, missing and emptied settings
- A made-up address in the request never makes the server call another site, also when an IP address is written as a number or shortened, and after the setup only the address in the settings is asked
- A stranger can check private files only for the setup code: the result never counts in the console or the setup, made-up answers change nothing, and many checks block neither staff nor an owner without a login
- A wrong or expired code never writes a new one by itself. The page checks the private files first
- Progress is kept after leaving and coming back
- The client ID, redirect URI, privacy policy link, staff list, consent texts and updater switch refuse to change with a staff login alone; the code alone opens only the staff list
- A test secret is searched for in all answers, pages, addresses, logs, error pages and files. It may exist only in the secret's file and its protected backup
- "Test" makes one token request and one harmless call, and shows only whether it worked
- Forged requests, other origins, wrong formats, and HTML or PHP code in every text field
- A full disk and an interrupted save leave the old settings unchanged. A new file is never readable for others, not even for a moment, and several visitors can test at once whether files can be saved
- Values from `custom/config.php` win and can't be changed in the browser; a broken `config.php` is explained to staff only
- The demo saves nothing and refuses real-looking secrets

**Console settings**
- Every state of the console and the setup page fits 320, 390, 1000 and 1280 pixels, also with texts that are 30% longer, and everything to click has a name
- The whole setup, and moving, switching and saving slides, work with the keyboard only. Dragging works with a mouse and a finger, and Escape cancels it
- Slides that are off keep their place; `slides` alone decides what pilots see
- "Everyone else" can be renamed, but not moved or removed, and the server refuses other lists, also from `config.php`
- Every limit of every title rule: smallest, largest, just outside and missing, also on the server; the first time of Medium-Haul is lower than the second
- An own list of titles stays as it is after an update, and the newer rules are under "Add a rule". Saving only the landing limit doesn't write down the standard list
- 20 title rules on a phone and a desktop, with the mouse, a finger and the keyboard, and a preview with a number or month for each
- Slides, activities, the VA name, consent texts and the privacy policy link can't change while Debrief is on. The server checks this too, not only the page
- Values from `config.php` are locked, and the explanation is shown once
- Choosing activities with no activity in the airline data, and with 1, 10 and 300; without airline data, and with a download from before activities were part of it
- The dates of an activity: one day, one month, two months, two years, only a start, only an end, none, and an end at midnight UTC, each in the VA's time zone. Two that look the same show their IDs
- An ID that isn't in the airline data, one that is, and a click right after typing it; the limit of 10; very long names
- Names with HTML are shown as text, and choosing causes no request to vAMSYS. The server refuses wrong IDs, missing names and 11 activities
- Choosing, adding and removing with the keyboard only. Screen readers hear the number of results once the typing stops, and the name of an activity that was added
- Unsaved changes: leaving, going back and signing out ask first; the bar never covers the focused field
- The live preview shows the slide of the field in use, with unsaved changes, in the VA's language and units
- Errors have a symbol and a text in the calculated colours. There is no red in any style file
- In Firefox, which the automatic tests don't cover, check every state by hand or with a script before a release

**Settings and versions**
- The settings of every earlier version, in `tests/settings/`, still work and mean the same
- Entries that only a newer version knows are no mistake after going back, and saving keeps them

**"Version" row, in demo mode**
- "Check now" keeps the focus and can't be used while it is checking, while updates are off, or in a development copy
- A whole update, going back, and continuing or undoing an interrupted update, with the keyboard
- The dialog can't be closed while installing or after an interruption. Otherwise Escape means "Cancel", and the focus returns
- Nothing can start while Debrief is on or PHP is too old, and the dialog says why
- The band for a withdrawn version is the first thing on every page, is announced once, and goes after going back
- HTML, links and scripts in release notes and warnings are shown as text
- Turning on a withdrawn version asks first, and a fixed newer version is offered before going back

**Updates, with a fake GitHub and throwaway keys**
- Update, rollback, the "oldest safe version" limit, and no safe version left
- Wrong, missing and swapped signature, the spare key, a changed ZIP, another version than offered, changed warnings, and sodium missing
- Absolute paths, `..`, links, unexpected files, files that don't match the list, and oversized contents
- GitHub unreachable, slow, rate limited, redirecting to another host, or sending an empty, broken or incomplete list: nothing changes and nothing counts as withdrawn
- A release list with several pages, drafts, pre-releases, and a development copy
- A stop at every step of an installation, a full disk, missing permissions, and two updates at once: the old version works, or the update can be continued or undone
- A failing health check or security check switches back and restores the settings
- Somebody without a login can't stop an update, even at the moment it is tested
- `custom/`, the settings, the secret and the archive of consent texts are unchanged after an update and a rollback
- Setup, update and rollback together: settings, the landing limit and the secret survive all three, also with fields only the newer version knows
- An update over several versions: the newest one is installed, files of the versions between come and go correctly, and the notes, warnings and security fixes of the skipped ones are shown
- Changed and unknown files are reported, not deleted
- Updating and going back are refused while Debrief is on, without a session, and without a confirmation
- No pilot visit ever causes a request to GitHub
- A new version that is broken on purpose is taken back by itself, and the one before never stops being in charge
- In a release, no file outside `public/` shows anything when it is opened, even without server rules
- A stop after every step: continuing and undoing both work, also when the other version answers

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
- Long names and long translations don't break the layout, and no word breaks in the middle
- All 20 title names and texts fit the title slide, the summary and the pictures
- Airports show the IATA code, and the ICAO code only if there is no other
- Without the VA's own button, no screen shows an empty one

## Demo pilots

Fictional VA and airports. A frequent flyer, a pilot with 2 flights, one with no flights, one without landing data, and one without a names file. Also one pilot for each of the 20 titles, whose flights go through the same rules; the demo lists them as "Title: ...".

The made-up vAMSYS sends the part about the pilot in `/user` only if the login asked for `pilot:read`, like the real one. So the tests notice if a staff test no longer asks for it.

## Live test checklist (owner only)

### Still open

Nothing here holds back a release. Most of it needs a special pilot, or something that happens rarely.

- [ ] Test with a pilot whose hours were transferred from another VA
- [ ] Look at the bar with the time and battery while the slides change: in Safari on an iPhone, and on Android in Chrome and Firefox
- [ ] Answer the rest of question 17 in VAMSYS-API.md. Progress of activities that have ended needs a pilot who took part in some
- [ ] Count requests in the Orwell API log and compare them with the expected requests per visit
- [ ] On the real hosting: repair an interrupted update by hand
- [ ] On the real hosting: go back after a release was withdrawn. Possible only from the release after 0.13.2 on, because 0.13.2 is the oldest safe version
- [ ] Answer the unverified list in VAMSYS-API.md and update the documents. Use no real pilot data in the repository

### Done

- [x] Before anything else: the privacy policy is updated and online, as described in PRIVACY-POLICY.md (2 January 2027)
- [x] After updating to 0.13.2: run the security check, turn Debrief on and off, and use "I can't log in any more" up to the point where the setup code is accepted (2 January 2027: all three work, and the files in `var/` are readable only for the owner of the hosting account)
- [x] Run the check under "Debug tools" again with 0.13.2. Does the report have "(unknown name)"? Then compare our list in `src/Check/Fields.php` with the documentation of vAMSYS (2 January 2027: nothing is missing. Only the formatting inside one airport's information text has unknown names. The documentation doesn't list them, and Debrief doesn't need them, so the list stays as it is)
- [x] Run the security check, and try to open the private files in a browser yourself (2 January 2027: they can't be opened)
- [x] Log in to the console with a staff and a non-staff account (2 January 2027: the second one only sees that they aren't on the staff list)
- [x] With the switch off, check that a normal pilot sees only the closed screen (2 January 2027)
- [x] With the switch off, test as staff with "View my Debrief" (2 January 2027, with 0.13.3: it works)
- [x] Update from 0.13.2 in the console, the first update that runs with the fixes of the security review (to 0.13.3, on 2 January 2027)
- [x] Turn it off while another person is in the queue or loading (2 January 2027: the page says that Debrief has just closed and that nothing was kept)
- [x] Log in and check that the consent page shows the right scopes and privacy policy (2 January 2027)
- [x] Compare flights and hours with Phoenix. Until 0.11.0, the hours were too low in airlines that credit taxiing (2 January 2027: a whole year was compared flight by flight, and both are right)
- [x] Compare distance, passengers and networks with Phoenix. It shows them only for the whole career, so a year can't be compared exactly. They are plausible: the distance is close to the shortest way of all routes, and the passengers to the pilot's usual number per flight (2 January 2027)
- [x] Check the top airports, smoothest landing and longest flight by hand (2 January 2027, in the same comparison, together with routes, months, records and the title)
- [x] Check aircraft types, registrations and activities against the logbook (2 January 2027)
- [x] Reload: the app asks for a new login (2 January 2027)
- [x] Refuse consent: a friendly message appears (2 January 2027)
- [x] Revoke access in vAMSYS, then try again (2 January 2027: pilots can do it, and vAMSYS asks for permission again)
- [x] Test with a pilot who has many flights (2 January 2027: no problems, on a phone)
- [x] Ask for 100 flights per page and note how many come back (100, on 1 January 2027)
- [x] Look at the bar with the time and battery in Brave on iPhone (2 January 2027: it has the colour of the page)
- [x] Run the check under "Debug tools" in the live version, with both parts (2 January 2027: both logins work, nothing is missing, and it showed how vAMSYS spells "Complete")
- [x] Post a link to Debrief in Discord. Do the picture and the text appear? A firewall of the host could block such apps (2 January 2027: both appear)
- [x] Run `php tools/airline-check.php` on your own computer, and compare one day with Orwell (2 January 2027: landing rate, distance, flight time, passengers and cargo fit)
- [x] Switch on "All activities" in the live version, download the airline data, and compare the numbers and the highlight with your own activities in vAMSYS (2 January 2027: they are right, and the banner appears)
- [x] Look at the own slides in 0.12.2: a completed tour with a registration says "Completed", and the bars have the colours of the airline (2 January 2027)
- [x] Note how long the download of the airline data takes with the banners (2 January 2027: one to two minutes)
- [x] Switch on "You and the airline" in the live version, download the airline data again, and look at the slide and the lines (2 January 2027: recalculated from the list of PIREPs and the airline's totals, and right)
- [x] Check the queue, also on a phone with the page in the background (2 January 2027: it works). Without many pilots: set "Requests kept free for other tools" to 90, agree in one tab and stop at the page of vAMSYS. It holds the only place for 3 minutes, so every other tab waits
- [x] The same with 15 tabs on the live version 0.13.1 (2 January 2027): the order is right, a reload keeps the place, two closed tabs were gone after 30 seconds, a turn that was given up went on, and a lower reserve let the next ones in at once
- [x] Set up a new installation from an empty folder, only in the browser (1 January 2027, on Apache with the `.htaccess` file)
- [x] Run the check for the landing G-force (1 January 2027: the API doesn't send it)
- [x] Turn and zoom the globe on an old phone: it stays smooth, and taps and swipes still change the slide (2 January 2027: it works well on an older Android phone)
- [x] Zoom the map with two fingers on a real phone (2 January 2027, in the live version)
- [x] Share pictures on iPhone and on desktop (2 January 2027: it works well)
- [x] Share pictures on Android (2 January 2027: it works well)
- [x] On the real hosting: install a release by hand, and update in the console (0.9.0 to 0.9.1, on 2 January 2027)
- [x] The bar with the time and battery on an iPhone while the flights load, right after the login at vAMSYS, with 0.13.3 (2 January 2027: it has its colour every time)
