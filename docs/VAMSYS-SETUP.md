# vAMSYS setup and rules

For VA owners installing the app, and for developers who need to know what vAMSYS requires. Checked on 1 January 2027. This is a practical summary, not legal advice; the linked vAMSYS pages apply.

## 1. Publish a privacy policy

vAMSYS shows your own privacy policy to pilots when they log in, and its address must work. According to the [Terms of Service](https://vamsys.co.uk/legal/terms-of-service), section 11.6, it must cover at least:

- who you are and how to contact you
- what data you receive, including through the Pilot API
- why, and on what lawful basis
- who receives the data
- how long you keep it
- pilots' rights, and how to complain to an authority
- international transfers

A starting point to adapt and check. The full list of GDPR tasks is in [GDPR.md](GDPR.md).

> **Year in review (Debrief).** When you log in with vAMSYS to view your year in review, we receive your name and email address, your flights, bookings and activity progress at our airline and, if enabled, your profile and badges. We use your first name, flight and activity data only to create your personal presentation. We discard your surname and email address immediately. We do not store any of this data: our server discards it when the request ends, and your browser discards it when you close the page. Our web server keeps normal access logs for [period]. The lawful basis is your consent, which you give before anything is loaded. You can withdraw it at any time by closing the page, or by removing access in your vAMSYS account.

## 2. Create the Pilot API client (required)

In Orwell, open **Settings → API** and create a **Pilot API** client:

| Field | Value |
|---|---|
| Redirect URI | The exact address of your installation. HTTPS is required |
| Privacy policy URL | The page from step 1 |
| Scopes | Identity (basic), flights (read) and activities (read). Leave out activities if you switch that slide off. Pilot profile (read) is needed for the staff login; pilots are asked for it only if the badge slide is on |

New clients start deactivated. The **VA Owner** must select **Attest & Activate**, which confirms that the privacy policy covers this use. Staff can't do this step.

Copy the client ID into `custom/config.php`. There is no secret.

## 3. Create the Operations API client (optional)

Needed only for downloading airport names, aircraft types and registrations.

1. Create an **Operations API** client.
2. Select **only `ops:read`**. If you select nothing, the client gets unrestricted access to your airline.
3. Copy the ID and the secret straight away. The secret is shown only once.

Even `ops:read` can read pilot data, so protect the secret. Use a separate client for this app, so you can revoke it without affecting other tools. If it leaks, use **Reset Secret** in Orwell.
4. After downloading the airline data for the year, **revoke the client** in Orwell and remove the secret from `custom/config.php`. Debrief keeps working. Create a new one next year.

## 4. Rules that affect the app

| Rule | Source | Effect on the app |
|---|---|---|
| 100 requests per minute per airline, shared by all clients | Owner Terms §6.3 | Few calls, polite error when busy |
| After login, the VA is responsible for the data it receives | ToS §11.6 | Keep nothing, return only what slides need |
| Pilot data may be used only to run the VA | ToS §11.2 | No other use, no export |
| No collecting of pilot emails or identity data | ToS §11.2 | Email and surname dropped at once |
| The VA is responsible for third-party tools it connects | ToS §11.7 | Each VA hosts its own copy |
| Keep credentials and tokens on a server | API documentation | The browser never receives a token |

[Owner Terms](https://vamsys.co.uk/legal/owner-terms) · [Terms of Service](https://vamsys.co.uk/legal/terms-of-service) · [Terms from 1 February 2027](https://vamsys.co.uk/legal/terms-of-service-2027) · [API documentation](https://vamsys.co.uk/docs/orwell/api)

New Terms of Service apply from 1 February 2027. Check this page against them before releasing version 1.0.

## 5. Name, logo and documents

- **Name:** "vAMSYS" and its logo are registered trade marks, and ToS §5.2 restricts their use. That is why this app has its own name. Mention vAMSYS only to say which platform the app works with, and never suggest that vAMSYS runs or endorses it.
- **Logo:** don't include the vAMSYS logo in this repository. ToS §5.3 covers a "Powered by vAMSYS" badge for VAs.
- **OpenAPI files:** ToS §5.1 restricts copying and distributing vAMSYS material, so don't commit them here without permission.
