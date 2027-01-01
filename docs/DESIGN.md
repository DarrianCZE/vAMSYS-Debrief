# Design

Status: in review with the owner. Nothing has been built yet.

| Review step | Status |
|---|---|
| 1. Story and slides (sections 6 and 7) | Approved, 1 January 2027 |
| 2. Look (section 9) | Approved, 1 January 2027 |
| 3. What each VA can change (section 8) | Approved, 1 January 2027 |
| 4. Technical side (sections 3, 4, 5 and 10) | Open |

Development starts only when all four steps are approved.

## 1. Goal

A pilot opens the page, logs in with vAMSYS and taps through a short, personal story of their flying year at that VA. Any VA owner can install and brand it without programming.

**Not in version 1:** airline-wide rankings ("Top 5% of pilots"), comparisons between pilots, staff pages, history across several years, server-side image or video creation. Rankings are out because they need either stored totals or a download of every pilot's flights on each visit.

## 2. Decisions

| # | Decision | Reason |
|---|---|---|
| 1 | No pilot data is stored; it is always fetched live | Owner requirement |
| 2 | One installation serves one VA | A Pilot API token covers only one airline |
| 3 | Plain PHP, vanilla JS, no database | Runs on cheap shared hosting |
| 4 | The server does login, fetching and statistics in one request | The token never reaches the browser and never needs storing |
| 5 | Names of airports and aircraft types come live from the Operations API | The Pilot API returns only IDs |
| 6 | The Operations API client is optional | The app must still work without it, with fewer names |
| 7 | Pilot data comes only from the Pilot API | The pilot sees and consents to what is shared |
| 8 | GUI ships in English; VAs can add languages | Keeps version 1 small |
| 9 | Licence Apache-2.0 | Chosen by the owner |
| 10 | Each VA sets a primary and a secondary colour, and the whole design adapts | Owner requirement |
| 11 | The app is called Debrief | Chosen by the owner; the review pilots do after a flight |
| 12 | A settings page creates the configuration file; there is no admin area | VA owners may not know PHP, and no accounts means much less to secure |

## 3. Flow

1. **Start page.** Explains what is shown and that nothing is stored. Button: log in with vAMSYS.
2. **Login.** The browser creates `state` and the PKCE verifier, then redirects to vAMSYS.
3. **Callback.** The browser checks `state`, removes the code from the URL with `history.replaceState`, and deletes the temporary values.
4. **One POST to our server**, with the code and verifier in the body. While that request runs, PHP:
   1. exchanges the code for an access token and ignores the refresh token
   2. fetches the pilot's name, PIREPs and completed bookings
   3. calculates the statistics
   4. resolves the few airport and fleet names the slides need
   5. returns only the finished slide data
5. **The request ends.** Token and raw flights disappear with the PHP process.
6. **Slides.** The browser holds the slide data in JavaScript memory only. Closing or reloading the page discards it, and a new login is needed.

Stream progress to the browser as newline-delimited JSON, so the loading screen can show real steps. Some hosts buffer output, so it must also work when everything arrives at once.

## 4. Data storage

| Data | Where | Until |
|---|---|---|
| `state` and PKCE verifier | `sessionStorage` (the only exception) | The callback has read them |
| Access token, raw API responses | PHP process memory | The request ends |
| Operations API token | PHP process memory | The request ends |
| Slide data | JavaScript memory | The page is closed or reloaded |
| VA configuration | `custom/` on the server | The VA changes it; contains no pilot data |

Also required:

- `Cache-Control: no-store` on every dynamic response.
- No pilot data, codes or tokens in error messages or application logs.
- Return the pilot's first name only. `GET /user` also returns surname and email; drop them immediately.
- The web server's access log will contain the callback URL with the authorization code. The code is single-purpose, expires after 60 seconds and is useless without the verifier. Mention normal web server logs in the privacy text.

## 5. API calls per visit

Only these may be called:

| Call | API | Count |
|---|---|---|
| `POST /oauth/token` (authorization code) | OAuth | 1 |
| `GET /user` | Pilot | 1 |
| `GET /pireps` | Pilot | 1 per page |
| `GET /bookings?filter[status]=completed` | Pilot | 1 per page, only if an aircraft or passenger slide is on |
| `GET /activities/{id}/progress` | Pilot | 1 per featured activity, up to 10 |
| `GET /badges` | Pilot | 1, only if the badge slide is on |
| `POST /oauth/token` (client credentials) | OAuth | 1, only if an Operations API client is configured |
| `GET /airports/{id}` | Operations | up to about 7 |
| `GET /fleet/{id}` | Operations | up to 3 |
| `GET /fleet/{fleet_id}/aircraft/{aircraft_id}` | Operations | up to 3 |

**Problem to solve in review step 4:** with every slide on, this is about 30 requests per pilot. At 100 per minute for the whole airline, only about three pilots a minute can open the app, and fewer if other tools are running.

The limit is 100 requests per minute per airline, shared with all the VA's other tools.

