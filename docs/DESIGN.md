# Design

Status: design approved by the owner on 1 January 2027, and extended since then. Phases 1 to 3 are built, and the owner is testing them live. Phase 4 is under way (section 11). Updates in the console work on a real host since version 0.9.1.

| Review step | Status |
|---|---|
| 1. Story and slides (sections 6 and 7) | Approved |
| 2. Look (section 9) | Approved |
| 3. What each VA can change (section 8) | Approved |
| 4. Technical side and GDPR (sections 3, 4, 5 and 10, and GDPR.md) | Approved |

## 1. Goal

A pilot opens the page, logs in with vAMSYS and taps through a short, personal story of their flying year at that VA. Any VA owner can install and brand it without programming.

**Not in version 1:** airline-wide rankings ("Top 5% of pilots"), percentiles, positions, comparisons between pilots, history across several years, server-side image or video creation. Rankings are out because vAMSYS doesn't offer them, and they would need the data of pilots who never agreed. New ranks are out, too: vAMSYS sends only the current rank, without the day it was reached. Working it out from hours would be a guess, because VAs can change the requirements, give ranks by hand, or count points and transferred hours. A comparison with the **airline's average** is allowed, because it needs only airline-wide totals (section 7, "You and the airline").

## 2. Decisions

| # | Decision | Reason |
|---|---|---|
| 1 | No pilot data is stored; it is always fetched live | Owner requirement |
| 2 | One installation serves one VA | A Pilot API token covers only one airline |
| 3 | Plain PHP, vanilla JS, no database | Runs on cheap shared hosting |
| 4 | The server does login, fetching and statistics in one request | The token never reaches the browser and never needs storing |
| 5 | Names of airports, aircraft types and registrations are downloaded and stored on the server | The Pilot API returns only IDs. Names aren't personal data, and looking them up for each visit would use too many requests |
| 6 | The Operations API client is optional | The app must still work without it, with fewer names |
| 7 | Pilot data comes only from the Pilot API | The pilot sees and consents to what is shared |
| 8 | GUI ships in English; VAs can add languages | Keeps version 1 small |
| 9 | Licence Apache-2.0 | Chosen by the owner |
| 10 | Each VA sets a primary and a secondary colour, and the whole design adapts | Owner requirement |
| 11 | The app is called Debrief | Chosen by the owner; the review pilots do after a flight |
| 12 | A setup page in the browser configures a new installation. It is protected by a setup code that only someone with access to the server's files can read | Owner requirement; VA owners shouldn't have to edit files. Replaces the earlier page that created a `config.php` to download |
| 13 | Nothing is loaded until the pilot agrees on a consent screen | Owner requirement; consent is the legal basis. See GDPR.md |
| 14 | Flights are not stored, not even without names | A flight that can be linked back to a pilot is still personal data. See GDPR.md |
| 15 | A queue before the vAMSYS login shares out the request limit | Owner requirement; many pilots will open Debrief just after it is announced |
| 16 | Debrief shows only the last full calendar year and is off by default. Staff turn it on for a limited time | Owner requirement; it is a yearly event, not a permanent service |
| 17 | A small staff console, with vAMSYS login and a list of allowed pilot IDs. It can change harmless settings. Everything that decides who gets in or where logins go also needs a setup code from the server | The Pilot API doesn't say who is staff. This limits the damage if a staff account is taken over |
| 18 | Only airports, fleets, aircraft, activities and a few totals of the airline are downloaded, no routes and no flights | The slides don't need the timetable, and flights are personal data. The routes on the map come from the pilot's own flights. See GDPR.md |
| 19 | VA name, logos and colours are set in the staff console | Owner requirement; staff can change them with a live preview, without touching files |
| 20 | Debrief is one folder | Owner requirement; easy to install. Only `public/` inside it is meant for the web (section 12) |
| 21 | The passengers slide is off by default | Passengers aren't in the PIREPs. Bookings nearly double the requests, and it is unverified whether they stay available for a year |
| 22 | Each installation gets its own subdomain | On a shared address, a hole in the VA's website could read results or act as staff. See SECURITY.md |
| 23 | The staff login uses `GET /profile`, not `GET /user` | It gives the pilot ID without name or email |
| 24 | Landings that are too soft don't count. Each VA sets the limit in feet per minute | Owner requirement; very soft landings are often a technical fault, and some VAs penalise them. G-force isn't possible, see section 6 |
| 25 | Pilots can share two pictures: the summary, and all slides together in one. Each with or without their name | Owner requirement; both are made in the browser only. The ZIP file and the PDF of earlier versions are gone since 0.12.0, by the owner's decision |
| 26 | Staff can update Debrief in the console, and go back if a release was withdrawn. Nothing is ever installed automatically | Owner requirement; VA owners should get security fixes without FTP |
| 27 | Every release is signed with a key that exists only on the owner's computer | Someone who takes over the GitHub account still can't send code to the VAs' servers |
| 28 | Settings are stored as data in `var/`, never as code. `custom/config.php` stays optional | The app must never run a file it wrote |
| 29 | A map of the year on a globe, on by default, drawn by our own code from positions in the airline data | Owner requirement. The positions are in the airport list that is downloaded anyway, so it needs no more requests, no map service and no new pilot data |
| 30 | Pilots can be compared with the airline's average and totals, never with each other | Owner decision. Only airline-wide figures are loaded, by staff and not during a visit, and small airlines are left out |

## 3. Flow

If Debrief is closed, visitors see only the closed screen. The server then refuses every step below, apart from staff testing with their own account. vAMSYS sends both logins, pilot and staff, back to the same registered address, so the start page must handle a returning staff login even while Debrief is closed.

1. **Consent screen.** Says what is loaded, why, and that it isn't stored, with a link to the VA's privacy policy. Buttons: "Agree and continue" and "No thanks", equally easy to find and always on the screen, however long the text is (section 9). Before the pilot agrees, nothing is requested from vAMSYS.
2. **Queue.** After agreement, the browser gets a place in the queue (section 5). If there is room, the pilot continues at once and never sees the waiting screen.
3. **Login.** When it is their turn, the browser creates `state` and the PKCE verifier and redirects to vAMSYS, which shows its own permission screen.
4. **Callback.** The browser checks `state`, which also says whether this is a pilot or a staff login, removes the code from the URL with `history.replaceState`, and deletes the temporary values.
5. **One POST to our server**, with the code, the verifier, the queue ticket, the time zone name and the version of the consent text the pilot agreed to. The server refuses the request if that version is missing or not the current one, or if the ticket isn't valid. While the request runs, PHP:
   1. exchanges the code for an access token and ignores the refresh token
   2. fetches the pilot's name and PIREPs, and the bookings, activity progress and badges only if an active slide needs them
   3. calculates the statistics
   4. adds names from the stored names file
   5. returns only the finished slide data
6. **The request ends.** Token and raw flights disappear with the PHP process. If the pilot closes the page while loading, the server notices it before the next vAMSYS call and stops.
7. **Slides.** The browser holds the slide data in JavaScript memory only. Closing or reloading the page discards it, and a new login is needed. Only a picture that the pilot saves remains, on the pilot's own device (section 9).

"No thanks" and refusing at vAMSYS both lead to a friendly page that says nothing was loaded. So do the vAMSYS answers `no_pilot` (no pilot account at this VA) and `account_banned`, each with its own text.

Stream progress to the browser as newline-delimited JSON, so the loading screen can show real steps. Some hosts buffer output, so it must also work when everything arrives at once.

## 4. Data storage

| Data | Where | Until |
|---|---|---|
| `state`, PKCE verifier and queue ticket | `sessionStorage` (the only exception) | The callback has read them, or the pilot leaves the queue |
| The same for a staff member's check of the vAMSYS API, with what was found out about the airline data, and for a moment the code of the login. Nothing about the person | `sessionStorage` of the staff member's browser | The console has read it, right after the login |
| Picture for links: the VA's name or logo, its colours and the year | `var/link-picture.php` on the server | The console draws a new one; contains no pilot data |
| Queue: random ticket numbers, times and status; also the last remaining request count and when it was seen | `var/` on the server | The visit is done, or the ticket expires within minutes; contains no pilot data |
| Access token, raw API responses | PHP process memory | The request ends |
| Operations API token | PHP process memory of one download step | The step ends. Each step gets a new token |
| Names file: airports with their positions, aircraft types, registrations | `var/` on the server | The next download; contains no pilot data |
| Unfinished airline data download: the names so far and the position | `var/` on the server | The download is complete or started again; contains no pilot data |
| Figures of the airline for one year: the year, accepted PIREPs, average landing rate, flight time, distance, passengers, cargo, whether there are enough pilots, and the time of the download | `var/airline.php` on the server | The next download; only totals, nothing about a single pilot |
| Shape of the vAMSYS API: known names of fields and their types, the day of the last check, IDs and kinds of up to 12 past activities | `var/api-shape.php` on the server | The next check; contains no values and no pilot data |
| Activities of the airline in one year: kind, name, dates, conditions and address of the banner; and which of them flights alone can answer | `var/activities.php` and `var/activity-costs.php` on the server | The next download; contains no pilot data |
| Banners of the airline's activities, as small copies, and which ones failed in a running download | `var/` on the server | A download in which no activity of the year uses them any more; contains no pilot data |
| Consent texts that were shown: text, version and date | `var/` on the server | The VA deletes them; contains no pilot data |
| Slide data | JavaScript memory | The page is closed or reloaded |
| Opening status and dates | `var/` on the server | Staff change them; doesn't record who did |
| Appearance: VA name, colours, logos | `var/` on the server | Staff change them; contains no personal data |
| Staff session: hash of the session ID, end time, fingerprint of the staff list | Debrief's own file in `var/`, and one cookie in the staff member's browser | Sign-out, or 30 minutes |
| Settings, including staff pilot IDs | `var/settings.php` on the server | Staff change them |
| Operations API secret | `var/secret.php` on the server, apart from the other settings, so that a pilot's visit never loads it | Staff remove it after the download |
| Optional files of the VA: `config.php`, languages, slides, theme | `custom/` on the server | The VA changes them |
| Setup code and setup session: code, end time, hash of the session ID | `var/` on the server, and one cookie in the owner's browser | The setup is finished, or 24 hours (code) and 30 minutes (session) |
| Progress of the setup: the last step, and the owner's pilot ID if they added themselves | `var/` on the server | The setup is finished |
| One-time tickets for staff logins and staff tests: a hash, the purpose and the end time; also when logins were started, to limit them | `var/` on the server | Used, or 10 minutes (tickets) and 1 minute (times) |
| Result of the last check of private files: fine or not, and when. One by staff, and one by visitors, which is good only for writing a setup code | `var/` on the server | The next check |
| Mark that the setup was finished | `var/installed.php` on the server | Never deleted by the app |
| Updates: last check, releases seen, highest "oldest safe version", progress of an installation | `var/` on the server | The next check or update |
| Downloaded release (`update.zip`, nothing private) | `var/` on the server | It is unpacked, or the update ends |
| Copy of the settings, the look and the secret from before an update | `var/` on the server, protected like the originals | The next update; the copy of the secret only until this one ends |

### Names file

