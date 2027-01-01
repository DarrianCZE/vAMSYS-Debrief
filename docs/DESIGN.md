# Design

Status: agreed starting point, 1 January 2027. Nothing has been built yet.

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
| `GET /badges` | Pilot | 1, only if the badge slide is on |
| `POST /oauth/token` (client credentials) | OAuth | 1, only if an Operations API client is configured |
| `GET /airports/{id}` | Operations | about 2–4 |
| `GET /fleet/{id}` | Operations | about 1–3 |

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
| Top route | Most flights for a departure → arrival pair; the direction matters |
| Aircraft type | PIREP `booking_id` → booking `fleet_id` → fleet `name` and `code` |
| Smoothest landing | Negative `landing_rate` closest to zero; ignore null, 0 and positive values |
| Longest flight | Highest `flight_time` |
| Busiest month | Most flights, by `departure_time` in UTC |
| Networks | Group by `network` exactly as returned; leave null out of the split |
| Passengers and cargo | Sum from the matched bookings |

Break ties by more flight time, then by the lower ID, so results are always the same. If a statistic covers only part of the flights (for example, bookings missing for some), skip its slide when coverage is below a configurable share (default 90%).

## 7. Slides

Each slide is a module that states which data it needs, when it should be skipped, and how it is drawn. Adding one must not require changes to the core.

| Slide | Needs | Without an Operations API client |
|---|---|---|
| Welcome | First name | Works |
| Flights and hours | PIREPs | Works |
| Distance | PIREPs | Works |
| Airports visited | PIREPs | Works (a count) |
| Top route | PIREPs, airport names | Skipped |
| Most-flown aircraft type | PIREPs, bookings, fleet name | Skipped |
| Smoothest landing | PIREPs, optional airport name | Works without the airport |
| Longest flight | PIREPs, optional airport names | Works without the airports |
| Busiest month | PIREPs | Works |
| Online networks | PIREPs | Works |
| Passengers and cargo (off by default) | Bookings | Works |
| Badges earned this year (off by default) | Badges | Works |
| Custom static slide | Configuration only | Works |
| Summary | All of the above | Works with what is available |

Special cases: a friendly screen for pilots with no flights, and a shorter story for 1–2 flights, without "busiest month" or "top route".

The summary can be saved as a PNG, created in the browser. Badge images come from another server, so they need either a strict allow-list in the Content-Security-Policy or a text-only version. Start with text only.

## 8. Configuration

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
        'title'    => 'Your Year with Example Virtual',
        'year'     => 2026,
        'language' => 'en',
        'distance' => 'nm',   // nm or km
        'weight'   => 'kg',   // kg or lbs
        'demo'     => false,
    ],
    'vamsys' => [
        'pilot_client_id'   => 42,
        'redirect_uri'      => 'https://example.com/wrapped/',
        // Optional. Use a client limited to ops:read.
        'ops_client_id'     => null,
        'ops_client_secret' => null,
        'rate_reserve'      => 20,
    ],
    'theme'  => 'default',
    'slides' => ['welcome', 'flights', 'distance', 'airports', 'route',
                 'aircraft', 'landing', 'longest', 'month', 'networks', 'summary'],
];
```

Also in `custom/`: `themes/` (colours, fonts, logo, backgrounds), `lang/` (text overrides and new languages with placeholders such as `{first_name}` and `{va_name}`) and `slides/` (extra slides).

- Validate the configuration and show clear setup errors to the installer, never to pilots.
- Ship one neutral default theme and two contrasting themes for fictional VAs.
- Warn when theme colours have too little contrast.
- Recommend keeping `custom/` outside the web root. If that isn't possible, block web access to it.

## 9. Look and behaviour

- Mobile first. On desktop, a centred portrait card.
- Progress bars, auto-advance, tap left/right, hold to pause, swipe, arrow keys, and a visible pause button.
- Animated numbers and bold, aviation-inspired visuals. Original design: no Spotify branding or copied layouts.
- Respect `prefers-reduced-motion`. Target WCAG 2.2 AA, with keyboard and screen-reader support.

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
2. **Demo mode.** Made-up pilots, all slides, the themes and a theme switcher, without login. **Stop for design approval.**
3. **Login and live data**, tested only against mock responses. **Stop for the owner's live test.**
4. **Hardening.** Fix what the live test shows, then complete the tests in TESTING.md.
5. **Release.** Installation guide for VA owners, privacy text, version 1.0.

## 12. Open questions

- The project name: see the trade mark note in VAMSYS-SETUP.md.
- Everything in the unverified list in VAMSYS-API.md.
