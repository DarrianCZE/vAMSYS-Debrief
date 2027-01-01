# Design

Status: design approved by the owner on 1 January 2027. Nothing has been built yet.

| Review step | Status |
|---|---|
| 1. Story and slides (sections 6 and 7) | Approved |
| 2. Look (section 9) | Approved |
| 3. What each VA can change (section 8) | Approved |
| 4. Technical side and GDPR (sections 3, 4, 5 and 10, and GDPR.md) | Approved |

## 1. Goal

A pilot opens the page, logs in with vAMSYS and taps through a short, personal story of their flying year at that VA. Any VA owner can install and brand it without programming.

**Not in version 1:** airline-wide rankings ("Top 5% of pilots"), comparisons between pilots, history across several years, server-side image or video creation. Rankings are out because they need either stored totals or a download of every pilot's flights on each visit.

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
| 12 | A settings page creates the configuration file for the technical setup, slides and texts | VA owners may not know PHP |
| 13 | Nothing is loaded until the pilot agrees on a consent screen | Owner requirement; consent is the legal basis. See GDPR.md |
| 14 | Flights are not stored, not even without names | A flight that can be linked back to a pilot is still personal data. See GDPR.md |
| 15 | A queue before the vAMSYS login shares out the request limit | Owner requirement; many pilots will open Debrief just after it is announced |
| 16 | Debrief shows only the last full calendar year and is off by default. Staff turn it on for a limited time | Owner requirement; it is a yearly event, not a permanent service |
| 17 | A small staff console, with vAMSYS login and a list of allowed pilot IDs | The Pilot API doesn't say who is staff. The console can't change the technical settings or see pilot data, which limits the damage if a login is misused |
| 18 | Only airports, fleets and aircraft are downloaded, no routes and no flights | The slides don't need routes, and flights are personal data. See GDPR.md |
| 19 | VA name, logos and colours are set in the staff console | Owner requirement; staff can change them with a live preview, without touching files |

## 3. Flow

If Debrief is closed, visitors see only the closed screen. The server then refuses every step below, apart from staff testing with their own account.

1. **Consent screen.** Says what is loaded, why, and that it isn't stored, with a link to the VA's privacy policy. Buttons: "Agree and continue" and "No thanks", equally easy to find. Before the pilot agrees, nothing is requested from vAMSYS.
2. **Queue.** After agreement, the browser gets a place in the queue (section 5). If there is room, the pilot continues at once and never sees the waiting screen.
3. **Login.** When it is their turn, the browser creates `state` and the PKCE verifier and redirects to vAMSYS, which shows its own permission screen.
4. **Callback.** The browser checks `state`, removes the code from the URL with `history.replaceState`, and deletes the temporary values.
5. **One POST to our server**, with the code, the verifier, the queue ticket, the time zone name and the version of the consent text the pilot agreed to. The server refuses the request if that version is missing or not the current one, or if the ticket isn't valid. While the request runs, PHP:
   1. exchanges the code for an access token and ignores the refresh token
   2. fetches the pilot's name, PIREPs, bookings and activity progress, as far as the slides need them
   3. calculates the statistics
   4. adds names from the stored names file
   5. returns only the finished slide data
6. **The request ends.** Token and raw flights disappear with the PHP process.
7. **Slides.** The browser holds the slide data in JavaScript memory only. Closing or reloading the page discards it, and a new login is needed.

"No thanks" goes to the VA's website. Refusing at vAMSYS leads back to a friendly page.

Stream progress to the browser as newline-delimited JSON, so the loading screen can show real steps. Some hosts buffer output, so it must also work when everything arrives at once.

## 4. Data storage