- Fetch names only for items that are shown, never the whole airport or fleet list.
- Never use the Operations API to read pilots, PIREPs or bookings, even though `ops:read` allows it.
- Read `X-RateLimit-Remaining`. Below a configurable reserve (default 20), skip optional calls first.
- On `429`, or if required calls can't finish, show "It's busy, please try again in a minute". Never show partial numbers as if they were complete.
- Set timeouts per call and for the whole request. Measure how long a heavy flyer takes, because shared hosts may stop long requests.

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
| Aircraft type | PIREP `booking_id` → booking `fleet_id` → fleet `name` and `code` |
| Registration | PIREP `aircraft_id` with the booking's `fleet_id` → aircraft `registration` |
| Activity participation | The activity has a progress entry for the pilot, dated in the year. Registration alone doesn't count |
| Flights in one day, run of flying days | By departure date in the pilot's time zone |
| Night and weekend flying | By departure time in the pilot's time zone |
| Smoothest landing | Negative `landing_rate` closest to zero; ignore null, 0 and positive values |
| Longest flight | Highest `flight_time` |
| Busiest month | Most flights, by `departure_time` in UTC |
| Networks | Group by `network` exactly as returned; leave null out of the split |
| Passengers and cargo | Sum from the matched bookings |

The year and busiest month use UTC. Where the pilot's own time zone matters, the browser sends its time zone name; check it against PHP's list and fall back to the VA's configured zone. It is used for the request and not stored.

Break ties by more flight time, then by the lower ID, so results are always the same. If a statistic covers only part of the flights (for example, bookings missing for some), skip its slide when coverage is below a configurable share (default 90%).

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

## 8. Configuration

| | Settings |
|---|---|
| **Required** | VA name, logo, two colours, privacy policy link, vAMSYS client ID, redirect URI |
| **Optional** | App title, year, slides and their order, all texts, pilot titles, featured activities, thank-you message, final button, units, language, time zone, Operations API client |
| **Fixed** | Layout, animations, and how statistics are calculated, so the numbers mean the same at every VA |

### Settings page

A page with a form and a live preview of the slides, using made-up data. The VA owner fills it in, downloads the finished `config.php`, and uploads it to `custom/` with the logo.

- It runs entirely in the browser. Nothing entered is sent anywhere, including the Operations API secret, and the page can't read or change anything on the server.
- It never shows the settings of the running installation, so it needs no login. It can be switched off or deleted.
- The owner can open an existing `config.php` from their computer to change it. Parse only the format this page writes, never run the file, and explain clearly when it can't be read.
- Escape every value correctly for PHP, because it ends up in a file that the server runs.
- Check for mistakes while typing: missing required settings, invalid colours, links without HTTPS, and a redirect URI that doesn't match the address of the page.
- It lists the remaining steps, such as registering the vAMSYS client.

Editing the file by hand must always remain possible.

### File format

Everything VA-specific lives in `custom/`, which updates never overwrite. Proposed format:

```php
<?php
// custom/config.php
return [
    'va' => [
        'name'        => 'Example Virtual',
        'website'     => 'https://example.com',
        'privacy_url' => 'https://example.com/privacy',
    ],
    'app' => [
        'title'    => 'Your 2026 Debrief',
        'year'     => 2026,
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
    ],
    'theme' => [
        'primary'   => '#00594F',
        'secondary' => '#FFC72C',
        'logo'      => 'logo.svg',
    ],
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

Also in `custom/`: `theme/` (logo, and optional fonts and backgrounds), `lang/` (text overrides and new languages with placeholders such as `{first_name}` and `{va_name}`) and `slides/` (extra slides).

- Validate the configuration and show clear setup errors to the installer, never to pilots.
- Ship neutral default colours and several contrasting colour pairs for fictional VAs in demo mode.
- Recommend keeping `custom/` outside the web root. If that isn't possible, block web access to it.

## 9. Look and behaviour

**Direction: Livery.** The VA's colours fill the screen like paint on an aircraft: large flat areas, one sweeping curve with a white line, and very large numbers. Tail fins and rounded bars are the recurring shapes. The big numbers flip into place like an old departure board.

![Three Livery screens](design/livery.png)

The same screens in other VA colours: [design/livery-colours.png](design/livery-colours.png). All names and numbers are made up. The pictures show the style, not exact measurements. The other slides follow the same language.

- **Typeface:** Archivo, self-hosted, in heavy weights for numbers and headings. Check and include its licence.
- **No gradients, shadows or stock pictures.** Flat shapes drawn in SVG.
- **Alternate** primary, secondary and white backgrounds from slide to slide, so the story has rhythm.
- **Flipping digits** run once per slide, take under 1.5 seconds and are skipped with reduced motion.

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
- Accept six-digit hex values and show a setup error for anything else.

## 10. Security

- HTTPS only. Show a setup error otherwise.
- Strict Content-Security-Policy: own origin only, no inline scripts, no framing.
- Hardcode the vAMSYS host. Accept only the code and verifier from the browser, never URLs or paths, so the server can't be used as a proxy.
- Accept the POST only from the app's own origin, as JSON, with a size limit.
- Verify TLS certificates and don't follow redirects on API calls.
- Treat the Operations API secret as sensitive: even a read-only client can read pilot data.
- Show no error details to pilots.

## 11. Build phases

1. **Plan.** Read the documents and report problems or contradictions. Propose the file structure. **Stop for approval.**
2. **Demo mode and settings page.** Made-up pilots, all slides, several colour pairs, and the settings page with its live preview, without login. **Stop for design approval.**
3. **Login and live data**, tested only against mock responses. **Stop for the owner's live test.**
4. **Hardening.** Fix what the live test shows, then complete the tests in TESTING.md.
5. **Release.** Installation guide for VA owners, privacy text, version 1.0.

## 12. Open questions

- Everything in the unverified list in VAMSYS-API.md.
