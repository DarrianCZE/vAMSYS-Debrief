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

> **Year in review (Debrief).** When you log in with vAMSYS to view your year in review, we receive your name and email address, your flights and activity progress at our airline and, if enabled, your bookings, profile and badges. Your browser also tells us its time zone. We use your first name, flight and activity data only to create your personal presentation. We discard your surname and email address immediately. We do not store any of this data: our server discards it when the request ends, and your browser discards it when you close the page. If you save or share your Debrief, that copy is yours and stays wherever you put it. Our web server keeps normal access logs for [period]. The lawful basis is your consent, which you give before anything is loaded. You can withdraw it at any time by closing the page, or by removing access in your vAMSYS account.

## 2. Choose the address

Give Debrief its own subdomain, such as `debrief.example.com`. On the same address as your website, a hole in the website or one of its plugins could read a pilot's results or act as signed-in staff.

Debrief is one folder. If your host lets you choose, point the subdomain to the `public` folder inside it. Otherwise point it to the Debrief folder itself.

Then open the address. Debrief shows its setup page and asks for a setup code. The page says which file on your server contains it; open that file through FTP or your host's file manager. The setup page guides you through everything below, and you never have to edit a file.

## 3. Create the Pilot API client (required)

In Orwell, open **Settings → API** and create a **Pilot API** client. The setup page shows the redirect URI to copy.

vAMSYS requires the redirect URI and the privacy policy URL before it creates the client, so finish steps 1 and 2 first. The privacy policy must already be online.

| Field | Value |
|---|---|
| Redirect URI | The exact address of your installation, for example `https://debrief.example.com/`. HTTPS is required |
| Privacy policy URL | The page from step 1 |
| Scopes | Tick only the four marked below |

| Scope | Tick? | Why |
|---|---|---|
| `identity:basic` | **Yes** | First name; vAMSYS always requires it |
| `flights:read` | **Yes** | PIREPs, and the bookings if the passenger or cargo slide is on |
| `activities:read` | **Yes** | Activities slide. Leave it out if that slide is off |
| `pilot:read` | **Yes** | Staff login. Debrief asks pilots for it only if the badge slide is on |
| `identity:networks`, `identity:discord`, `identity:social` | No | Not used |
| `pilot:write`, `flights:write`, `activities:write` | **Never** | Debrief only reads |

New clients start deactivated. The **VA Owner** must select **Attest & Activate**, which confirms that the privacy policy covers this use. Staff can't do this step.

Enter the client ID on the setup page. There is no secret. Once the client is active, use "Log in with vAMSYS to add yourself" there to become the first member of staff.

## 4. Create the Operations API client (optional)

Needed only for downloading airport names and positions, aircraft types and registrations. Without them, slides such as the map of the year are left out.

1. Create an **Operations API** client.
2. Select **only `ops:read`**. If you select nothing, the client gets unrestricted access to your airline.
3. Copy the ID and the secret straight away into the setup page, or later into the staff console. vAMSYS shows the secret only once, and Debrief never shows it again. "Test" tells you whether it works.

Even `ops:read` can read pilot data, so protect the secret. Use a separate client for this app, so you can revoke it without affecting other tools. If it leaks, use **Reset Secret** in Orwell.
4. After downloading the airline data for the year, **revoke the client** in Orwell and remove the secret in the staff console, which offers it after the download. Its tokens stop working at once, and Debrief keeps working. Create a new client next year and enter its secret in the console.

## 5. Rules that affect the app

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

## 6. Name, logo and documents

- **Name:** "vAMSYS" and its logo are registered trade marks, and ToS §5.2 restricts their use. That is why this app has its own name. Mention vAMSYS only to say which platform the app works with, and never suggest that vAMSYS runs or endorses it.
- **Logo:** don't include the vAMSYS logo in this repository. ToS §5.3 covers a "Powered by vAMSYS" badge for VAs.
- **OpenAPI files:** ToS §5.1 restricts copying and distributing vAMSYS material, so don't commit them here without permission.