| Data | Where | Until |
|---|---|---|
| `state`, PKCE verifier and queue ticket | `sessionStorage` (the only exception) | The callback has read them, or the pilot leaves the queue |
| Queue: random ticket numbers, times and status | `var/` on the server | The visit is done, or the ticket expires within minutes; contains no pilot data |
| Access token, raw API responses | PHP process memory | The request ends |
| Operations API token | PHP process memory of the names refresh | The refresh ends |
| Names file: airports, aircraft types, registrations | `var/` on the server | The next download; contains no pilot data |
| Slide data | JavaScript memory | The page is closed or reloaded |
| Opening status and dates | `var/` on the server | Staff change them; doesn't record who did |
| Appearance: VA name, colours, logos | `var/` on the server | Staff change them; contains no personal data |
| Staff session | PHP session on the server, and one cookie in the staff member's browser | Sign-out, or 30 minutes |
| VA configuration, including staff pilot IDs | `custom/` on the server | The VA changes it |

### Names file

- Holds only: airport ID, ICAO, IATA and name; fleet ID, name and type code; aircraft ID, fleet ID and registration. Drop every other field.
- **Always downloads the complete lists, and never because of a visit.** The file must not reveal what any pilot looked up.
- Staff download it in the console with "Download now". A command-line script, for example run weekly by cron, is optional. It also catches aircraft that leave the fleet during the year, but the secret must then stay on the server. There is no web address that starts it without a staff login.
- In the console, work in small steps, one short request after another, so shared hosts don't stop it. Show progress, and continue after an interruption.
- Write to a temporary file and swap it in only when complete. If a refresh fails, keep the old file and report the problem in the script's output.
- Keep entries that vAMSYS no longer returns, so flights from earlier in the year still have names.
- Stay above the request reserve and wait when needed. It may take several minutes for a large fleet.
- Block web access to the file.
- If the file is missing, or an ID isn't in it, follow the "without an Operations API client" column in section 7.

### For every response

- `Cache-Control: no-store` on every dynamic response.
- No pilot data, codes or tokens in error messages or application logs.
- Return the pilot's first name only. `GET /user` also returns surname and email; drop them immediately.
- The web server's access log will contain the callback URL with the authorization code. The code is single-purpose, expires after 60 seconds and is useless without the verifier. Mention normal web server logs in the privacy text.

## 5. API calls

Only these may be called.

**For each visit, with the pilot's token**

| Call | Count |
|---|---|
| `POST /oauth/token` (authorization code) | 1 |
| `GET /user` | 1 |
| `GET /pireps` | 1 per page |
| `GET /bookings?filter[status]=completed` | 1 per page, only if the passenger or cargo slide is on |
| `GET /activities/{id}/progress` | 1 per featured activity, up to 10 |
| `GET /badges` | 1, only if the badge slide is on |

**For each staff login, with the staff member's token**

| Call | Count |
|---|---|
| `POST /oauth/token` (authorization code) | 1 |
| `GET /user` | 1 |

**For each airline data download, with the Operations API client**

| Call | Count |
|---|---|
| `POST /oauth/token` (client credentials) | 1 |
| `GET /airports` | 1 per page |
| `GET /fleet` | 1 per page |
| `GET /fleet/{fleet_id}/aircraft` | 1 or more per fleet |

The limit is 100 requests per minute per airline, shared with all the VA's other tools.

- **Estimate:** about 11 requests for a pilot with 150 flights, assuming 100 flights per page and 5 featured activities. With a reserve of 20, that is about 7 pilots a minute. With the default page size of 15 it would be far fewer, so test the maximum page size early.
- Recommend 5 featured activities to VAs; allow up to 10.
- Never use the Operations API to read pilots, PIREPs or bookings, even though `ops:read` allows it.
- Read `X-RateLimit-Remaining`. Below the reserve (default 20), skip optional calls first.
- On `429`, or if required calls can't finish, show "It's busy, please try again in a minute". Never show partial numbers as if they were complete.
- Set timeouts per call and for the whole request. Measure how long a heavy flyer takes, because shared hosts may stop long requests.
- Advise VAs to announce Debrief to pilots in groups.

### Queue

Plain PHP with one locked file. No database, background program or cron.

