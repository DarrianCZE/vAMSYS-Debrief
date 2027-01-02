# vAMSYS setup and rules

For VA owners installing the app, and for developers who need to know what vAMSYS requires. The [README](../README.md#installation) has the whole installation in order; this page has the details of the vAMSYS side. Checked on 2 January 2027. This is a practical summary, not legal advice; the linked vAMSYS pages apply.

## 1. Publish a privacy policy

vAMSYS shows your own privacy policy to pilots when they log in, and its address must work. According to the [Terms of Service](https://vamsys.co.uk/legal/terms-of-service), section 11.6, it must cover at least:

- who you are and how to contact you
- what data you receive, including through the Pilot API
- why, and on what lawful basis
- who receives the data
- how long you keep it
- pilots' rights, and how to complain to an authority
- international transfers

**There is a [finished text to copy](privacy-policy/README.md)** for every combination of slides. It becomes one section of the privacy policy you already have. [PRIVACY-POLICY.md](PRIVACY-POLICY.md) tells you what else the policy needs, and when to change it. The full list of GDPR tasks is in [GDPR.md](GDPR.md).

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
| `flights:read` | **Yes** | PIREPs, and the bookings if the Passengers or Cargo slide is on |
| `activities:read` | **Yes** | The slides Activities and All activities. Debrief asks for it only while one of them is used, but tick it now: then you can switch them on later without changing the client |
| `pilot:read` | **Yes** | Staff login. Debrief asks pilots for it only if the Badges slide is on |
| `identity:networks`, `identity:discord`, `identity:social` | No | Not used |
| `pilot:write`, `flights:write`, `activities:write` | **Never** | Debrief only reads |

New clients start deactivated. The **VA Owner** must select **Attest & Activate**, which confirms that the privacy policy covers this use. Staff can't do this step.

Enter the client ID on the setup page. There is no secret. Once the client is active, use "Log in with vAMSYS to add yourself" there to become the first member of staff.

## 4. Create the Operations API client (optional)

Needed only for the airline data: airport names and positions, aircraft types and registrations, the airline's activities with their banners, and a few totals of the airline. Without it, slides such as the map of the year are left out. [DESIGN.md, section 7](DESIGN.md#7-slides) shows what each slide needs.

1. Create an **Operations API** client.
2. Select **only `ops:read`**. If you select nothing, the client gets unrestricted access to your airline.
3. Copy the ID and the secret straight away into the setup page, or later into the staff console. vAMSYS shows the secret only once, and Debrief never shows it again. "Test" tells you whether it works.
4. After downloading the airline data for the year, **revoke the client** in Orwell and remove the secret in the staff console, which offers it after the download. Its tokens stop working at once, and Debrief keeps working. Create a new client next year and enter its secret in the console.

Even `ops:read` can read pilot data, so protect the secret. Use a separate client for this app, so you can revoke it without affecting other tools. If it leaks, use **Reset Secret** in Orwell.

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

New Terms of Service apply from 1 February 2027. According to their own list of changes, they change only bans and how long vAMSYS keeps data about them (sections 3.4 and 8), so nothing on this page changes. Sections 2 and 5 are the same as before. Section 11 isn't on that list, but was compared only in summary (2 January 2027).

## 6. Name, logo and documents

- **Name:** "vAMSYS" and its logo are registered trade marks, and ToS §5.2 restricts their use. That is why this app has its own name. Mention vAMSYS only to say which platform the app works with, and never suggest that vAMSYS runs or endorses it.
- **Logo:** don't include the vAMSYS logo in this repository. ToS §5.3 covers a "Powered by vAMSYS" badge for VAs.
- **OpenAPI files:** ToS §5.1 restricts copying and distributing vAMSYS material, so don't commit them here without permission.
