# Durian City Farm

Website for Durian City Farm, Bandar Seri Alam, Johor Bahru: the public pages, an online booking form with deposit-receipt upload, and a password-protected admin page for bookings and availability.

## What's here

| Path | What it is |
| --- | --- |
| `public/` | The site pages: `index`, `book`, `events`, `retreat`, `partner`, `faq`, and `admin` |
| `server.js` | Node.js/Express server that serves `public/` and the booking API |
| `test/` | API tests (`npm test`) |
| `data/` | Created at runtime: `dcf.sqlite` database and `uploads/` receipts. Not committed. |

## Run it locally

Needs Node.js 22.13 or newer (it uses Node's built-in SQLite).

```bash
npm install
```

```bash
ADMIN_PASSWORD=choose-a-password npm start
```

Then open http://localhost:3000. The admin page is http://localhost:3000/admin.html.

On Windows PowerShell, set the password with `$env:ADMIN_PASSWORD="choose-a-password"; npm start`.

## Settings (environment variables)

| Variable | Required | Meaning |
| --- | --- | --- |
| `ADMIN_PASSWORD` | Yes | Password for `admin.html`. Without it the admin login is refused. |
| `PORT` | No | Port to listen on (default 3000). Most hosts set this for you. |
| `DATA_DIR` | No | Folder for the database and receipts (default `./data`). Point it at a persistent disk in production. |
| `RESEND_API_KEY` | No | [Resend](https://resend.com) API key. When set with `NOTIFY_EMAIL`, each new booking is emailed to the farm with the receipt attached. |
| `NOTIFY_EMAIL` | No | Where booking alerts go (comma-separate several addresses). |
| `MAIL_FROM` | No | Sender, default `Durian City Farm <onboarding@resend.dev>`. Resend's test sender can only email the address the Resend account was signed up with; verify `duriancityfarm.com` in Resend to send from your own domain to anyone. |
| `SITE_URL` | No | Public address used in the email's admin link (default `https://www.duriancityfarm.com`). |
| `NODE_ENV` | No | Set to `production` so the admin cookie is only sent over HTTPS. |

## How booking works

1. A visitor picks an experience, date and time on `book.html`, pays the RM10-per-person deposit, and uploads the receipt.
2. The server checks the request against the current availability (open-from date, season months, closed/fully booked dates, closed slots, products and varieties, 24-hour lead time) and saves it with a reference like `DCF-7KQ2MX`.
3. In `admin.html`, the farm checks the receipt, sets the booking to *confirmed*, and sends the WhatsApp confirmation with one tap. Bookings can be exported to CSV.
4. The Availability tab controls which products, varieties, dates and slots visitors can book. Changes apply immediately.

## Deploying

GitHub Pages can't run this, since it only hosts static files. Use a Node host with a persistent disk.

### Railway (set up for this repo)

These are saved in the Railway service settings (Settings → Build and Deploy), not in a file. `railway.json` was removed because Railway ended support for it on 2027-01-01.

- Builder: Railpack, build command `npm ci --omit=dev`
- Start command: `node server.js`
- Health check: `/healthz`, timeout 60 seconds
- Restart policy: on failure, up to 5 retries

1. In Railway, create a project with **Deploy from GitHub repo** and choose `durian-city-farm`.
2. Right-click the service, choose **Attach volume**, and mount it at `/data`. The server finds it automatically through `RAILWAY_VOLUME_MOUNT_PATH`.
3. Under **Variables**, add `ADMIN_PASSWORD`.
4. Under **Settings → Networking**, click **Generate Domain**, or add your own domain.

Every push to `main` redeploys the site.

### Other hosts (e.g. Render)

- Build command: `npm install`
- Start command: `npm start`
- Environment: `ADMIN_PASSWORD`, `NODE_ENV=production`, and `DATA_DIR` set to the mounted disk path (e.g. `/var/data`)

Without a persistent disk, bookings and receipts are lost whenever the host restarts.

Back up `DATA_DIR` regularly; it holds every booking and receipt.