- **Before the login, never after it.** The login code expires after 60 seconds, and we don't store tokens while someone waits.
- **Ticket:** at least 128 random bits, valid for one visit. Store only the ticket, its order, when it was last seen, and its status: waiting, admitted or loading. Never store an IP address, browser details or anything about the pilot.
- **Order:** first come, first served.
- **Checking:** the browser asks our server about every 5 seconds, with a small random variation. This uses no vAMSYS requests. Send the ticket in the request body, so it doesn't appear in server logs.
- **Admitting:** let the next pilot in when the requests left, minus the reserve and minus the expected requests of everyone already admitted, cover one more visit. Use the last `X-RateLimit-Remaining` value and when it was seen. Assume the full limit again after 60 seconds without a newer value; how the limit really resets is unverified.
- **Expected requests per visit:** work out a starting value from the active slides, and let the VA change it.
- **Closed pages:** a waiting ticket expires 2 minutes after it was last seen. Shorter isn't safe, because browsers slow down pages in the background to about one check a minute.
- **Unused turns:** an admitted pilot has 3 minutes to come back from the login. After that, the place goes to the next pilot.
- **Finished:** the ticket is deleted as soon as the visit ends, also after an error.
- **Full queue:** stop at 500 waiting tickets and show the busy message.
- **Safety:** lock the file for every change and hold the lock only briefly, never during a vAMSYS call. Clean up expired tickets on every change. If the file is damaged, start a new one. If it can't be used at all, continue without a queue.
- **Still needed:** the handling of `429`, because the VA's other tools can use up the limit at any time.

## 6. Statistics rules

A flight counts when all of these are true:

- `status` is in the configured list (default `accepted`, `complete`)
- `deleted_at` is null
- `departure_time` is in the year, in UTC: from 1 January 00:00:00 up to, but not including, 1 January of the next year

Flights without `departure_time` are left out. Sort by `-departure_time` and stop at the first flight before the year starts, but don't stop on a null value, because where nulls are sorted is unverified.

| Statistic | Rule |
|---|---|
| Hours | Sum of `flight_time` (minutes) |
| Distance | Sum of `distance` (NM). Once around the Earth = 21,639 NM |
| Airports visited | Distinct IDs across `departure_id` and `arrival_id` |
| Main base | Airport with the most departures and landings together |
| Top airports | Most landings, main base left out |
| Registration | PIREP `aircraft_id` → names file → registration |
| Aircraft type | PIREP `aircraft_id` → names file → fleet name and type code. Fleets with the same type code count as one type |
| Activity participation | The activity has a progress entry for the pilot, dated in the year. Registration alone doesn't count |
| Flights in one day, run of flying days | By departure date in the pilot's time zone |
| Night and weekend flying | By departure time in the pilot's time zone |
| Smoothest landing | Negative `landing_rate` closest to zero; ignore null, 0 and positive values |
| Longest flight | Highest `flight_time` |
| Busiest month | Most flights, by `departure_time` in UTC |
| Networks | Group by `network` exactly as returned; leave null out of the split |
| Passengers and cargo | Sum from the matched bookings |

The year and busiest month use UTC. Where the pilot's own time zone matters, the browser sends its time zone name; check it against PHP's list and fall back to the VA's configured zone. It is used for the request and not stored.

Break ties by more flight time, then by the lower ID, so results are always the same. If a statistic covers only part of the flights (for example, bookings or names missing for some), skip its slide when coverage is below a configurable share (default 90%).

## 7. Slides

Approved by the owner on 1 January 2027. The story opens softly, builds through the big numbers, gets more personal, and ends with something to share. It shows only flattering facts: no worst landing, no rejected flights.

Each slide is a module that states which data it needs, when it should be skipped, and how it is drawn. Adding one must not require changes to the core.