- Holds only: airport ID, ICAO, IATA, name, latitude and longitude; fleet ID, name and type code; aircraft ID, fleet ID and registration. Drop every other field.
- **Positions may be missing,** for single airports or in a file from before the map. Everything else then works as usual. Treat values outside the possible range, and exactly 0, 0, as missing. If a file has no positions at all, the console suggests a new download.
- **Always downloads the complete lists, and never because of a visit.** The file must not reveal what any pilot looked up.
- Staff download it in the console with "Download now". A command-line script, for example run weekly by cron, is optional. It also catches aircraft that leave the fleet during the year, but the secret must then stay on the server. There is no web address that starts it without a staff login.
- In the console, work in small steps, one short request after another, so shared hosts don't stop it. Show progress, and continue after an interruption. Each step requests its own token, because tokens are never stored.
- Write to a temporary file and swap it in only when complete. If a refresh fails, keep the old file and report the problem in the script's output.
- Keep entries that vAMSYS no longer returns, so flights from earlier in the year still have names.
- Stay above the request reserve and wait when needed. It may take several minutes for a large fleet.
- Block web access to the file.
- If the file is missing, or an ID isn't in it, follow the "without an Operations API client" column in section 7.

### Figures of the airline

For "You and the airline" and the lines with a comparison (section 7). They are in a file of their own, `var/airline.php`.

- **Loaded with the airline data, at its end:** two requests, sent together, after the names are saved. If they fail, the download still succeeds, and older figures stay.
- **Kept:** the year, the number of accepted PIREPs, the average landing rate, the flight time, the distance, the passengers, the cargo, the time of the download, and whether the airline has enough current pilots. The number of pilots itself is used for that check only. Everything else is dropped, such as registrations, deletions and points.
- **The period** is the full calendar year that Debrief shows. The answer must name exactly this period, or the figures aren't saved. A last day with the time 00:00 is refused, because that day could be missing.
- **Used only if their year is the year being shown.** Otherwise the comparison is skipped and the console suggests a new download, but only while the slide is on. It does the same for a file of version 0.11.0 or older, which has no totals for the lines. Until then, only the slide itself compares.

### For every response

- `Cache-Control: no-store` on every dynamic response.
- No pilot data, codes or tokens in error messages or application logs.
- Return the pilot's first name only. `GET /user` also returns surname and email; drop them immediately.
- The web server's access log will contain the callback URL with the authorization code. The code is single-purpose, expires after 60 seconds and is useless without the verifier. Mention normal web server logs in the privacy text.

## 5. API calls

Only these may be called, and nothing else on the internet.

**For each visit, with the pilot's token**

| Call | Count |
|---|---|
| `POST /oauth/token` (authorization code) | 1 |
| `GET /user` | 1 |
| `GET /pireps` | 1 per page |
| `GET /bookings?filter[status]=completed` | 1 per page, only if the passenger or cargo slide is on (both off by default) |
| `GET /activities/{id}/progress` | 1 for each featured activity that the flights don't answer, up to 10. With the slide for all activities, up to 10 more |
| `GET /activities/registrations`, `GET /rosters/personal` | 1 per page each, only with the slide for all activities |
| `GET /badges` | 1, only if the badge slide is on |

**For each staff login, with the staff member's token**

| Call | Count |
|---|---|
| `POST /oauth/token` (authorization code) | 1 |
| `GET /profile` | 1 |

**For each airline data download, with the Operations API client**

| Call | Count |
|---|---|
| `POST /oauth/token` (client credentials) | 1 per step |
| `GET /airports` | 1 per page |
| `GET /fleet` | 1 per page |
| `GET /fleet/{fleet_id}/aircraft` | 1 or more per fleet |
| `GET /statistics/airline` with `from` and `to` | 1 |
| `GET /statistics/general` | 1 |
| `GET /activities/` `events`, `focus-airports`, `rosters`, `tours`, `slotted-events`, `community-goals` and `community-challenges` | 1 per page each, at least 7 |

**When staff press "Test" for the Operations API client**

| Call | Count |
|---|---|
| `POST /oauth/token` (client credentials) | 1 |
| `GET /airports` with one entry | 1 |

**When somebody checks the vAMSYS API** (see "Check of the vAMSYS API" below). Never because of a pilot's visit.

| Call | Count |
|---|---|
| With the Operations API client: a token, one page each of airports and fleets, the aircraft of up to 3 fleets, and two for the totals | up to 8 |
| The seven separate lists of activities, as for the download, with past ones and the latest first. Never `GET /activities`, because it has the personal rosters of pilots | 7 |
| With the staff member's own login: a token, name, profile, and one page each of PIREPs, bookings, badges, `GET /activities/registrations` and `GET /rosters/personal` | 8 |
| `GET /activities/{id}/progress` | up to 12 |

**When the owner runs `php tools/airline-check.php`** on their own computer, to answer the open questions in VAMSYS-API.md. It isn't part of a release.

| Call | Count |
|---|---|
| `POST /oauth/token` (client credentials) | 1 |
| `GET /statistics/general` | 1 |
| `GET /statistics/airline` for the year, its halves and one day | 6 |

**For updates, from our server to GitHub.** No pilot data, never because of a visit; see section 8.

| Call | Count |
|---|---|
| List of published releases | 1 per page, at most once a day when staff open the console, and for "Check now" |
| Signed information and signature of a newer release | 2, right after the list, and only if there is one |
| Signed information, signature and ZIP of one release | 3, only when staff start an update or a rollback |

**For the banners, from our server to the picture server of vAMSYS** (`cdn.vamsys.xyz`). No pilot data and no token, never because of a visit, and they don't count for the limit below.

| Call | Count |
|---|---|
| The banner of an activity of the year | 1 for each new one, when staff download the airline data, at most 300 |

The limit is 100 requests per minute per airline, shared with all the VA's other tools.

- **Send our own `User-Agent`** with every request, also to `/oauth/token`: `Debrief/` and the version, without any details of the VA. vAMSYS blocks the default names of some libraries.
- **Estimate** with a reserve of 20 and 100 flights per page, which a live test confirmed. Each featured activity that the flights don't answer adds one request:

  | Pilot | Default slides | With passengers or cargo |
  |---|---|---|
  | 150 flights | 4 requests, about 20 pilots a minute | 6 requests, about 13 a minute |
  | 1,500 flights | 18 requests | 34 requests |

  One page took about half a second, so even a heavy flyer should load within about 20 seconds. Still read `per_page` from the answer, in case vAMSYS lowers the maximum.
- **Load side by side** where possible: PIREPs, registrations, personal rosters and badges don't depend on each other. Pages of one list must follow one another. Questions about activities come after the PIREPs, because the flights decide which are needed. Bookings come last, because they need the booking IDs from the PIREPs.
- **Limits per visit:** at most 60 requests and 90 seconds. Skip optional calls first. If the PIREPs alone need more, tell the pilot kindly that there are too many flights to load. Never show a part as the whole year.
- **Recommend opening in January or February.** There is no date filter, so a later opening also loads all flights since 1 January, only to drop them.
- Recommend 5 featured activities to VAs; allow up to 10.
- Never use the Operations API to read pilots, PIREPs or bookings, or the statistics of a single pilot (`GET /statistics/pilot`), even though `ops:read` allows it. The list of allowed calls is in the code (`Address.php`), and every other path is refused before it is sent.
- Read `X-RateLimit-Remaining`. Below the reserve (default 20), skip optional calls first.
- On `429`, or if required calls can't finish, show "It's busy, please try again in a minute". Never show partial numbers as if they were complete.
- Set timeouts per call as well. Measure how long a heavy flyer takes, because shared hosts often stop requests after 30 to 60 seconds.
- Advise VAs to announce Debrief to pilots in groups.

### Check of the vAMSYS API

vAMSYS marks most of its API as experimental, so it can change at any time. Three things notice that:

- **A live check** (`src/Check/`) compares real answers with what Debrief needs (`Expected.php`) and with the last check on the same installation. It finds missing and new fields, other types, and new words, such as another status. It can't notice a new kind of activity with a list of its own.
- **Its report** is plain text that can be given to others, for example to fix Debrief. It has names and types of fields, numbers of entries and a few fixed words, but never a value, a name, an ID, a flight or a secret. Only names of fields in `src/Check/Fields.php` are shown. All others are counted together as "(unknown name)", because vAMSYS could use a name or an ID there. After a change of the API, add the new ones from its documentation. Of the servers of pictures, only those of vAMSYS and of its placeholders are named, and others are counted, because an airline's own server would say which airline it is.
- **An automated test** compares `Expected.php` with the vAMSYS files in `docs/vendor/`, if they are there. Whoever downloads newer files sees at once what matters to us.

For the next comparison, `var/api-shape.php` keeps the names and types of the fields, the day, and the IDs and kinds of up to 12 past activities.

**In the console,** both parts are under "Debug tools", one after the other, and each can be skipped:

