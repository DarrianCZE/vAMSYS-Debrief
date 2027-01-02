# vAMSYS API reference for this project

Our own summary of what this app uses, based on the Pilot API and Operations API OpenAPI files (version 3.0.0) and the [vAMSYS API documentation](https://vamsys.co.uk/docs/orwell/api), checked against both on 1 January 2027. It is not official documentation.

The full interactive documentation is on your vAMSYS instance at `/docs/pilot` and `/docs/operations`. Put your own copies of the OpenAPI files in `docs/vendor/` for local reference; that folder is gitignored.

## Basics

| | Pilot API | Operations API |
|---|---|---|
| Base URL | `https://vamsys.io/api/v3/pilot` | `https://vamsys.io/api/v3/operations` |
| Used here for | The pilot's own data | Lists of airports, fleets, aircraft and activities, and a few totals of the airline |
| Login | Authorization Code + PKCE (S256) | Client Credentials |
| Client secret | None | Yes, server only |
| Access token lifetime | 1 hour | 24 hours; use `expires_in` |

- Send `Authorization: Bearer {token}` **and** `Accept: application/json` on every call. Without the `Accept` header, vAMSYS can answer with an HTML redirect and HTTP 200, so also check the content type before parsing.
- **Send our own `User-Agent`** with every request, including token requests: `Debrief/` and the version. vAMSYS blocks the default names of some libraries with a 403 and Cloudflare error 1010. Those requests don't appear in the Orwell request log.
- **Rate limit:** 100 requests per minute per airline, shared by all its clients on both APIs. See `X-RateLimit-Limit` and `X-RateLimit-Remaining`. vAMSYS may throttle or suspend access on excessive use (Owner Terms §6.3). No `Retry-After` header is documented.
- Most endpoints are marked *experimental* and may change. Ignore unknown fields and tolerate missing ones.

## Pilot login

**1. Send the pilot to** `GET https://vamsys.io/oauth/authorize`

| Parameter | Value |
|---|---|
| `client_id` | The VA's Pilot API client ID |
| `redirect_uri` | Exactly as registered |
| `response_type` | `code` |
| `scope` | `identity:basic flights:read`, plus the optional scopes below |
| `state` | Random value, checked on return |
| `code_challenge` | `BASE64URL(SHA256(code_verifier))` |
| `code_challenge_method` | `S256` |

The verifier is 43–128 characters from `A-Z a-z 0-9 - . _ ~`.

**2. vAMSYS returns** `?code=…&state=…`. The code must be used within 60 seconds.

**3. Exchange it** with `POST https://vamsys.io/oauth/token`, urlencoded body: `grant_type=authorization_code`, `client_id`, `redirect_uri`, `code`, `code_verifier`. The response has `token_type`, `expires_in`, `access_token` and `refresh_token`.

Errors return HTTP 400: `invalid_grant` (code expired or verifier mismatch) or `invalid_client` (client ID wrong or client deactivated). API calls return 401 when the token is no longer valid, and 401 or 403 with `account_banned` for a banned account.

Refresh tokens last 30 days. We drop them at once. There is no documented way to cancel a single token, but revoking or deleting the client in Orwell stops all its tokens at once.

**Scopes**

| Scope | Gives | Needed for |
|---|---|---|
| `identity:basic` | Name and email; always required | First name |
| `flights:read` | Bookings, PIREPs, claims, logbook | All flight slides |
| `activities:read` | Activity registrations and progress, rosters, community goals | The slides Activities and All activities |
| `pilot:read` | Profile, rank, statistics, badges | Staff login (`GET /profile`), staff tests, badge slide |

Request an optional scope only when a slide that needs it is switched on.

The vAMSYS permission screen lists only the scopes we ask for, not everything the client may ask for (confirmed in a live test). So pilots don't see `pilot:read` unless the badge slide is on. Above the list, vAMSYS shows a general text that goes further than what we ask for: it also mentions the pilot profile and performing actions for the pilot. For `flights:read`, the list names bookings, PIREPs, claims, comments and the logbook.

## Pagination

Cursor only. Parameters: `page[size]` (default 15; 100 works, confirmed in a live test) and `page[cursor]`. The next cursor is in `meta.next_cursor`, and null means the last page. Pages must be fetched one after another. No total is returned.

## Pilot API endpoints

### `GET /user`

Returns `data` with `id`, `first_name`, `last_name`, `email`, and `networks`, `discord`, `social` and `pilot` depending on scopes. For pilots, use `first_name` only. For a staff test, also use `pilot.id`; the `pilot` part is there only with `pilot:read`.

Answers 403 `no_pilot` when the person has no pilot account at the VA.

### `GET /profile`

Needs `pilot:read`. Used for the staff login only, because it has no name or email. Use `id` (the pilot ID) and `banned`; drop the rest, such as rank, hub and location. The answer for someone without a pilot account isn't documented, so refuse everything except a complete 200.

### `GET /pireps`

Parameters: pagination, `filter[status]`, and `sort` with `id`, `created_at` or `departure_time` (prefix `-` for descending; default `-id`). **There is no date filter.** We sort by `-id`, because it is never empty and never the same for two flights. DESIGN.md, section 6, explains when to stop.

| Field | Type | Meaning |
|---|---|---|
| `id` | int | PIREP ID |
| `booking_id` | int, null | Links to the booking |
| `route_id`, `aircraft_id` | int, null | IDs only |
| `departure_id`, `arrival_id` | int, null | Airport IDs only |
| `callsign`, `flight_number` | string, null | |
| `departure_time`, `arrival_time` | ISO 8601, null | Actual takeoff and landing |
| `flight_time` | int, null | **Minutes**, takeoff to landing |
| `block_time` | int, null | **Minutes** |
| `credits` | int, null | Credited time in **minutes**. With or without taxiing, depending on a setting of the airline, and 0 for types of flights that earn no hours. Not seen in detail in a live test yet |
| `distance` | int, null | Nautical miles |
| `fuel_used` | int, null | Kilograms |
| `landing_rate` | int, null | Feet per minute, normally negative |
| `network` | string, null | For example `VATSIM`, `SayIntentions`, or `Offline` for offline flights |
| `type` | string | `scheduled` in a live test, although the OpenAPI file says `regular` or `claim`. Don't rely on a fixed list |
| `status` | string | For example `accepted` |
| `points`, `score` | int, null | Without and with bonus points |
| `deleted_at` | ISO 8601, null | Set when deleted |

Not included: airport codes or names, aircraft type, registration, fleet ID, landing G-force, passengers and cargo. `GET /pireps/{id}` has the same fields. Landing G-force exists for single flights only in the Operations API (`landing_g`), and in the Pilot API only as an average in `GET /statistics`. The owner confirmed this with the real API on 1 January 2027, for 100 flights in the list and one single flight. The fields were exactly the ones in the table above, and every flight had a landing rate.

### `GET /bookings?filter[status]=completed`

Completed bookings, meaning those that became a PIREP. Same pagination and sorting as PIREPs. Other filter values are `current` (default), `past` and `all`. Useful fields: `id`, `pirep_id`, `fleet_id`, `passengers`, `cargo` (kg), `departure_time` (booked, not actual).

Used only for passengers and cargo, which PIREPs don't contain. Match by `booking_id`, never by time.

### `GET /badges`

All badges earned, newest first: `id`, `name`, `description`, `image_url`, `earned_at`. Filter by `earned_at`.

### `GET /activities/{id}/progress`

The pilot's **most recent** logbook entry for one activity: `activity_id`, `status` (can be null; `Complete` with a capital letter when it is completed, for example `in_progress` otherwise), `leg_status`, `created_at`, `updated_at`. For each leg, vAMSYS really sends `pirep_id`, `completed` (true or false) and `timestamp`, while its documentation has only a `status` (both confirmed in a live test on 2 January 2027). A 404 means no progress, which is normal. There is no activity name.

### `GET /activities/registrations` and `GET /rosters/personal`

Used only for the slide "All activities", and in the check of the API.

- **Registrations** have only `activity_id` and `created_at`. Registering isn't taking part, so a registration counts only together with a flight that fits, and only for activities that ask for one.
- **Personal rosters** are the ones the pilot made, with the legs in `details` and the day in `created_at`.

### Endpoints we deliberately don't use

- `GET /statistics`: has "last year" and "year to date" totals, but is tied to today's date, so it can't show any chosen year. Useful for comparing totals in a live test.
- `GET /statistics/breakdown`: has aircraft type names and a day/night split, but no stated period, so it is probably all-time. Don't present it as yearly data.
- `GET /pireps/{id}/positions` and `GET /pireps/{id}/profile`: the recorded path of one flight. The map of the year doesn't need it, and it would cost one request per flight.

## Operations API endpoints

Token: `POST https://vamsys.io/oauth/token`, urlencoded: `grant_type=client_credentials`, `client_id`, `client_secret`, `scope`.

| Call | Fields we keep |
|---|---|
| `GET /airports` | `id`, `icao`, `iata`, `name`, `latitude`, `longitude` (the last two can be null) |
| `GET /fleet` | `id`, `name`, `code` (ICAO type code) |
| `GET /fleet/{fleet_id}/aircraft` | `id`, `fleet_id`, `registration` |
| `GET /statistics/airline` | `period`, `pireps.accepted`, `pireps.averageLandingRate`, `flightTime.seconds`, `transport.distanceFlown`, `transport.passengers` and `transport.cargo` (DESIGN.md, "You and the airline") |
| `GET /statistics/general` | `pilots.current`, only to check whether there are enough pilots |

The first three use cursor pagination. There is no list of all aircraft at once, so read it fleet by fleet. The lists may leave out items the VA has removed, which is why the names file keeps old entries.

**Activities.** Used by the airline data download and the check of the API (DESIGN.md, section 5).

- `GET /activities` lists every kind together: `id`, `type`, `subtype`, `name`, `description`, `image`, `image_dark`, `start`, `end`, `detail_url`. Past ones are left out unless `filter[include_past]` is set.
- Each kind has its own list with more details, such as the airports: `/activities/events`, `focus-airports`, `rosters` (also curated ones), `tours`, `slotted-events`, `community-goals` and `community-challenges`.
- The documented types are `Event`, `FocusAirport`, `Tour`, `Roster`, `CuratedRoster`, `CommunityGoal`, `CommunityChallenge` and `SlottedEvent`.
- **The general list also has `PersonalRoster`,** the rosters that pilots make for themselves. The documentation doesn't say so, and a live check on 2 January 2027 showed it. So Debrief never asks for this list, and `Address.php` doesn't allow it. A pilot's own rosters are in the Pilot API, `GET /rosters/personal`, with their legs and the day they were made.
- **Conditions,** as seen in the same check: `restrictions` is one object with `networks`, `fleet_ids`, `callsign_ids`, `rank_ids` and `landing_rate`, each null or a list. `criteria` is an object, either with `departure_airport_ids`, `operator` and `arrival_airport_ids`, or with `routes`. The documentation has these routes one level higher.
- `image` was always set. Some pictures come from `placehold.co`, so they are only placeholders; the real ones are at `cdn.vamsys.xyz`.
- **Never used:** the general list, `/activities/registrations/{id}` and `/activities/logbooks/{id}`, which name pilots.

**The two statistics** return one object in `data`, without pages.

- `/statistics/airline` needs `from` and `to`. The documentation calls both days inclusive and gives `2025-01-01` as an example, although it names the format "date-time". We send plain dates. The answer repeats the period in `period.from` and `period.to`, as plain dates as well. Both days are included. Both facts are confirmed in a live test on 2 January 2027.
- `averageLandingRate` is a number such as −125.5; "negative = descent". The documentation doesn't say which PIREPs it covers.
- Both leave out invite and rank transfer PIREPs.
- `/statistics/general` has no period of its own to choose. Of it, we use only the number of pilots on the roster.
- **Never used:** `/statistics/pilot/{pilot_id}`, and the statistics of a route, aircraft or fleet.

## Traps

- **Units differ between the APIs.** Flight time is in minutes here, but in seconds on Operations API PIREPs. Fuel is in kg on PIREPs, but in lbs in `/statistics`.
- **Transferred hours are PIREPs too.** When staff approve an external transfer, vAMSYS creates a manual PIREP with all claimed hours. It must not count as a flight; the rule is in DESIGN.md, section 6.
- **`distance` can be shorter than the shortest way between the airports,** by 4 to 6% for some flights of a live test on 2 January 2027. Debrief shows what vAMSYS sends, because pilots compare it with their distance there.
- **A diversion can't be seen.** The PIREP of a flight that landed somewhere else can keep the planned arrival airport, without any mark (seen in a live test on 2 January 2027). Only the pilot's comment tells. So the airport of the smoothest landing can be wrong, and a planned airport can count as visited. It stays like that (owner's decision): diversions are rare.
- The same field has different names: `distance` and `flight_time` here, `flight_distance` and `flight_length` in the Operations API. Don't copy code between them.

## Unverified

Confirm these in a live test. Until then, the app must handle either answer.

1. All possible `status` values. `accepted` and `complete` count towards vAMSYS statistics; `rejected`, `invalidated` and `failed` also exist. The pilot's list of PIREPs in vAMSYS can be filtered by `accepted`, `rejected`, `invalidated` and `failed`, and calls the last one "Awaiting Review"; `complete` isn't among them (seen by the owner on 2 January 2027). The value format returned by the Pilot API is only known for `accepted`.
2. Whether `filter[status]` accepts several values.
3. Whether `page[size]` allows more than 100. We don't need it.
4. Whether `created_at` can be empty, or much earlier than the flight. It was set on all 100 PIREPs of a live test.
5. Whether the PIREP list includes deleted flights.
6. Whether completed bookings stay available for a whole year, and whether `booking_id` and `aircraft_id` are filled in for every flight. Both were set on all 100 PIREPs of two live tests. In 9 of 100 bookings, `passengers` and `cargo` were null; such a flight counts as one without a known booking.
7. All `network` values. Seen in a live test: `VATSIM`, `Offline`, `SayIntentions`. Bookings also list IVAO, POSCON, APOC, PilotEdge, FSCloud and Other.
8. Whether `landing_rate` can be 0, positive or empty. In three live tests it was always set and negative.
9. Whether token requests count towards the rate limit. Probably: 98 requests were left after one token request and one call, but another tool of the VA could have used one. Count them until this is certain.
10. The exact `scope` value for a read-only Operations API token. The documentation lists the scope `ops:read`, but the OpenAPI file says to send `*`. Send `ops:read`, and stop with an error if it is refused. Never fall back to `*`.
11. ~~Which `status` of activity progress means completed~~ `Complete`, with a capital letter (live test on 2 January 2027). The documentation has `completed` and `complete`, so Debrief accepts all of them and ignores capital letters. Still open: the values before that, apart from the documented `in_progress`.
12. How the rate limit resets: at a fixed minute or gradually. Both headers do appear on Pilot API responses.
13. Whether progress stays available after an activity has ended, and what its dates mean for an activity flown in several years.
14. How a transfer PIREP looks in the Pilot API: its `type`, airports and times. All other values of `type`, such as for claims and charter flights, are also unknown.
15. Whether vAMSYS tells an Operations API client which scopes it has. Until then, never claim that a client has too many or only the right ones.

16. For the airline's totals. The owner answers these with `php tools/airline-check.php`, which shows only the airline's figures:
    - ~~whether `ops:read` is enough for `/statistics/airline` and `/statistics/general`~~ Yes, confirmed in a live test on 2 January 2027, also for the lists of activities
    - ~~in which form `period` comes back, and whether both days are included~~ As plain dates, and both are included: two halves of a year add up to the whole (live test on 2 January 2027)
    - whether the days are in UTC. In the same test, times in `from` and `to` made no difference, so vAMSYS seems to read only the date. This matters only for flights around New Year
    - which PIREPs `averageLandingRate` covers, and whether rates of 0, positive or missing ones count. On a day with accepted PIREPs only, it was the same as in Orwell's statistics, but cut to a whole number (live test on 2 January 2027). That makes the airline's average softer by less than 1 foot per minute, so it never flatters a pilot too much
    - ~~what `flightTime.seconds` is~~ The credited time. The times of all PIREPs of one day in Orwell's list (column "Time") add up to it, apart from the seconds that the list cuts off (live test on 2 January 2027). So it is compared with `credits` of the pilot's flights
    - whether `credits` in the Pilot API is the time in that column. Until this is seen, a missing or strange value counts as 0 in comparisons, which never flatters a pilot, and as `flight_time` in the pilot's hours
    - ~~what a pilot's hours in vAMSYS are~~ The credited time. For one pilot and one year, the column "Time" in Orwell's list added up to the hours on the leaderboard, apart from the seconds that the list cuts off (checked with the owner's data on 2 January 2027)
    - whether the leaderboard also counts transferred hours. Orwell lists them as an accepted PIREP ("RANK TRANSFER") with a time, but without airports. Debrief leaves it out, because it is no flight, so a pilot with a transfer in the year may see fewer hours than in vAMSYS. Also open: claims and manual PIREPs without a `flight_time`
    - whether `credits` is cut or rounded to whole minutes. If it is cut, the hours of a pilot with hundreds of flights are 1 or 2 lower than in vAMSYS
    - whether `transport.distanceFlown` is the sum of what the Pilot API calls `distance`. It was the same as "Distance Flown" in Orwell's statistics
    - whether these totals, passengers and cargo cover only accepted PIREPs. The test day had no others. If rejected ones are in them, the airline's averages are a little too high, which never flatters a pilot
    - ~~whether passengers and cargo are the ones of the PIREPs~~ Yes. Two days add up exactly to Orwell's "Fleet Logbook" for the same two days (live test on 2 January 2027)
    - whether `transport.cargo` is in lbs for some airlines. The documentation says "kg or lbs based on airline settings". In the same test, it was in kg, like the bookings. In lbs, the airline's average would look more than twice as high, so the line would hardly ever appear, and never flatter a pilot
    - whether `accepted` also includes PIREPs with the status `complete`. On the day the owner compared, every flight was `accepted`, so this is still open. It matters little if vAMSYS no longer uses `complete`

17. For the slide with all activities. The check with a staff login, or a comparison with the logbook, answers these:
    - whether vAMSYS also counts a flight between the right airports on another route
    - how `restrictions.landing_rate` and the filters of community goals and challenges look when they are set: the owner's airline had none
    - whether registrations stay after an activity has ended
    - whether `GET /activities/{id}/progress` still answers for activities that have ended, and with which `status`
    - whether personal rosters stay after they were flown, or after a year

**Measured in the live test on 1 January 2027:** one page of 100 PIREPs took 0.5 seconds.

## Example response

Invented values in the documented format, for building mock data:

```json
{
  "data": [
    {
      "id": 900001, "booking_id": 800001, "route_id": 700001, "aircraft_id": 600001,
      "callsign": "EXV12A", "flight_number": "EV1201",
      "departure_id": 501, "arrival_id": 502,
      "departure_time": "2026-07-14T08:12:00+00:00",
      "arrival_time": "2026-07-14T10:31:00+00:00",
      "block_time": 158, "flight_time": 139, "distance": 912,
      "fuel_used": 5480, "landing_rate": -142, "network": "VATSIM",
      "type": "scheduled", "status": "accepted", "need_reply": false,
      "points": 85, "credits": 139, "score": 100, "acars_software": "2.0.0",
      "created_at": "2026-07-14T10:45:00+00:00",
      "updated_at": "2026-07-14T10:46:00+00:00",
      "deleted_at": null
    }
  ],
  "links": [],
  "meta": {
    "path": "https://vamsys.io/api/v3/pilot/pireps", "per_page": 15,
    "next_cursor": null, "next_cursor_url": null,
    "prev_cursor": null, "prev_cursor_url": null
  }
}
```