| # | Slide | Content | Without an Operations API client |
|---|---|---|---|
| 1 | Welcome | First name and year | Works |
| 2 | Flights and hours | Two big numbers | Works |
| 3 | Distance | Total, and trips around the Earth | Works |
| 4 | Passengers | People carried, from the matched bookings | Works |
| 5 | Airports | Number visited, main base, then the top 3 others | Shows only the number |
| 6 | Guess first | "Which aircraft did you fly most?" with up to 3 answers | Skipped |
| 7 | Aircraft | Top 3 types and top 3 registrations, with flight counts | Skipped |
| 8 | Activities | Featured activities flown, and whether completed | Works |
| 9 | Busiest month | Month and number of flights | Works |
| 10 | Records | Most flights in one day, longest run of flying days | Works |
| 11 | Longest flight | Time, distance and airports | Works without the airports |
| 12 | Smoothest landing | Landing rate and airport | Works without the airport |
| 13 | Pilot title | For example "Night Owl" | Works |
| 14 | Thank you | Short message from the VA's staff | Works |
| 15 | Summary | Best numbers, pilot title, VA logo | Works with what is available |

**Off by default:** online networks, cargo, badges earned this year, and custom static slides.

**Left for version 2:** a map of the year. It would look best, but needs the position of every airport flown to. Test the API's page size first.

### Details

- **Length:** about 6 seconds per slide, roughly 90 seconds in total. The guess slide waits for a tap and can be skipped.
- **Airports:** ranked by landings. The most-used airport is shown as the main base, because it would otherwise win for almost everyone.
- **Guess first:** the answers are the pilot's own top types in random order. Skip it with fewer than 2 types. A wrong guess gets a friendly answer, never a failure message.
- **Activities:** each VA lists up to 10 featured activities in its settings, with vAMSYS ID and display name, because vAMSYS offers no list of a pilot's activities with names. Skip the slide if the pilot took part in none.
- **Thank you:** skipped if the VA hasn't written a message.
- **Summary:** can be saved and shared as an image, created in the browser. A configurable button can link to the VA's Discord or website. Use the phone's share menu where available, and a download otherwise.
- **Badge images** come from another server, so start with text only.

### Pilot titles

The first matching rule wins. VAs can rename titles, change limits, reorder and switch off rules. Starting values, to be tuned in the live test:

| Title | Rule |
|---|---|
| Long-Haul Legend | At least 30% of flights last 6 hours or more |
| Night Owl | At least 40% of departures between 22:00 and 05:59 |
| Weekend Flyer | At least 60% of departures on Saturday or Sunday |
| Explorer | At least 10 flights, and different arrival airports equal at least 60% of flights |
| Type Specialist | At least 80% of flights on one aircraft type |
| Short-Haul Hero | At least 70% of flights last under 90 minutes |
| All-Rounder | Everyone else |

Needs at least 5 flights; otherwise skip the slide.

### Few or no flights

- **No flights:** one friendly screen with an invitation to fly, plus the VA's button.
- **1–2 flights:** welcome, flights and hours, distance, longest flight, thank you and summary only.

## 8. Configuration and staff

### The year and opening times

- The year shown is always the last full calendar year, worked out from today's date in UTC. In January 2027 that is 2026.
- **Main switch: on or off.** Off is the default, and also applies if the status file is missing or damaged.
  - **Off:** closed for all pilots, whatever the dates say. Only staff can view their own Debrief, for testing.
  - **On:** open to pilots between the opening and closing date. Before and after, it is closed.
- Turning it on without an opening date opens it at once.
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
| Download the airline data: airports, fleets and aircraft | Change the technical settings, slides, texts or the staff list |
| See when it was last downloaded, and how many pilots are waiting | |
| Set the VA name, two logos and two colours, with a live preview | |
| Run the security check. Debrief can't be turned on while a critical check fails | |

**Login**

- Staff log in with vAMSYS through the same Pilot API client, with `identity:basic pilot:read`. This needs a `state` that belongs to the staff login only.
- The server compares `pilot.id` from `GET /user` with the list in `custom/config.php`, then drops the token and everything else.
- Someone who isn't on the list is refused and shown their own pilot ID, so the VA owner can add it. Nothing is stored. With an empty list, nobody gets in.
- The session ends after 30 minutes or on sign-out. It holds only the end time and a fingerprint of the staff list, so changing the list ends all sessions.
- Staff logins don't use the queue, but they count towards the request limit.

