# Deploying MedSync AI on free services

The project has two parts that are hosted separately:

| Part | Folder | Free host | What it needs |
|---|---|---|---|
| Backend (Node, Express, Socket.IO) | `server/` | Railway (or Render) | A host that keeps a Node process running |
| Frontend (React, Vite) | `client/` | Vercel (or Cloudflare Pages) | Static file hosting |
| Database | | MongoDB Atlas free cluster | |
| Email | | Brevo free plan | Free hosts block SMTP, so Gmail SMTP does not work there |

Do the steps in this order. Each later step needs an address from an earlier one.

## 1. Database: MongoDB Atlas

1. Create a free cluster and a database user.
2. Under Network Access, allow the backend to connect. Railway and Render do not have a fixed
   address on their free plans, so this has to be "allow access from anywhere". The database is
   then protected by the user name and password only, so use a long random password.
3. Copy the connection string. This is `MONGO_URI`.

## 2. Email: Brevo

1. Create an account and verify a sender address.
2. Create an API key. This is `BREVO_API_KEY`. The verified address is `MAIL_FROM_EMAIL`.

## 3. Backend: Railway

1. New project, deploy from the GitHub repository.
2. In the service settings set **Root Directory** to `server`. Railway then reads
   `server/railway.json` (start command, health check on `/healthz`).
3. Under Variables add the names from `server/.env.example`. The ones that matter on a host:

   | Variable | Value |
   |---|---|
   | `MONGO_URI` | from step 1 |
   | `JWT_SECRET` | a long random text |
   | `HOST` | `0.0.0.0` |
   | `TZ` | Optional. Dose times are read in India Standard Time unless this names another zone. |
   | `CLIENT_ORIGINS` | the frontend address from step 4, added after that step |
   | `BREVO_API_KEY`, `MAIL_FROM_EMAIL` | from step 2 |
   | `GEMINI_API_KEY` or `GROQ_API_KEY` | the AI key |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | for Google sign-in and Calendar |
   | `GOOGLE_REDIRECT_URI` | `https://<backend address>/api/oauth/callback` |

   Do not set `PORT`. Railway sets it.
4. Under Networking, generate a public domain. This is the backend address.
5. Open `https://<backend address>/healthz`. It answers `{"ok":true}` when the database is connected.
6. Once, load the drug interaction data: run `npm run import:ddinter` with the same `MONGO_URI`
   (from your own computer is fine).

On Render the same settings work: Root Directory `server`, build command `npm install`,
start command `npm start`, health check path `/healthz`. Render's free service sleeps after
15 minutes without a request, and a sleeping server sends no reminders.

## 4. Frontend: Vercel

1. New project from the same repository. Set **Root Directory** to `client`.
   Vercel detects Vite (build command `npm run build`, output folder `dist`).
2. Add the environment variables from `client/.env.example`:

   | Variable | Value |
   |---|---|
   | `VITE_API_BASE_URL` | the backend address from step 3, no trailing slash |
   | `VITE_GOOGLE_CLIENT_ID` | the same value as `GOOGLE_CLIENT_ID` |

3. Deploy. `client/vercel.json` sends every path to the app, so a page reload on
   `/dashboard` works. On Cloudflare Pages or Netlify, `client/public/_redirects` does the same.
4. These values are read when the site is built. After changing one, deploy again.

## 5. Connect the two

1. On Railway set `CLIENT_ORIGINS` to the frontend address (for example
   `https://your-site.vercel.app`, no trailing slash) and let the service restart.
   The backend log prints `Allowed website origins: ...` at start.
2. In Google Cloud Console, on the OAuth client:
   - Authorized JavaScript origins: the frontend address
   - Authorized redirect URIs: `https://<backend address>/api/oauth/callback`

## 6. Check

- The backend log shows the allowed origins, the server time zone and
  `Reminders: scheduled <date> for N user(s)`.
- Sign up on the site. The sign-up code arrives by email (Brevo).
- Add a medicine with a dose a few minutes from now. The reminder appears on the open site.

## Things to know

- Reminders are timers inside the backend process. After a restart they are built again from
  the database, so nothing is lost, but a backend that is asleep sends nothing.
- A reminder reaches the user through the open website (a pop-up, and a browser notification
  when allowed). There is no SMS or push to a closed browser.
- A caregiver gets one email with a link to confirm their address before any summary is sent.
  The link points to the first address in `CLIENT_ORIGINS` (or to `CLIENT_URL` when set), so
  set it before real users add caregivers.
- The frontend and backend addresses are public. Every data route needs a login token, except
  sign-up, login and the caregiver's confirmation, which is protected by the single-use link.