1. **Airline data,** with the saved secret of the Operations API. Without one, staff are sent to the overview, or go on with step 2.
2. **Your own data,** with the staff member's own login, after they agreed to what is loaded. First only the profile is read. Nothing else is loaded if that person isn't on the staff list. The login asks for `identity:basic flights:read activities:read pilot:read`.
3. **One answer:** everything is there, something is new, or something is missing, with up to 5 findings and the whole report. The report can be copied. Staff are asked to open an issue on GitHub with it (owner's decision). Issues are public, which is fine for this report.

- **Only while Debrief is off** (owner's decision): the check needs up to 35 of the 100 requests a minute. The page says 40. The server refuses it, too.
- **If vAMSYS answers `429`,** other tools have used up the requests. That says nothing about the API, so the check stops, reports no problem and remembers nothing.
- The report isn't saved. `php tools/api-check.php` still runs the first part from the command line.

### Queue

Plain PHP with one locked file. No database, background program or cron.

- **Before the login, never after it.** The login code expires after 60 seconds, and we don't store tokens while someone waits.
- **Ticket:** at least 128 random bits, valid for one visit. For each ticket, store only the ticket, its order, when it was last seen, and its status: waiting, admitted or loading. Never store an IP address, browser details or anything about the pilot.
- **Order:** first come, first served.
- **Checking:** our server tells the browser when to ask again: after 5 seconds for the first 10 in the queue, 15 seconds for the next 40, and 30 seconds for the rest, with a small random variation. This keeps a full queue at about 10 requests per second, which shared hosting can handle. It uses no vAMSYS requests. Send the ticket in the request body, so it doesn't appear in server logs.
- **Admitting:** let the next pilot in when the requests left, minus the reserve and minus the expected requests of everyone already admitted, cover one more visit. Use the last `X-RateLimit-Remaining` value and when it was seen. Assume the full limit again after 60 seconds without a newer value; how the limit really resets is unverified.
- **Expected requests per visit:** work out a starting value from the active slides, and let the VA change it.
- **Closed pages:** a page that is closed while it waits says so, and its ticket expires 20 seconds later. Not at once, because it could be a reload, and that keeps the place. If nothing is heard, for example after a crash, a waiting ticket expires 2 minutes after it was last seen. Shorter isn't safe, because browsers slow down pages in the background to about one check a minute.
- **Unused turns:** the page has 75 seconds to pick its turn up. From then on, the pilot has 3 minutes to come back from the login. After either, the place goes to the next pilot. Whoever closes the login page of vAMSYS keeps the place for these 3 minutes, because Debrief can't see that.
- **Finished:** the ticket is deleted as soon as the slides are made, before they are sent, and also after an error. Pilots who look at their slides have no place in the queue. A loading ticket expires after 2 minutes, in case the server stopped the request.
- **Full queue:** stop at 200 waiting tickets, which the VA can change, and show the busy message.
- **Safety:** lock the file for every change and hold the lock only briefly, never during a vAMSYS call. Clean up expired tickets on every change. If the file is damaged, start a new one. If it can't be used at all, continue without a queue.
- **Still needed:** the handling of `429`, because the VA's other tools can use up the limit at any time.

## 6. Statistics rules

A flight counts when all of these are true:

- `status` is in the configured list (default `accepted`, `complete`)
- `deleted_at` is null
- `departure_time` is in the year, in UTC: from 1 January 00:00:00 up to, but not including, 1 January of the next year
- both airports are set, and `flight_time` is set and at most 24 hours
- `type` isn't `transfer` or `invite`. Every other type counts, because the full list is unknown and a strict list could lose real flights

The last two rules keep out hours transferred from another VA. vAMSYS books them as one manual PIREP, which could otherwise become the longest flight of the year. How such a PIREP looks in the Pilot API is unverified.

**Loading PIREPs.** Sort by `-id`, not by `departure_time`, because flights with an empty or identical time could get lost between two pages. Stop at the first PIREP whose `created_at` is more than 2 days before the year starts, because a flight can't be reported before it happens. Don't stop on a null value. Drop repeated IDs.

**Loading bookings.** Sort by `-id`. Stop once every needed `booking_id` is found, or the IDs are lower than the lowest one needed.

| Statistic | Rule |
|---|---|
| Hours | Sum of `credits` (minutes), the time the airline credits. In many airlines, that includes taxiing. It has to be this one, because pilots compare it with their hours in vAMSYS. A flight without a believable `credits` counts with its `flight_time`, and so do all flights if the airline credits nothing at all |
| Distance | Sum of `distance` (NM). Once around the Earth = 21,639 NM |
| Airports visited | Distinct IDs across `departure_id` and `arrival_id` |
| Main base | Airport with the most departures and landings together |
| Top airports | Most landings, main base left out |
| Routes | Distinct pairs of two different airports, both directions together. A flight that starts and lands at the same airport is no route |
| Most flown route | The pair with the most flights |
| Registration | PIREP `aircraft_id` → names file → registration |
| Aircraft type | PIREP `aircraft_id` → names file → ICAO type code of the fleet. All fleets with the same code count as one type and are shown by the code, never by the name of one fleet. Only a fleet without a code is shown by its name |
| Activity participation | A flight fits the dates, airports and other conditions of the activity (owner's decision, see "All activities" in section 7). Where a flight can't tell, a registration is needed, or the activity isn't in the airline data: the activity has a progress entry for the pilot, dated in the year. Registration alone doesn't count. It is completed if the `status` of the entry says so, or if the flights fit everything and every leg was flown. So the slides "Activities" and "All activities" never disagree about a tour with a registration |
| Flights in one day, run of flying days | By departure date in the pilot's time zone |
| Night and weekend flying | By departure time in the pilot's time zone |
| Smoothest landing | The negative `landing_rate` closest to zero that is harder than the VA's limit (`landing_above_fpm`, default 0). Ignore null, 0 and positive values. |
| Longest flight | Highest `flight_time`, takeoff to landing |
| Busiest month | Most flights, by `departure_time` in UTC |
| Networks | Group by `network` exactly as returned; leave null out of the split |
| Passengers and cargo | Sum from the matched bookings |

The year and busiest month use UTC. Where the pilot's own time zone matters, the browser sends its time zone name; check it against PHP's list and fall back to the VA's configured zone. It is used for the request and not stored.

**Landing limit.** Staff can set how hard a landing must be to count, for example harder than −50 feet per minute: −51 counts, −50 doesn't. 0 counts every landing. Landing rates are always shown and entered as negative numbers. A limit without a minus means the same, because some phones have no minus on their number keys.

**Why there is no G-force.** Some VAs grade landings by G-force, so the owner checked the real API on 1 January 2027: neither `GET /pireps` nor `GET /pireps/{id}` sends it. Single flights have it only in the Operations API, which we never use for flights, and `GET /statistics` has only an average. So there is no switch that couldn't work. Check again when vAMSYS updates its API. Never calculate G-force from feet per minute, and never present an average as the smoothest landing.

Break ties by more flight time, then by the lower ID, so results are always the same. If a statistic covers only part of the flights (for example, bookings or names missing for some), skip its slide when coverage is below a configurable share (default 90%).

## 7. Slides

Approved by the owner on 1 January 2027. The story opens softly, builds through the big numbers, gets more personal, and ends with something to share. It shows only flattering facts: no worst landing, no rejected flights.

Each slide is a module that states which data it needs, when it should be skipped, and how it is drawn (section 12). Adding one must not require changes to the core.

| # | Slide | Content | Without an Operations API client |
|---|---|---|---|
| 1 | Welcome | First name and year | Works |
| 2 | Flights and hours | Two big numbers | Works |
| 3 | Distance | Total, and trips around the Earth | Works |
| 4 | Airports | Number visited, main base, then the top 3 others | Shows only the number |
| 5 | Map of the year | A globe with all routes, the number of different routes, and the most flown one | Skipped |
| 6 | Guess first | "Which aircraft did you fly most?" with up to 3 answers | Skipped |
| 7 | Aircraft | Top 3 types and top 3 registrations with their type codes, with flight counts | Skipped |
| 8 | Activities | Featured activities flown, and whether completed | Works |
| – | All activities (off by default) | How many activities of every kind, and the top one with its banner | Skipped |
| 9 | Busiest month | Month and number of flights | Works |
| 10 | Records | Most flights in one day, longest run of flying days | Works |
| 11 | Longest flight | Time, distance and airports | Works without the airports |
| 12 | Smoothest landing | Landing rate and airport | Works without the airport |
| 13 | Pilot title | For example "Night Owl" | Works |
| 14 | Thank you | Short message from the VA's staff | Works |
| 15 | Summary | Best numbers, pilot title, VA logo | Works with what is available |

**Off by default:** "You and the airline" (ID `airline`, right after the smoothest landing) with the line on five other slides, see below; passengers carried and cargo (both need the bookings; passengers belongs after distance), online networks, badges earned this year, and custom static slides.

### Details

- **Length:** about 6 seconds per slide, roughly 90 seconds in total. The guess slide waits for a tap and can be skipped.
- **Airports:** ranked by landings. The most-used airport is shown as the main base, because it would otherwise win for almost everyone. Everywhere, show the IATA code, and the ICAO code only for airports that have no other.
- **Long names:** VAs choose the names of airports and aircraft themselves, and some are long. The IATA code is the large text, and the airport's name is small below it. Names of airports and aircraft can use two lines, then end with an ellipsis. Never break a word in the middle.
- **Aircraft:** each registration shows its ICAO type code, from the fleet in the names file. Without a code, the line is left out. Without any registrations, the list and its heading are missing, and one large parked aircraft stands there.
- **Guess first:** the answers are the pilot's own top types in random order, as ICAO type codes, such as "B738", like on the aircraft slide and in the summary. No aircraft name or code is built into the app. Skip it with fewer than 2 types. A wrong guess gets a friendly answer, never a failure message.
- **Activities:** each VA lists up to 10 featured activities in its settings, with vAMSYS ID and display name. Skip the slide if the pilot took part in none. The slide and its settings stay when the slide with all activities comes, because here the VA decides what to celebrate, and it also works without airline data (owner's decision). Staff pick them from the downloaded activities. They can still type an ID, for an activity that isn't in the airline data, or without airline data (section 8, "Settings").
- **Thank you:** skipped if the VA hasn't written a message.
- **Summary:** "Save and share" opens the panel for the two pictures (section 9). The VA's own button, for example to its Discord or website, is an optional setting with its own switch. Without it, the last slide has only "Save and share".
- **Badge images** come from another server, so start with text only.

### Pilot titles

The first matching rule wins. VAs can rename titles, change limits, reorder and switch off rules. This is the standard order, with the standard limits, to be tuned in the live test:

| # | Title | Rule in the settings | Fits with |
|---|---|---|---|
| 1 | Long-Haul Legend | `long_haul` | At least 30% of flights last 6 hours or more |
| 2 | Night Owl | `night` | At least 40% of departures between 22:00 and 05:59 |
| 3 | Early Bird | `early_bird` | At least 35% of departures between 06:00 and 08:59 |
| 4 | Shuttle Star | `shuttle` | At least 10 flights, and at least 30% of them between the same two airports, in both directions together |
| 5 | Tail Loyalist | `one_aircraft` | At least 10 flights, and at least 25% of them on one single aircraft |
| 6 | Explorer | `explorer` | At least 10 flights, and different arrival airports equal at least 60% of flights |
| 7 | Fleet Hopper | `fleet_hopper` | At least 6 different aircraft types |
| 8 | Feather Touch | `soft_landing` | At least 5 landings count, and at least 60% of them are softer than −150 feet per minute |
| 9 | Weekend Flyer | `weekend` | At least 60% of departures on Saturday or Sunday |
| 10 | Streak Flyer | `streak` | Flights on at least 10 days in a row |
| 11 | Turnaround Ace | `turnaround` | At least 40% of flights on days with 3 or more flights |
| 12 | Whirlwind | `one_month` | At least 10 flights, and at least 40% of them in the busiest month |
| 13 | Globetrotter | `globetrotter` | At least 5 times around the Earth in total |
| 14 | Frequent Flyer | `frequent` | At least 150 flights |
| 15 | Ever-Present | `every_month` | At least one flight in each of the 12 months |
| 16 | Weekday Warrior | `weekday` | At least 90% of departures from Monday to Friday |
| 17 | Type Specialist | `specialist` | At least 80% of flights on one aircraft type |
| 18 | Short-Haul Hero | `short_haul` | At least 70% of flights last under 90 minutes |
| 19 | Medium-Haul Maestro | `medium_haul` | At least 70% of flights last from 90 minutes to under 360 minutes |
| 20 | All-Rounder | `all_rounder` | Everyone else |

Needs at least 5 flights; otherwise skip the slide.

- **Limits:** VAs can change every number in the table, except the hours of Night Owl and Early Bird, the days of the week, the 12 months, and the 5 flights for any title. `Config.php` has the smallest and largest values, and `console-sections.js` shows the same ones.
- **The same calculations as the slides,** so a title never contradicts one: routes, aircraft types, registrations, landings that count, runs of flying days, the busiest month and the distance. Hours, weekdays and days use the pilot's time zone, and months use UTC (section 6).
- **Whole numbers only.** A share is compared before it is rounded, so 34.9% never counts as 35%. Shown numbers are rounded down.
- **Missing data:** the rule is skipped and the next one is tried. For aircraft types and single aircraft, this is the coverage limit in section 6.
- **Shuttle Star:** a flight back to its departure airport is no route, but stays in the total.
- **Feather Touch:** the share is of the landings that count, not of all flights. Negative rates harder than `landing_above_fpm` count. −149 is softer than −150, and −150 isn't.

### All activities

![All activities: normal, all nine kinds, without a banner, one kind, small phones and other colours](design/participation.png)

The slide `participation`, right after the featured activities and off by default (owner's wish; the design was approved on 2 January 2027). Besides the featured activities, it is a slide with every kind of vAMSYS activity and how many the pilot took part in: events, focus airports, tours, rosters, curated rosters, personal rosters, community goals, community challenges and slotted events. Kinds without one aren't shown. The top activity appears with its banner, if it has one. The look of every state is in [design/source/](design/source/README.md).

- **How it is counted (owner's decision):** staff download the activities once with the airline data. They aren't about people and don't change any more, so they stay on the server. During a visit, Debrief compares them with the pilot's flights, which are loaded anyway, and counts every activity that fits. It doesn't ask vAMSYS about each one: that would be one request per activity, and all VA tools together have 100 a minute.
- **One flight that fits is enough** to have taken part. With legs, the activity is completed when every leg was flown.

| Condition of an activity | Where the answer comes from |
|---|---|
| Dates, with the leeway in minutes | `departure_time` and `arrival_time` |
| Airports, legs and routes | `departure_id`, `arrival_id`, `route_id` |
| Network | `network`, without looking at upper and lower case |
| Fleet, single aircraft | `aircraft_id`, and the names file |
| Landing rate, distance | `landing_rate`, `distance` |
| Registration needed, as for every roster | `GET /activities/registrations`, 1 request for all of them |
| Personal rosters | `GET /rosters/personal`, 1 request |
| Rank at that time, callsign group, G-force, violations, day or night, tags and type of a route | Not in a flight, so vAMSYS is asked |

- **Conditions that can't be checked** differ from airline to airline. Only for those activities, and only if everything else fits, a visit asks vAMSYS with `GET /activities/{id}/progress`: at most 10, those with the latest flights first. If there are more, the number of that kind is marked with `more`, so that it can be shown as "12+". The same goes for conditions that can't be read, for example after a change of vAMSYS.
- **The top activity** is a completed one with the most legs, otherwise the one with the most flown legs, then the latest. Personal rosters are only counted: they have no name or banner of the airline.
- **A personal roster counts** if it was made in the year and at least one of its legs was flown afterwards.
- **Only while the slide is on,** a visit loads the registrations, the personal rosters and the few answers, and the consent text says so. The counting in `Participation.php` is also used for the featured activities, which saves most of their requests.
- Only the separate lists of each kind are downloaded, never the general list `GET /activities`: it also has the personal rosters of other pilots.
- It is unverified whether registrations and personal rosters stay after they were flown, and whether vAMSYS counts a flight on the same airports with another route.
- **Banners** (`Banners.php`) are on the picture server of vAMSYS. The browser must not load them from there, because that server would learn who opens Debrief. So our server downloads them with the airline data, in steps of their own after everything else. They need PHP's gd extension; without it, or if one fails, the slide has no banner. Each is drawn again, at most 1098 pixels wide or high. At most 300 are kept, those of the latest activities, and those that no activity uses any more are deleted. A banner that was loaded once isn't loaded again, so a changed picture is noticed only under a new address.
- **A pilot gets the banner as part of the slide's data,** never with an address of its own. Otherwise the log of the web server would show which pilot took part in which activity.

### You and the airline

Compares the pilot with the airline's totals for the year, on a slide of its own and with one line on five other slides. Only flattering facts: what doesn't fit is left out without a comment. Never write "better than X% of pilots": an average doesn't say that, so the word "average" must stay.

**The slide** (ID `airline`), right after the smoothest landing and off by default. With neither fact, it is skipped.

| Comparison | Rule | Text |
|---|---|---|
| Landings | The pilot's average landing rate against the airline's. At least 10 landings, the coverage limit in section 6, and at least 5% softer. −164 against −200 is 18% softer | "Your landings were 18% softer than the average at Example Virtual." |
| Share of flights | Accepted PIREPs of the airline divided by the pilot's flights, rounded to a whole number. Shown from 1 in 2 to 1 in 200 | "1 in every 84 flights at Example Virtual was yours." |

**The line** stands on the slide it belongs to, and only while the slide "You and the airline" is on (owner's decision). So no VA compares its pilots without choosing to, and there is no extra setting. While the slide is off, its row in the console says that the privacy policy must mention the comparison. It doesn't matter whether that slide itself has something to show for this pilot. Without a flattering comparison, the other slides are exactly as they were. A slide gets the airline's totals only if the consent text names what it compares; both come from the same list of needs.

| Slide | Rule | Text |
|---|---|---|
| Flights and hours | Average credited time, at least 5% longer | "Your flights were 20% longer than the average at Example Virtual." |
| Distance | The airline's distance divided by the pilot's, from 1 in 2 to 1 in 200 | "1 in every 70 nautical miles flown at Example Virtual was yours." |
| Passengers | Average for each flight, at least 5% more. Of the pilot, only flights whose booking is known | "You carried 12% more passengers per flight than the average at Example Virtual." |
| Cargo | The same | "You carried 12% more cargo per flight than the average at Example Virtual." |
| Longest flight | The credited time of the pilot's longest flight divided by the airline's average, rounded down, from 2 | "That is 3 times as long as the average flight at Example Virtual." |

- **Flight time is compared as credited time** (`credits`), because vAMSYS adds that up for the airline. It includes taxiing or not, depending on a setting of the airline, so neither `flight_time` nor `block_time` fits everywhere. The hours on the slides are credited time, too. Without a credited time, a flight counts as 0 minutes in a comparison, which never flatters a pilot.
- **Percentages are rounded down.** The limits are checked before rounding.
- **All landings with a negative rate count here,** also those the VA leaves out with `landing_above_fpm`, because the airline's average can't leave them out either.
- **Small airlines:** an average of few people can reveal what one of them did. Nothing is compared with fewer than 20 current pilots, with fewer than 500 accepted PIREPs in the year, or if the pilot flew more than 20% of them. These limits are fixed. Because of the last one, the largest share of flights that can appear is 1 in 5.
- **The VA's name** is in every sentence (owner's decision). Landings and the share of flights stay on the slide, so nothing is said twice, and "Smoothest landing" has no line.
- **All totals** come from the one answer of `GET /statistics/airline`, so the lines need no more requests. After an update from 0.11.0 or older, staff have to download the airline data once more.
- **Not possible:** airports, map, aircraft, busiest month, records, pilot title, activities, networks and badges. vAMSYS has no total for them, or they would need the data of other pilots.

**Approved by the owner on 2 January 2027:** the consent text, which names only what the slides in use compare; the texts in `GDPR.md` and `PRIVACY-POLICY.md`; and showing all of it to pilots after the live test of the totals on the same day (question 16 in `VAMSYS-API.md`).

### Few or no flights

- **No flights:** one friendly screen with an invitation to fly, plus the VA's button.
- **1–2 flights:** welcome, flights and hours, distance, map of the year, longest flight, thank you and summary only.

## 8. Configuration and staff

### The year and opening times

- The year shown is always the last full calendar year, worked out from today's date in the VA's time zone, like the opening dates. In January 2027 that is 2026. Which flights belong to the year is still decided in UTC (section 6).
- **Main switch: on or off.** Off is the default, and also applies if the status file is missing or damaged.
  - **Off:** closed for all pilots, whatever the dates say. Only staff can view their own Debrief, for testing.
  - **On:** open to pilots between the opening and closing date. Before and after, it is closed.
- Turning it on without an opening date opens it at once.
- **Emergency:** if nobody can get into the console, deleting `var/status.php` on the server also turns Debrief off.
- **Off takes effect immediately.** The server checks the switch on every request and again before each call to vAMSYS, so visits that are still loading stop with a friendly message. Slides already on a pilot's screen can't be taken back.
- Opening and closing date must be in the same calendar year, so the year shown can't change while it is open.
- Without another choice, it closes at the end of 31 January; if opened later, 30 days after opening.
- Dates use the VA's time zone. Check them on every request, so no cron is needed.
- When the closing date is reached, waiting pilots are told kindly, and pilots who are already loading can finish.

### Staff console

At a separate address, `/staff/`, which isn't linked from the pilot pages.

| Staff can | Staff can't |
|---|---|
| Turn Debrief on and off, and set dates | See any other pilot's data |
| View their own Debrief at any time, also while it's off or closed | See who is in the queue or who has visited |
| Download the airline data: airports, fleets, aircraft and the airline's totals of the year | See the Operations API secret, not even partly |
| See when it was last downloaded, and how many pilots are waiting | Change the client ID, redirect URI, privacy policy link, staff list, consent texts or the updater switch without a setup code from the server |
| Set the VA name (only while Debrief is off), two logos and two colours, with a live preview | Install anything but a signed release |
| Change slides and their order, texts, pilot titles, activities, the thank-you message, the button, units and limits, with the same live preview | Update or go back while Debrief is on |
| Replace, test or remove the Operations API secret | |
| Run the security check. Debrief can't be turned on while a critical check fails | |
| Check for a new version, install it, and go back if the installed one was withdrawn | |

**Login**

- Staff log in with vAMSYS through the same Pilot API client, with `identity:basic pilot:read`. The server first gives out a one-time staff login ticket, valid for 10 minutes, and refuses a staff login without it. A pilot ticket can't open the console, and a staff login ticket can't load flights.
- The server compares `id` from `GET /profile` with the staff list, then drops the token and everything else. The answer contains no name or email. Anyone with `banned` set is refused.
- Someone who isn't on the list is refused and shown their own pilot ID, so the VA owner can add it. Nothing is stored. With an empty list, nobody gets in.
- The session ends after 30 minutes or on sign-out. It holds only the end time and a fingerprint of the staff list, so changing the list ends all sessions.
- Staff logins don't use the queue, but they count towards the request limit.

**Testing.** "View my Debrief" creates a one-time test ticket, valid for 10 minutes, that works even while Debrief is off. Staff can repeat it as often as they like. It goes ahead of the queue, but still respects the request limit. The login asks for `pilot:read`, and the server checks the pilot ID against the staff list again before loading any flights, so a ticket that was passed on is useless. The staff member then goes through the normal consent, login and loading steps and sees only their own flights.

**Appearance**

- Set during the setup or here, and nowhere else, so there is one place to look.
- Neutral defaults apply until it is set. Debrief can't be turned on without a VA name, because the consent text needs it. Changing the name creates a new version of that text, so it is locked while Debrief is on. Colours and logos stay open.
- **Two logos:** one for light and one for dark areas. Each screen picks the right one from the background colour. With only one logo, place it on a white shape where it would be hard to see. Without any, show the VA name.
- **Uploads:** PNG, JPEG or WebP, up to 1 MB and 2000 × 2000 pixels. Check the real content, not the file name, and check the size before decoding. Create a new PNG from it and keep it in `var/`. PHP sends it to the browser, so no folder is both public and writable. If the host can't process images, refuse the upload and explain how to place the file by hand.
- **No SVG uploads,** because SVG files can contain code. An owner with server access can place an SVG in `custom/theme/`; it then wins over an uploaded logo.
- Show the preview before saving. Saving applies to new visits at once.

### Settings

Everything except the layout, the animations and how statistics are calculated can be set in the browser. Those three stay fixed, so the numbers mean the same at every VA. Two rare settings are only in `config.php`: the PIREP statuses that count, and the expected requests per visit.

**Where.** The everyday rows and the "Version" row are on the first page of the console. The settings are eight sections of their own: Slides, Activities, Titles and landing, Messages to pilots, Texts, Language and units, More, and Protected settings. "Debug tools" comes after them. On a desktop they are listed below the main switch, on a phone at the end of the first page.

- Changing slides can change which data is loaded. Say so before saving when a slide needs bookings or the pilot profile, and remind staff of the privacy policy.
- Settings that change the consent text (VA name, slides, activities, language, consent texts, privacy policy link) can only be saved while Debrief is off. Otherwise pilots who already agreed would be refused after their login.
- **Operations API secret:** the console shows only "Saved on" and the date. After a successful airline data download, it offers to remove the secret and reminds staff to revoke the client in Orwell. Wherever a new secret is asked for, the help says: "Create a separate client in Orwell and select only ops:read. If you select nothing, the client gets full access. vAMSYS shows the secret only once."
- **Activities** are chosen from a list: all activities of the year from the airline data, the latest first, with a search by name. Opening it asks vAMSYS nothing. The browser gets only ID, kind, name and dates of each. What is saved is the same as before: the ID and the name pilots see, which starts with the name from vAMSYS. The server checks both, and the limit of 10. The list only makes choosing easier: an ID that isn't in it is allowed.
- **Dates in that list** use the VA's time zone (owner's decision), so an activity that ends at 00:00 UTC ends on that day in London in winter, and on the day before in New York.
- **Slides that are off keep their place** in the list, without a number, so switching one on is no surprise. `slides` holds the slides that are on, in order, as before. A new field, `slide_order`, holds the order of all slides and is used only for the place of those that are off. Without it, Passengers and Cargo come after Distance, and Online networks and Badges after Pilot title.
- **The title rule "Everyone else" always fits,** so it is always there and always last. It can be renamed, but not moved or removed. The server checks this, also for `config.php`.
- **A VA's own list of titles is never changed by the app.** When a version brings new rules, staff find them under "Add a rule". Only installations without a list of their own get the new standard list (owner's decision; it is an exception from the rule that an update keeps everything as it was).
- **Single texts with a plural** ("flight hour" and "flight hours") can be replaced, too. Both forms are then needed. The thank-you message can have up to 400 characters.

### Setup page

The VA owner uploads the folder, opens its address, and sets up everything in the browser.

**When it appears**

- While nothing is configured, every address of Debrief shows the setup page. Once the setup is finished, it is gone, and every setup address refuses.
- **Damaged or missing settings never open the setup again.** The mark `var/installed.php` shows that a setup was finished. Pilots then see the closed screen, and the staff address explains what is wrong and how to restore the settings, without naming any value.
- The demo with made-up data can be opened from the setup page.

**Proof of ownership.** Otherwise the first stranger to find a new installation could take it over.

1. The app first checks that private files can't be opened from the web, with a harmless test file. Until this works, it creates no setup code and accepts no input. This first check may be started by anybody, so its result is good only for writing the code. With the code, the setup checks again.
2. It then writes a random code of 160 bits into `var/setup-code.php`. The page says exactly where the file is, and that FTP or the host's file manager opens it. Opened from the web, the file shows nothing.
3. Entering the code starts a setup session of 30 minutes, with the same protection as a staff session. Entering it again ends the earlier session, so two people can't set up at once. Accept the code with or without dashes and spaces, in upper or lower case.
4. The code works for one setup and for 24 hours. After that, the page checks the private files again and writes a new one. Deleting the file also gives a new code.
5. Compare the code in constant time. After 30 wrong attempts in a minute, further wrong ones are refused at once. The right code still works, so nobody can lock the owner out.

Without the code, nothing can be read or saved. Over plain HTTP, the page accepts nothing.

**The check with a real request** needs the app to call its own address before that address is configured. It must not trust the address in the request, or a stranger could make the server call other sites. So it connects only to the server's own IP address, however the address is written, and looks only for the test file. An address with a port is left to the browser until the setup is finished. After that, only the address in the settings is used. If the host doesn't allow such a request, or its firewall turns it away, the owner's browser does the check instead. To notice a firewall, the app first asks for a file that everybody can open.

**Steps,** one short screen each. Progress is kept if the owner comes back. "Back" on step 1 returns to the setup code and ends the session.

The setup uses the neutral colours until the end, also after the owner has chosen colours; only the preview shows the VA's. "Debrief is set up." is the first page in the VA's colours.

| # | Step | Content |
|---|---|---|
| 1 | Server check | PHP version and extensions, HTTPS, write access, private files. Each with a plain explanation of how to fix it |
| 2 | Address and privacy policy | Suggests the redirect URI from the address in the browser; the owner confirms it. The help text is hidden while an error or warning is shown. Copy button for Orwell, the scopes to tick, and the reminder that the VA Owner must activate the client |
| 3 | Pilot API client | Client ID. Explains that this client has no secret |
| 4 | Staff | "Log in with vAMSYS to add yourself" reads the owner's pilot ID through the normal staff login. Others are added by pilot ID |
| 5 | Operations API client | Optional. ID and secret, with the reminder to select only `ops:read`. "Test" shows only whether it worked. It says nothing about the client's scopes, because we don't know whether vAMSYS reports them (VAMSYS-API.md, question 15). The page has a prepared warning for a client that may do more than read, but the server never sends it |
| 6 | VA name, logos and colours | With the live preview. Logos and colours can be skipped |
| 7 | Summary | Everything except the secret, and the final security check. Debrief stays off |

**Later changes that need a code.** The client ID, redirect URI, privacy policy link, staff list, consent texts and updater switch need the staff login **and** a new setup code from the server. Entering the code opens them for 30 minutes and renews the staff session, so that both end together. Someone who takes over a staff account can't add themselves permanently or redirect logins. If nobody on the staff list can log in, the code alone opens the staff list, and nothing else. The app can't know whether that is the case, so this way is always open to someone with access to the server's files, who could change everything anyway.

**Demo mode** shows every step and the console with made-up data. It saves nothing and refuses real-looking secrets.

### How settings are stored

- As JSON in protected `.php` files that stop before their data, readable only by the web server's user where the host allows it, written to a temporary name and then swapped in. Never as code that PHP runs.
- A secret can be entered, replaced and removed, but never shown again. It never appears in an answer, a page, an address, an error message, a log or browser storage.
- **The secret isn't encrypted.** The key would have to be on the same server, so whoever can read one file can read the other. Encryption would only look safer. What helps is keeping the secret in its own file, loading it only for a download or test, and revoking it after use.
- **Settings don't depend on the version.** They are in `var/`, outside the folders of the versions. A newer version only ever adds entries, each with a default that keeps everything as it was. It never renames or removes one, or gives it another meaning. Entries that a version doesn't know are kept, also when something is saved, so going back and updating again loses nothing. For `custom/config.php`, an unknown entry is still a mistake, because it is probably a typing error.

### Optional: config.php

For people who prefer files. `custom/config.php` may contain any of the settings below. Its values win over those from the setup page, and the setup page and console show such fields as "Set in config.php" without letting anyone change them. To change them, edit the file. Updates never touch `custom/`.

```php
<?php
// custom/config.php: optional. Leave out everything you want to set in the browser.
return [
    'va' => [
        'privacy_url' => 'https://example.com/privacy',
        'timezone'    => 'UTC', // opening dates, and if the browser sends none
    ],
    'app' => [
        'title'         => 'Your {year} Debrief',
        'language'      => 'en',
        'distance'      => 'nm', // nm or km
        'weight'        => 'kg', // kg or lbs
        'demo'          => false,
        'updates'       => true, // false switches the updater off
    ],
    'vamsys' => [
        'pilot_client_id'   => 42,
        'redirect_uri'      => 'https://debrief.example.com/',
        // Optional. Use a client limited to ops:read, and remove it after the download.
        'ops_client_id'     => null,
        'ops_client_secret' => null,
        'rate_reserve'      => 20,
        // Expected requests per visit for the queue. null = worked out from the slides.
        'visit_cost'        => null,
    ],
    'queue' => ['max_waiting' => 200],
    // Pilot IDs, not usernames. The staff login shows people their own ID.
    'staff' => [1001, 1002],
    'slides' => ['welcome', 'flights', 'distance', 'airports', 'map', 'guess',
                 'aircraft', 'activities', 'month', 'records', 'longest', 'landing',
                 'title', 'thanks', 'summary'],
    'stats' => [
        'statuses'          => ['accepted', 'complete'],
        'min_coverage'      => 90, // percent
        // Only landings harder than this count, for example -50, because very soft ones are often a technical fault.
        'landing_above_fpm' => 0,
    ],
    // First match wins, and 'all_rounder' must be the last. 'name' => null uses the language file.
    // Your list replaces the standard one. All rules with their limits are in src/Config/Defaults.php.
    'titles' => [
        ['rule' => 'long_haul',   'name' => null, 'percent' => 30, 'minutes' => 360],
        ['rule' => 'night',       'name' => null, 'percent' => 40],
        ['rule' => 'shuttle',     'name' => null, 'percent' => 30, 'flights' => 10],
        ['rule' => 'streak',      'name' => 'Marathon Flyer', 'days' => 10],
        ['rule' => 'soft_landing', 'name' => null, 'percent' => 60, 'fpm' => -150, 'landings' => 5],
        ['rule' => 'turnaround',  'name' => null, 'percent' => 40, 'per_day' => 3],
        ['rule' => 'medium_haul', 'name' => null, 'percent' => 70, 'minutes' => 90, 'under' => 360],
        ['rule' => 'all_rounder', 'name' => null],
    ],
    // Up to 10. The ID is the vAMSYS activity ID.
    'activities' => [
        ['id' => 101, 'name' => 'Summer Island Tour'],
    ],
    'thanks' => ['message' => 'Thank you for flying with us!', 'signed' => 'The Example Virtual team'],
    'button' => ['label' => 'Join our Discord', 'url' => 'https://example.com/discord'],
    // Replaces single texts, for example 'welcome.heading' => 'Hello, {first_name}!'.
    // With a plural: 'flights.hours' => ['one' => 'hour', 'other' => 'hours']
    'texts' => [],
];
```

Also in `custom/`: `theme/` (`logo-light.svg` and `logo-dark.svg`), `lang/` (whole new languages, with placeholders such as `{first_name}` and `{va_name}`) and `slides/` (extra slides). Browsers can't open this folder, so a PHP script sends them the files they need, and only files that are on a fixed list.

- Validate every setting on the server, wherever it comes from, and show clear errors to the owner or staff, never to pilots and never with the value.
- Ship neutral default colours and several contrasting colour pairs for fictional VAs in demo mode.
- Protect `custom/` as described in section 12 and SECURITY.md.

### Updates

Staff start every update and every rollback in the console. Nothing is ever installed automatically.

**Checking**

- Our server reads the list of published releases from this project's GitHub repository, `vAMSYS-Debrief`, when staff open the console, at most once a day, and for "Check now". Never because of a visit, and never from the browser. Ignore drafts and pre-releases.
- GitHub allows 60 such requests per hour for each server address, and on shared hosting many websites share one address. "Couldn't check" is therefore normal now and then, and says so calmly.
- The "Version" row shows the installed version and one state:

| State | When |
|---|---|
| Up to date | The complete list contains the installed version and nothing newer |
| New version available | The list contains a newer version |
| This version was withdrawn | The list is complete and valid, has at least one release, and the installed version is missing. A band at the top of every console page, which can't be closed. If a newer version is there, it offers that one; otherwise "Go back to version X", the latest earlier release that is still published and safe. Turning Debrief on then asks first |
| Couldn't check | An error, timeout, rate limit, or an empty, broken or incomplete list. Changes nothing and never counts as withdrawn. A version that was already known to be withdrawn stays withdrawn |
| Development copy | The installed files don't come from a release. Updates are off |
| Updates switched off | The VA switched the updater off |

- **Before installing,** show the version, the release notes as plain text, and clear warnings about a newer PHP version, a privacy policy change or other manual steps. The warnings, and the note that a version fixes a security problem, come from the signed information, because release notes can be edited later on GitHub. So the check also loads the signed information of a newer release. If its signature is wrong, say "Couldn't check".
- **An update can skip versions.** It always installs the newest one, which contains everything of the versions between. The dialog shows the notes of every skipped version under its own heading, newest first. The signed information of a release repeats the warnings of all earlier versions (`earlier`), and the console shows those that are newer than the installed version, each with its number. A security fix in a skipped version counts, too. Versions before 0.12.0 don't know this yet, and show only the newest release.
- Updates and rollbacks need Debrief to be off, and it stays off afterwards, so staff can test first.
- **Going back** is offered only when the installed version was withdrawn. Each release states the oldest version that is still safe. Never go below the highest such value this installation has seen. If no safe version is left, tell staff to keep Debrief off and wait for a fix.

**Installing.** Each version has its own folder, and one small file says which one is active (section 12). Switching means replacing that one file, which either happens completely or not at all. Every step is a short request of its own, is written down before it starts, and can be repeated.

1. Check the session, the request token, the origin and the confirmation. Take the lock, so only one update can run.
2. Check the PHP version, free space and permissions. If the app may not change its own files, don't ask for looser permissions: explain how to install the ZIP by hand.
3. Download the signed information and its signature, check both, then download the ZIP and check it. Compare every file in it with the list inside the release. Only then unpack, into new folders next to the active version.
4. Copy the settings, the look and the secret to a protected backup.
5. Put the new start files into `public/`, and switch to the new version.
6. Test it. The browser opens the new version like a visitor, because many hosts don't let the server ask itself, and the server runs the security check. If the new version doesn't start, or the security check finds something that was fine before, switch back and restore the settings. **Until the test is over, the version before stays in charge:** `app/testing.php` names it, and the console's requests with `?previous` still go to it. So a broken new version can't stop its own removal.
7. Delete older versions, except the previous one, and start files in `public/` that the new version no longer has. Delete only what is on the old release's own list and unchanged; report everything else, and never overwrite a start file that somebody changed.

Files beside `app/` and `public/`, such as `.htaccess`, never change in an update. If one has to, it is a manual step in the signed information.

Progress is written down before every step. The console continues or undoes an interrupted update. If the console doesn't open, `docs/RELEASING.md` explains the repair by hand: put the previous version number back into one file.


## 9. Look and behaviour

**Who designs.** Agents make the design directly on the owner's design canvas, and the owner approves it. The approved designs are the pictures in `docs/design/` and the files in `docs/design/source/`. Some slides and screens have no drawing there. The owner approved them as they are built, and they are listed below. Everything new, and every visible change, needs a design first. The rule is in `AGENTS.md`.

**Direction: Livery.** The VA's colours fill the screen like paint on an aircraft: large flat areas, one sweeping curve with a white line, and very large numbers. Curves and rounded bars are the recurring shapes. The big numbers flip into place like an old departure board.

**No tail fins (owner's decision of 2 January 2027).** The app has none any more, and nothing new may use one. Some older pictures and files in `docs/design/` still show them. For "Welcome", "Aircraft" and "Pilot title", this picture replaces them:

![Welcome with a runway, Aircraft with parked aircraft, Pilot title with a rosette](design/slides-without-fins.png)

On these three slides, the drawing stands on the bottom edge and gets the room that the text leaves free, so no text ever stands on it. On a very low window, "Aircraft" scrolls so that the aircraft stay recognisable.

![Three Livery screens](design/livery.png)

The same screens in other VA colours: [design/livery-colours.png](design/livery-colours.png). All names and numbers are made up. The exact shapes, sizes and colour calculation are in [design/source/](design/source/README.md), as plain HTML that opens in a browser. The other slides follow the same language.

- **Typeface:** Archivo, self-hosted, in heavy weights for numbers and headings. Check and include its licence.
- **No gradients, shadows or stock pictures.** Flat shapes drawn in SVG.
- **Alternate** primary, secondary and white backgrounds from slide to slide, so the story has rhythm. Two neighbours never have the same one, also when slides are skipped. One exception: flights and the map are both drawn with primary on top, so they match if everything between them is switched off.
- **Flipping digits** run once per slide, take under 1.5 seconds and are skipped with reduced motion.
- **One progress bar segment per active slide.** The pictures show 15, the number of slides that are on by default.

### Map of the year

![Regional pilot, worldwide pilot, after turning, few flights, other colours, and the saved image](design/map.png)

![The sign, zooming, airports close together, the keyboard, several sizes and colours](design/map-zoom.png)

The look is approved. In `map.png`, the small text at the bottom left is the old version. `map-zoom.png` replaces it. The README in [design/source/](design/source/README.md), "Map: the sign and zooming", is binding for every detail. `map.html` in [design/source/](design/source/README.md) works, unlike the other files there. The app takes over its drawing and maths from `globe.js`, adapted to our code style.

**The picture**

- Always a globe (orthographic projection), never a flat map. The first view zooms to the area the pilot flew in, or shows the whole globe for worldwide pilots. The first view never goes closer than `bestView()` allows, so the area stays recognisable. It is also the smallest size: pilots can only zoom in from it, and back.
- **Room for the zoom buttons:** if an airport would be under them in the first view, that view moves or shrinks until it isn't. The whole globe stays where it is.
- Every route is a great circle, never a straight line. From directly above, great circles look straight, so the globe is always seen at an angle, and the lines are raised like a flight.
- One line for each route, in both directions together. Thicker means more flights.
- A ring marks the main base. The base and the most flown airports have their code, up to 7 and more after zooming in, on the side facing away from the base. Leave out a code that would cover another one or an airport.
- At the bottom: the number of different routes, and the most flown one.
- The lines draw in one after another. With reduced motion, the finished map is there at once.
- Colours: see "Map" in the table below. The land is Natural Earth, which is in the public domain; the source is named in `globe-land.js` and the README. No map service, tiles, library or other third-party request.

**Turning it**

- Dragging turns the globe in every direction, with touch and mouse. A drag counts only if it starts on the globe itself, below the heading and above the curve, and after about 6 pixels. So a tap still changes the slide, and swiping on the heading, beside the globe or at the bottom works as usual. A drag on the globe never changes the slide.
- Turning pauses the story until the pilot continues it.
- The globe can be focused with the keyboard. The arrow keys then turn it, and everywhere else they change the slide as before.
- **The sign:** a hand in a circle with the text "Drag to look around, pinch to zoom", or "scroll to zoom" with a mouse. When airports are on the far side, it says "Drag to see 2 more airports" instead. After 0.8 seconds, the hand moves to both sides twice and the globe follows it a little. That doesn't count as turning, so the story goes on.
- The sign ends with the first drag, pinch, wheel, key or button, and never comes back on this visit to the slide.
- After turning or zooming, "Reset view" stands in its place and brings back the first view. Then only the text about airports on the far side comes back, without the hand.
- After a drag, the globe rolls on a little, but not with reduced motion.
- Turning only redraws the picture. It loads nothing, sends nothing and isn't remembered. Draw only while something moves, so old phones stay smooth.

**Zooming**

- With two fingers, the mouse wheel, the buttons "Zoom in" and "Zoom out", or the keys + and - while the globe has the focus. The closest view shows about 500 nautical miles from edge to edge. The buttons go there in equal steps.
- Two fingers and the wheel keep the place under them where it is, and two fingers can turn the globe at the same time. One finger must be on the globe, and the other may be beside it, in any order. When one is lifted, the other goes on turning. Two fingers are never a tap or a swipe.
- The buttons and keys go to the main base, or after turning to the airport nearest to the middle, so nobody ends in an empty sea.
- Zoomed in, the globe stays tilted, so great circles never look straight, and the horizon stays below the heading.
- Zooming pauses the story, like turning. The wheel counts only over the globe, and doesn't scroll the page there.
- At the closest or smallest size, the button that does nothing has a dashed border and stays focusable. A press on a button is never a tap on the slide.
- **Focus order:** globe, "Reset view", "Zoom in", "Zoom out", then the rest of the story. When "Reset view" is pressed with the keyboard, the focus goes to the globe, because the button disappears. A mouse never focuses the globe.
- **Reduced motion:** the sign stands still, and every step of zooming and "Reset view" happens at once.

**When it is skipped:** without airline data, with fewer than 2 airports, without a position for the main base, or when the positions are missing for too many flights (the coverage limit in section 6, counted over flights whose two airports are both known).

**Special cases**

- **Main base on the far side:** with airports all over the world, the first view could hide the base. Turn it just far enough to show the base. Example: two airports on exactly opposite sides of the Earth would otherwise both be on the edge.
- **Exactly opposite airports:** every direction is equally short. Always choose the same one, so the picture doesn't change.
- **Flights back to the same airport** have no line, but the airport is on the map.
- **Airports without a position** aren't drawn. Their routes still count in the number at the bottom.
- **One route:** the text says "route" instead of "different routes", and shows its airports without "Most flown".

**Saved pictures** always show the first view, without the sign and the buttons. It is the same view as on the slide, so it also leaves the room for the buttons. Only codes may stand in that room, because no button covers them there. If airports are on the far side, they say "2 airports beyond the horizon".

**Screen readers** get a text with the number of routes, the most flown one and the main base. Nothing important is available only by turning or zooming the globe, so nothing is announced then.

**What the browser gets:** for each airport its code, position and number of flights, and for each route its two airports and number of flights. No dates, times or single flights. Never request the recorded path of a flight (`GET /pireps/{id}/positions` and `/profile`).

### Saving and sharing

![All slides in one picture: 15 slides, 20 slides with a long name, and without the name](design/all-slides.png)

![The panel and the saved image](design/saving.png)

The look of the panel and of the summary is approved. Exact shapes are in [design/source/](design/source/README.md): `share-panel.html` and `saved-image.html`. In `saving.png`, the PDF pages and the texts of the two buttons are out of date. The owner approved the picture with all slides on 2 January 2027, after seeing it with real flights. In `all-slides.png`, the texts below the flight hours are out of date: they say "flight hours" and "in the cockpit" now.

- **Panel "Keep your Debrief".** "Save and share" on the last slide opens it over the darkened slide: title, close button, "Show my name" (on by default), "Share the summary", the quieter "Share all slides as one picture", and the note that the file stays on the pilot's device. The last slide itself gets no extra buttons. The saved pictures are drawn by our own code (`draw.js`), which reads the finished layout from the page. It knows only what our slides use, so a new kind of shape or style needs a test there. The globe is already a canvas and is copied as it is.
- It works with a keyboard and a screen reader. The focus moves into it, stays there, and returns to "Save and share" when it closes. Escape closes it. The slides are paused while it is open.
- **The summary:** a PNG in the proportions of a slide. Use the phone's share menu where available, and a download otherwise. The same goes for the other picture.
- **All slides in one picture:** one PNG for chats and social networks, in the same look as the slides. Every slide of this pilot's story is in it, in order and in its final state. The guess slide shows its answer. Show the progress, because this can take a few seconds on a phone. If a browser can't do it, hide the button.
- **Its layout:** three rows that are always full. At the top left is a title in the primary colour, with the logo or name of the VA, the year, and "Alex's Debrief". The slides follow in their order, and the summary is at the bottom right, four times as large, so it can be read in a small preview, too. The title is 2 to 4 slides wide, just as needed to leave no gap for any number of slides. The ground is the pale tint of the darker colour, so that primary, secondary and white slides all stand out.
- **Its size:** each slide is 390 × 844, with 24 between them, 48 around them and round corners, drawn at 1.25 times that size. 15 slides make 3713 × 3345 pixels and about 1.5 MB. It never has more than 15 million pixels, because some phones refuse more than 16.7 million. It is the same on every screen.
- **Without the name:** with "Show my name" off, the name is nowhere in the picture or its file name. Every text with a name has a version without it (`.no_name` in the language file). A translation that lacks one falls back to the English version, never to the one with the name.
- File names contain the VA and the year, such as "Example Virtual Debrief 2026" and "Example Virtual Debrief 2026 - All Slides", but never the pilot's name.
- All of them are made in the browser only: nothing is sent, no libraries, and the same Content-Security-Policy.

### Link preview

![The picture with a name, a logo, other colours and a very long name, and how other apps may show it](design/link-preview.png)

What apps such as Discord show for a link to Debrief (owner's choice of 2 January 2027). Only the page for pilots has it.

- **The text** is the same whether Debrief is open or closed (owner's decision), because these apps keep an old preview for a while: `link.title` and `link.text` in the language file. The VA can change both, and `link.picture`, the line in the picture.
- **The picture** is laid out with 1200 × 630 and drawn twice as large, so that a logo stays sharp when an app makes it smaller: the title of "All slides in one picture", with the name or logo of the VA, the year and "Your Debrief". It never shows anything about a pilot. A long translation gets smaller, so that it ends before the plane.
- **The browser of a staff member draws it** (`link-picture.js`), because most apps want a PNG, and our server can't draw with our font. That happens by itself when the console is opened, and after a change of the look, the texts or the main switch. It needs PHP's gd extension, which draws it again, like a logo.
- **Out of date means not shown.** `LinkPicture.php` compares the name, colours, logos, year and text with the saved picture. If one is different, other apps get only the text until staff open the console again.
- The addresses in it come from the redirect URI in the settings, never from the request.

### Setup page, console settings and "Version" row

![Setup page](design/setup.png)

![Console settings](design/console-settings.png)

![Choosing activities](design/console-activities.png)

In `console-settings.png`, the part "Activities" is out of date. `console-activities.png` replaces it.

![Version row, update dialogs and results](design/version.png)

The look is approved, also [in other colours](design/console-colours.png). Every screen and state is in `setup/`, `console/` and `version/` in [design/source/](design/source/README.md). The README there is binding for movement, focus order, errors, screen readers and screen widths. In short:

- Phone and desktop are one page: the phone layout below 1000 px, and from 1000 to 1160 px the desktop layout with the preview behind its button.
- **States have a shape, never only a colour:** a tick in a circle is fine, a triangle a warning, a cross in an octagon a problem, dots in a dashed circle waiting, an "i" a note, a padlock locked. There is no red here, also not in the rows that were built earlier. The only red in the app is a wrong answer on the slide "Guess first".
- Boxes have three strengths: filled for a problem, outlined for a warning, pale for everything else.
- Buttons that can't be used have a dashed border, stay focusable, and the text nearby says why.
- The live preview is beside the form on a desktop, and behind "Show the preview" on a phone. It shows the slide that belongs to the field in use.
- Unsaved changes show a bar at the bottom of the window that never covers the focused field.

**Not drawn, so approved elements are reused unchanged:**

| State | Reuses |
|---|---|
| Entering a new secret in the console | The fields, help, "Test" and results of setup step 5, inside the pale box of the "Airline data" row |
| Leaving a section with unsaved changes | The dialog "Remove the secret?", with the text "Leave without saving? Your changes will be lost." and the buttons "Stay" and "Leave" |
| Security check running or failed in the console | Symbol and text as in the setup summary, in the existing row |
| Trying to turn Debrief on while a check fails or the VA name is missing | The problem symbol with the reason below the switch |
| A text with a plural | Two fields "Your version", labelled "One" and "Several" |
| Debrief is on, before the opening or after the closing date | The texts that are already built |
| Something was saved | The button itself says "Saved!" for about 4 seconds, or until the next change. This is the same for every button that saves, also in the bar at the bottom, where it replaces the drawn tick with "Saved." (owner's decision) |
| Saving a new secret in the console | The buttons "Cancel" and "Save" below the result of "Test" |
| Consent texts and the privacy policy link while Debrief is on | The locked text, because they are part of what pilots agreed to |
| Going back while Debrief is on | The dialog for going back, with "Turn Debrief off first." in place of "Debrief stays off afterwards, so you can test it first." |
| Going back is running, and has finished | The same steps and result as for an update, with the number of the earlier version |
| "Undo" after an interrupted update | The result "That didn't work, so version 1.2.3 is back.", without a reason. Until then, both buttons have a dashed border |
| A new version with warnings that can't be installed yet | The warnings, then the problem right above the buttons. If PHP is too old and Debrief is on, only PHP is named, because turning Debrief off wouldn't help |
| The version was withdrawn, and a newer one is there | The band and the row, with "Version 1.3.0 was withdrawn. Please install version 1.3.1." and the button "See what's new" (owner's decision) |
| Turning Debrief on with a withdrawn version | The dialog "Remove the secret?", with the title "Turn Debrief on anyway?", the text of the band, and the buttons "Cancel" and "Turn on" (owner's decision) |
| Why an update didn't work | "The download was incomplete." can also be one short sentence about GitHub, free space, file permissions, PHP, or what the security check found |
| Turning Debrief on during an update | The reason below the switch: "Finish or undo the update first." |
| A title rule was removed, or never used | "Add a rule" opens the list with "Add" (owner's decision; drawn as "Add again"). On a phone, the button appears only if a rule is missing |
| Ten or more title rules | The number column of the slides list, because two digits don't fit into the drawn one |
| The airline's totals of the year are missing, while "You and the airline" is on | The warning for missing airport positions, with the text "The airline's figures for 2026 are missing. Download again to compare pilots with the airline's average." The button stays "Download now" |
| Two times of a title rule that don't fit together | The message below the second number: "Use a number higher than 90." |

Date fields, drop-down lists and the colour picker are the browser's own, so dates appear in the format of the person's browser, not as drawn.

### You and the airline, and the line with a comparison

![The slide with both facts, one fact, long texts, other colours, and the line on five slides](design/airline.png)

The README in [design/source/](design/source/README.md), "You and the airline, and the line with a comparison", is binding for every detail. In the app, `field.js` places the aircraft, and `layout.js` measures the texts and makes room.

In `airline.png`, the bars on white slides have their old colour. `bars.png` below replaces it.

- **With the line, a slide starts as high as in its drawing. Without it, it stays as it was.** The drawings of Flights and hours, Distance and Longest flight start 24 to 36 pixels higher than the app, and the boxes of Cargo stand 12 pixels higher.
- **Not drawn:** a phone on its side. There, the numbers stay large, and the slide scrolls.

### Bars in the airline's colours

![Airports, online networks and distance on white, and the busiest month on every background, in several colours](design/bars.png)

Chosen by the owner on 2 January 2027. Before, bars on white slides and the quiet months were a mix of a VA colour with white or black, which looked like a colour that the airline doesn't have. The rules are in the table of calculated colours below.

### Debug tools

![The check step by step, its answers, no secret, and Debrief on](design/debug-tools.png)

Approved by the owner on 2 January 2027. Every state is in [design/source/](design/source/README.md). While Debrief is on, the page uses the same box with a padlock as the settings, so its text is a little larger than drawn. What is checked is in section 5.

### Approved as built

These have no drawing in `docs/design/`. The demo shows what they look like, and the owner approved that. Don't change their look without a new design.

| Slide | Idea |
|---|---|
| Distance | The total above a large flat circle for the Earth, with a plane flying a white line around it |
| Passengers | One huge number over rows of rounded cabin windows |
| Airports | The number visited, the main base as a large airport sign, and the top 3 as the bars of the aircraft slide |
| Guess first | Three large rounded bars as buttons; the right one fills with colour. A wrong answer turns red, unless the red is too similar to one of the VA's colours, such as red, orange, magenta or brown. It then has only its border, as before (owner's decision of 2 January 2027). The text says it in both cases |
| Activities | One luggage tag for each activity, with a tick if completed |
| All activities | The number in large, the top activity as a ticket that comes in from the right with its banner, and the kinds below |
| Busiest month | The month's name across the screen, above twelve bars with one highlighted. Its colours are in the table below |
| Records | Two areas split by the curve, like the flights slide |
| Longest flight | Two airport codes joined by one sweeping arc, with the time below |
| Smoothest landing | The curve flattens into a runway line beneath the number |
| Thank you | The staff message on a calm, flat area with the logo |
| Consent, loading and messages | The same style but quieter, with the parked or flying plane |
| Cargo, online networks, badges | Stacked containers; the bars of the aircraft slide; a list of round badges |

Also approved as built:

- **Around the slides:** the pause button in the header, the arrows beside the slide on a desktop, the grey background there, and the change from one slide to the next
- **Queue:** how "You're next" and the note about a lost connection look, and the sentence about the vAMSYS page above "Log in with vAMSYS"
- **Logo:** its place and size in the header, and its white or dark shape when only one logo exists
- **Long names:** the airport code with a small name below it in the bars, and two lines for long aircraft names
- **Panel:** the messages about progress
- **Console:** the message below the main switch while Debrief is turned on or off. It uses the approved line with the "Checking" symbol
- **Staff console:** the question before turning off, and the logo fields after a choice
- **Colours:** the neutral pair until a VA sets its own (`#24425c` and `#c9d6df`)
- **Pages without a VA look:** the list of wrong settings. "Debrief isn't set up yet" is replaced by the setup page in phase 3
- **Small things:** the browser tab icon, and the double ring around the focused element. The map has its own approved focus outline, so there are two styles now

### Closed screen and staff console

![Closed screen](design/closed.png)

**Closed:** a parked plane on its stand, seen from above, with the lead-in line in the secondary colour. Two texts: "The {year} Debrief isn't open yet" with the opening date, if one is set, and "The {year} Debrief has landed" after it has closed. There is no button, although the picture shows one: the VA itself gives its pilots the link, so nobody needs a way back to its website (owner's decision).

![Staff console](design/staff-console.png)

**Console:** the status is the largest thing on the page, next to one large switch. Turning it off asks for confirmation only while pilots are waiting or loading. Real date and colour fields. It must also work on a phone. The settings and the "Version" row have their own designs, see above.

### Waiting screens

![Waiting in the queue, and your turn](design/queue.png)

**Waiting: "You're in the holding pattern."** The number of pilots ahead is the largest thing on the screen, inside a holding pattern seen from above. The pilot's own plane is larger and in the secondary colour. Give it a white outline if the two VA colours are too similar. Up to 4 planes fly ahead of it, however long the queue is.

- Use the correct wording: "12 pilots ahead of you", "1 pilot ahead of you", and "You're next" instead of 0.
- Show the time in rough steps: "Less than a minute", "About 2 minutes". Never a countdown, because it can't be exact.
- The number never goes up. Flip the digits when it changes.
- The planes circle slowly. With reduced motion they stand still.
- "Leave the queue" gives up the place and goes back to the start.
- If the connection drops, say so and keep trying.

**Your turn: "You're cleared."** Shows how long the place is kept, and the button to log in. Don't redirect automatically, because the pilot may be in another tab. Change the page title to "Your turn", so it can be seen there.

- Announce changes to screen readers, but not on every check: only when the number changes, at most every 30 seconds, and always when it's their turn.
- If the time runs out, explain it kindly and offer a new place in the queue.

### Behaviour

- Mobile first. On desktop, a centred portrait card.
- **Consent screen:** both answers always stay on the screen, at the bottom, and only the text above them scrolls. The text grows with the slides in use, so this must hold for the longest one and the smallest window. If the text doesn't fit, it is first set a little tighter: at most 15 instead of 16 design pixels, never below 14 real ones. Only if that isn't enough, it scrolls. Then a line above the buttons shows that there is more, and the keyboard can reach the text. On a phone on its side, the two buttons stand side by side.
- **Aircraft on lines and bands** are placed by calculation, from the curve they follow (`planeOnLine` and `planeOnBand` in `shapes.js`). Never place one by eye: the backdrop stretches with the screen, so it would fit only one phone. A thin line has a gap for the aircraft.
- **The title of the tab** is the page title from the settings and the VA's name, such as "Your 2026 Debrief – Example Virtual". If the page title has the name already, or `{va_name}`, it isn't added again.
- **Focus frame:** everything that can be used has one. Headings that get the focus only for screen readers have none.
- **The bars of the browser,** such as the one with the time and battery on a phone, have the colour at the top of the slide or page (owner's decision). Older versions of Safari and most other browsers use `theme-color`. Safari since iOS 26 uses the background of the page, so `browser-bar.js` sets both. On a live iPhone, in Brave and Safari, the bar sometimes stayed white after the login at vAMSYS until the first slide came, and at other times it was right (2 January 2027). The cause isn't proven. Our best guess is that it misses the colour while the page is loading, and keeps the old one until it sees a change. So the server already gives the page of a pilot its background colour, and shortly after a page has loaded, the colour changes by one step for a moment, which nobody can see. Whether this helps still has to be checked on an iPhone. The window that apps such as Discord open on an iPhone with iOS 26 can show another colour: on the map, a darkened secondary colour instead of the primary one, although both values were right (seen once on 2 January 2027). It isn't known yet whether it keeps the colour of the slide before or takes the one at the bottom of the page. Only the app and iOS decide this, so nothing was changed.
- Progress bars, auto-advance, tap left/right, hold to pause, swipe, arrow keys, and a visible pause button.
- Original design: no Spotify branding or copied layouts, and don't use the word "Wrapped".
- Respect `prefers-reduced-motion`. Target WCAG 2.2 AA, with keyboard and screen-reader support.

### Colours

A VA sets only `primary` and `secondary`. Every other colour is calculated, so any pair stays readable and nobody has to choose text colours.

| Colour | Used for | Rule |
|---|---|---|
| Ink | Text on white | The darker of the two VA colours, mixed with black until its contrast on white is at least 9:1 |
| Text on primary, text on secondary | Text on coloured areas | White if its contrast is at least 4.5:1, otherwise ink, otherwise black |
| Soft | Labels on white | Ink mixed with 20% white |
| Button | Main button on white | Primary if its contrast with white is at least 3:1, otherwise ink |
| Track | Unfilled progress bars, and single cabin windows on white | The area's colour mixed with 35% of its text colour |
| Bars on white, and text on them | The second and later bars, and the line with a comparison, on a white slide | The VA's colour that the large shape on the slide doesn't have. If its contrast with white is below 1.3:1, the colour of the large shape. Text as on every area |
| Busiest month | The best month, and the other ones | On a coloured slide: white among bars in the VA's other colour. On white: the button colour among "bars on white". Where the two would look too similar (less than 0.18 apart in OKLab), or white can't be seen on the area (below 1.3:1), the other months get the track colour, and the best one the VA's other colour |
| Map: land | Land on the globe; the sea is primary | Primary mixed with 16% of its text colour. If text on it would fall below 4.5:1, mixed with 16% of the opposite (black or white) instead |
| Tint | Calm boxes, locked fields and the chosen option | Ink mixed with 92% white |
| Line on primary, and text on it | Lines, buttons and symbols on primary in the setup and the console | Secondary if its contrast with primary is at least 3:1, otherwise the text colour on primary |
| Text on reversed areas | The current section, and the button in the band for a withdrawn version | Ink if the area is white, otherwise white |
| Field | The aircraft of the others on "You and the airline" | The colour of the lower area mixed with 35% of its text colour |
| Own | The pilot's own aircraft there | The VA's other colour if its contrast with the lower area is at least 3:1, otherwise the text colour |
| Map: routes | Routes on the globe | Secondary if its contrast is at least 3:1 with the sea and 2.4:1 with the land, otherwise the text colour on primary |

- Contrast is the WCAG 2 contrast ratio. Text must always reach 4.5:1. A prototype of these rules held that for 50,000 random colour pairs.
- Separate areas of primary and secondary with a white line, so similar colours can still be told apart.
- Never use a fixed colour in a slide, except white. Use the calculated ones.
- The summary image uses the same colours.
- Accept hex and RGB: `#00594F`, `00594f`, `#05F`, `0, 89, 79`, `0 89 79` and `rgb(0, 89, 79)`, in any letter case and with extra spaces. Each RGB number must be a whole number from 0 to 255.
- Also offer the browser's colour picker. Show the recognised colour at once, and save it as six-digit hex.
- Refuse everything else, including colour names and transparency, with a message that shows both formats.

## 10. Security

The full rules, the checks in the console and the remaining risks are in [SECURITY.md](SECURITY.md). In short:

- HTTPS only. Show a setup error otherwise.
- Strict Content-Security-Policy: own origin only, no inline scripts, no framing.
- Hardcode the vAMSYS host, and GitHub's for updates. Accept only the values listed in section 3 from the browser, never URLs or paths, so the server can't be used as a proxy.
- Accept the POST only from the app's own origin, as JSON, with a size limit.
- Only one airline data download can run at a time.
- Verify TLS certificates and don't follow redirects on API calls. Downloads of releases may follow redirects, but only to a fixed list of GitHub hosts.
- Use the Operations API secret only for the airline data download, its test, and the owner's check in `tools/`. Treat it as sensitive: even a read-only client can read pilot data.
- **Staff session:** new session ID after login; cookie with `Secure`, `HttpOnly`, `SameSite=Strict` and a path limited to Debrief's own folder; a token against forged requests on every action; no caching.
- Every staff action is checked on the server, not only hidden in the page. Limit repeated login attempts through the request reserve.
- The console and the setup page never show the Operations API secret.
- Nothing can be set up without the setup code, and nothing installed without a valid signature. There is no way to skip either.
- Uploaded logos are kept in `var/` and sent by PHP with a fixed image type and `X-Content-Type-Options: nosniff`.
- Show no error details to pilots.

## 11. Build phases

1. **Plan.** Read the documents and report problems or contradictions. Propose the file structure. *Done and approved on 1 January 2027.*
2. **Demo mode.** Made-up pilots, all slides, several colour pairs, the waiting and closed screens, and the console's appearance, without login. *Built.* Added afterwards, in this order:
   1. A check by the owner whether the real API sends the landing G-force. *Done on 1 January 2027: it doesn't (section 6).*
   2. Saving and sharing (section 9). *Built.*
   3. The map of the year, from its approved design (section 9). *Built and approved.*
   4. The setup page and the console settings, from their approved design (section 9), with every state in demo mode. *Built and approved.* They replaced the page that created a `config.php`.
3. **Consent, queue, login, live data, staff console, setup page and airline data download**, tested only against mock responses. *Built. The owner's live test is under way: the setup, complete visits, the airline data and updates work.* **Stop until the owner is happy with it.**
4. **Updates and hardening.**
   1. The "Version" row and its dialogs, from their approved design, with every state in demo mode. *Built, and seen by the owner.*
   2. Updates, rollbacks and the release script, tested only with a fake GitHub and throwaway keys. *Built.* The first release is 0.9.0, for the owner's live test.
   3. Fix what the live test shows, and complete the tests in TESTING.md. *The tests were compared with TESTING.md on 2 January 2027, and the missing ones were added.*
   4. The console page "Debug tools" for the check of the vAMSYS API, and the picture and text that other apps show for a link to Debrief, from their approved designs. *Built.*
   5. Then have the finished code reviewed separately, as described in SECURITY.md.
5. **Release.** Installation guide for VA owners (*written, in the [README](../README.md#installation)*), final check of GDPR.md against the finished app, version 1.0. Only the owner signs and publishes it, as described in [RELEASING.md](RELEASING.md).

## 12. Structure and tests

**One folder.** The owner uploads one folder, and everything is inside it:

```
debrief/
  .htaccess        sends every request to public/
  public/          the only part meant for the web
    start.php      reads which version is active, and starts it
    index.php      start page, also handles both returning logins
    api/           queue.php, visit.php, staff.php, setup.php, asset.php, demo.php, health.php
    staff/         staff console
    setup/         setup page
    assets/1.2.3/  css, js, fonts, slides, demo data of each version
  app/
    active.php     the active version number, and nothing else
    testing.php    only during an update: the version before
    1.2.3/         src, slides, lang, pages, VERSION and files.php, the list of all files
  bin/             names.php, the optional download from the command line
  custom/          the VA's own files; updates never touch it
  var/             files written by the app; updates touch only their own
```

The `.php` files in `public/` are only a few lines long and all call `start.php`. It reads the active version, accepts nothing but a version number, and starts the page in that folder. The previous version stays next to it, so going back is one small change. In this repository, `src/`, `slides/`, `lang/`, `pages/` and `VERSION` are at the top and `public/assets/` has no version folder; the release script sorts them as shown. A release has no `custom` or `var` folder, so nobody overwrites their settings. The app creates `var` itself.

- **Best:** point the subdomain to `debrief/public`. Nothing else can then be reached from the web.
- **If the host can't do that:** point it to `debrief`. The `.htaccess` file sends every request to `public/`. This works on Apache and LiteSpeed.
- **On any server,** the files outside `public/` also show nothing when opened: they only return values or stop at once. The security check tests this with a real request and keeps Debrief off if it fails.

**Slide modules.** The core finds a slide by its folder name. The PHP part chooses the data, and the JavaScript part (`public/assets/slides/<id>.js`) draws it. Both parts of an extra slide are in `custom/slides/<id>/`.

```php
interface Slide {
    /** @return list<Need> for example Need::Pireps, Need::Bookings, Need::AircraftNames */
    public function needs(): array;
    /** Finished values for the browser, or null to skip the slide. */
    public function data(YearStats $stats, SlideContext $context): ?array;
}
```

```js
export default {
  tones: ['primary', 'secondary', 'white'], // backgrounds it can use; the core avoids repeats
  seconds: 6,                               // null waits for a tap
  render(root, data, ctx) {},               // ctx: t(), tone, reducedMotion
  describe(data, t) {},                     // text for screen readers
};
```

`needs()` also sets the vAMSYS permissions, the consent text and the expected requests per visit, so these always match the slides in use.

**Tests.** `php tests/run.php` runs everything, without Composer or npm: PHP tests with a fake vAMSYS and a fake GitHub, JavaScript tests with Node's built-in test runner, and browser tests with an installed Chrome or Edge. It reports clearly which tests it had to skip. The real addresses of vAMSYS and GitHub are fixed in the code and are not settings.

## 13. Open questions

- Everything in the unverified list in VAMSYS-API.md.

- The time limit for requests on the owner's hosting, and whether a service such as Cloudflare is in front of it.
- Who checks the consent approach in GDPR.md before launch.