**Testing.** "View my Debrief" creates a one-time test ticket, valid for 10 minutes, that works even while Debrief is off. Staff can repeat it as often as they like. It goes ahead of the queue, but still respects the request limit. The login asks for `pilot:read`, and the server checks the pilot ID against the staff list again before loading any flights, so a ticket that was passed on is useless. The staff member then goes through the normal consent, login and loading steps and sees only their own flights.

**Appearance**

- Set only here, not in `config.php`, so there is one place to look.
- Neutral defaults apply until it is set. Debrief can't be turned on without a VA name, because the consent text needs it. Changing the name creates a new version of that text.
- **Two logos:** one for light and one for dark areas. Each screen picks the right one from the background colour. With only one logo, place it on a white shape where it would be hard to see. Without any, show the VA name.
- **Uploads:** PNG, JPEG or WebP, up to 1 MB and 2000 × 2000 pixels. Check the real content, not the file name, create a new PNG from it, and save it under a fixed name. If the host can't process images, refuse the upload and explain how to place the file by hand.
- **No SVG uploads,** because SVG files can contain code. An owner with server access can place an SVG in `custom/theme/`; it then wins over an uploaded logo.
- Show the preview before saving. Saving applies to new visits at once.

### Settings

| | Settings |
|---|---|
| **Required, in the console** | VA name |
| **Optional, in the console** | Logos and the two colours |
| **Required, in the file** | Privacy policy link, vAMSYS client ID, redirect URI, pilot IDs of staff |
| **Optional, in the file** | App title, slides and their order, all texts, pilot titles, featured activities, thank-you message, final button, units, language, time zone, Operations API client |
| **Fixed** | Layout, animations, and how statistics are calculated, so the numbers mean the same at every VA |

### Settings page

A page with a form and a live preview of the slides, using made-up data. The VA owner fills it in, downloads the finished `config.php`, and uploads it to `custom/`.

- It runs entirely in the browser. Nothing entered is sent anywhere, including the Operations API secret, and the page can't read or change anything on the server.
- It never shows the settings of the running installation, so it needs no login. It can be switched off or deleted.
- The owner can open an existing `config.php` from their computer to change it. Parse only the format this page writes, never run the file, and explain clearly when it can't be read.
- Escape every value correctly for PHP, because it ends up in a file that the server runs.
- Check for mistakes while typing: missing required settings, links without HTTPS, and a redirect URI that doesn't match the address of the page.
- It lists the remaining steps, such as registering the vAMSYS client.

Editing the file by hand must always remain possible.

### File format

Everything VA-specific lives in `custom/`, which updates never overwrite. Proposed format:

```php
<?php
// custom/config.php
return [
    'va' => [
        'website'     => 'https://example.com',
        'privacy_url' => 'https://example.com/privacy',
    ],
    'app' => [
        'title'    => 'Your {year} Debrief',
        'language' => 'en',
        'distance' => 'nm',   // nm or km
        'weight'   => 'kg',   // kg or lbs
        'timezone' => 'UTC',  // used if the browser sends none
        'demo'     => false,
    ],
    'vamsys' => [
        'pilot_client_id'   => 42,
        'redirect_uri'      => 'https://example.com/debrief/',
        // Optional. Use a client limited to ops:read.
        'ops_client_id'     => null,
        'ops_client_secret' => null,
        'rate_reserve'      => 20,
        // Expected requests per visit for the queue. null = worked out from the slides.
        'visit_cost'        => null,
    ],
    // Pilot IDs, not usernames. The staff login shows people their own ID.
    'staff' => [1001, 1002],
    'slides' => ['welcome', 'flights', 'distance', 'passengers', 'airports', 'guess',
                 'aircraft', 'activities', 'month', 'records', 'longest', 'landing',
                 'title', 'thanks', 'summary'],
    // Up to 10. The ID is the vAMSYS activity ID.
    'activities' => [
        ['id' => 101, 'name' => 'Summer Island Tour'],
    ],
    'thanks' => ['message' => 'Thank you for flying with us!', 'signed' => 'The Example Virtual team'],
    'button' => ['label' => 'Join our Discord', 'url' => 'https://example.com/discord'],
];
```

Also in `custom/`: `theme/` (optional fonts, backgrounds and SVG logos), `lang/` (text overrides and new languages with placeholders such as `{first_name}` and `{va_name}`) and `slides/` (extra slides).

- Validate the configuration and show clear setup errors to the installer, never to pilots.
- Ship neutral default colours and several contrasting colour pairs for fictional VAs in demo mode.
- Recommend keeping `custom/` outside the web root. If that isn't possible, block web access to it.

## 9. Look and behaviour

**Direction: Livery.** The VA's colours fill the screen like paint on an aircraft: large flat areas, one sweeping curve with a white line, and very large numbers. Tail fins and rounded bars are the recurring shapes. The big numbers flip into place like an old departure board.

![Three Livery screens](design/livery.png)

The same screens in other VA colours: [design/livery-colours.png](design/livery-colours.png). All names and numbers are made up. The exact shapes, sizes and colour calculation are in [design/source/](design/source/README.md), as plain HTML that opens in a browser. The other slides follow the same language.

- **Typeface:** Archivo, self-hosted, in heavy weights for numbers and headings. Check and include its licence.
- **No gradients, shadows or stock pictures.** Flat shapes drawn in SVG.
- **Alternate** primary, secondary and white backgrounds from slide to slide, so the story has rhythm.
- **Flipping digits** run once per slide, take under 1.5 seconds and are skipped with reduced motion.

### Closed screen and staff console

![Closed screen](design/closed.png)

**Closed:** a parked plane on its stand, seen from above, with the lead-in line in the secondary colour. Two texts: "The {year} Debrief isn't open yet" with the opening date, if one is set, and "The {year} Debrief has landed" after it has closed. The button leads to the VA's website.

![Staff console](design/staff-console.png)

**Console:** the status is the largest thing on the page, next to one large switch. Turning it off asks for confirmation only while pilots are waiting or loading. Real date and colour fields. It must also work on a phone.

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
| Track | Unfilled progress bars | The area's colour mixed with 35% of its text colour |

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
- Hardcode the vAMSYS host. Accept only the values listed in section 3 from the browser, never URLs or paths, so the server can't be used as a proxy.
- Accept the POST only from the app's own origin, as JSON, with a size limit.
- Only one airline data download can run at a time.
- Verify TLS certificates and don't follow redirects on API calls.
- Use the Operations API secret only in the names refresh. Treat it as sensitive: even a read-only client can read pilot data.
- **Staff session:** new session ID after login; cookie with `Secure`, `HttpOnly`, `SameSite=Strict` and a path limited to the console; a token against forged requests on every action; no caching.
- Every staff action is checked on the server, not only hidden in the page. Limit repeated login attempts through the request reserve.
- The console never shows the Operations API secret or any technical setting.
- Uploaded logos: PHP must never run in that folder, and the files are sent with a fixed image type and `X-Content-Type-Options: nosniff`.
- Show no error details to pilots.

## 11. Build phases

1. **Plan.** Read the documents and report problems or contradictions. Propose the file structure. **Stop for approval.**
2. **Demo mode and settings page.** Made-up pilots, all slides, several colour pairs, the waiting and closed screens, the console's appearance, and the settings page with its live preview, without login. **Stop for design approval.**
3. **Consent, queue, login, live data, staff console and airline data download**, tested only against mock responses. **Stop for the owner's live test.**
4. **Hardening.** Fix what the live test shows, complete the tests in TESTING.md, then have the finished code reviewed separately, as described in SECURITY.md.
5. **Release.** Installation guide for VA owners, final check of GDPR.md against the finished app, version 1.0.

## 12. Open questions

- Everything in the unverified list in VAMSYS-API.md.
