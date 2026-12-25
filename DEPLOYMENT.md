# Deployment guide

This repository is a Node/npm-workspaces monorepo. Vercel serves the static
React/Vite client; Render runs the Express API; MongoDB Atlas stores interviews.
The API calls Gemini server-side. No deployment has been made or verified yet.

## Before you begin

- Push this repository to a Git provider accessible to your Vercel and Render
  accounts.
- Sign in to Vercel, Render, MongoDB Atlas, and Google AI Studio (or the
  authorized Gemini key source) yourself. Never paste credentials into chat,
  source control, frontend settings, or build logs.
- The app currently has no login, per-session access controls, or API rate
  limiting. A public deployment is suitable only for non-sensitive demos and
  testing until those protections are added. Anyone who knows a session ID can
  access its saved interview and report.

## 1. Configure MongoDB Atlas

1. Create an Atlas cluster and a dedicated database user. Grant the user
   `readWrite` access only to the application's database.
2. In **Network Access**, allow only the Render service's outbound IP
   addresses. Find the relevant outbound addresses in the Render service
   details and keep this list current. If your Render plan cannot provide
   stable outbound addresses, choose a supported static-egress option. Do not
   use `0.0.0.0/0` for a production database.
3. Copy Atlas's application connection string. Replace its username,
   password, and host with the real values and use a database name such as
   `ai_mock_interviewer`. Percent-encode special characters in the username
   and password as required by MongoDB URI syntax.
4. Keep the complete URI private; it is entered only as the Render
   `MONGODB_URI` environment variable.

Atlas URI shape (documentation only; not a usable credential):

```text
mongodb+srv://<db-user>:<encoded-password>@<cluster-host>/ai_mock_interviewer?retryWrites=true&w=majority
```

## 2. Deploy the API to Render

Create a **Web Service** from the repository (or use the included
`render.yaml` Blueprint).

| Render setting | Value |
| --- | --- |
| Runtime | Node |
| Root Directory | `server` |
| Build Command | `npm install` |
| Start Command | `npm start` |
| Health Check Path | `/api/health/ready` |
| Node.js version | `>=22.0.0 <23.0.0`, constrained by `server/package.json` |

Render supplies `PORT`; the Express server listens on that port and binds to
`0.0.0.0`. The readiness endpoint returns HTTP 200 only after MongoDB connects.
Use `/api/health` for liveness diagnostics.

Add these variables in the Render service's **Environment** settings. The
Blueprint prompts for values marked `sync: false`.

| Variable | Required value |
| --- | --- |
| `NODE_ENV` | `production` |
| `MONGODB_URI` | Private Atlas connection string from step 1 |
| `GEMINI_API_KEY` | Server-side Gemini API key |
| `EVALUATION_PROVIDER` | `gemini` |
| `CLIENT_ORIGINS` | Exact Vercel production origin, e.g. `https://your-project.vercel.app`; no path or trailing slash |
| `GEMINI_MODEL` | Optional; defaults to `gemini-2.5-flash` |
| `GEMINI_REQUEST_TIMEOUT_MS` | Optional; defaults to `20000` |
| `REQUEST_TIMEOUT_MS` | Optional; defaults to `180000` |
| `MONGODB_SERVER_SELECTION_TIMEOUT_MS` | Optional; defaults to `5000` |
| `PORT` | Do not set manually; Render provides it |

The Vercel production origin is needed for `CLIENT_ORIGINS`. You can first
create the Vercel project to learn its assigned domain, then configure this
Render value. Save the generated Render URL, for example
`https://<service-name>.onrender.com`; the actual hostname is assigned by
Render and must not be guessed.

After the first deploy, verify:

```sh
curl -i https://<your-render-service>.onrender.com/api/health
curl -i https://<your-render-service>.onrender.com/api/health/ready
```

The readiness request should return HTTP 200 and report a connected database.
If it does not, check Atlas network access, database user privileges, URI
encoding, and Render logs. Server error logs intentionally omit raw error
objects to avoid accidentally logging credentials.

## 3. Deploy the frontend to Vercel

Import the same repository as a Vercel project and select **Import client as a
project**. Set the Root Directory to `client`; this keeps Vercel limited to the
React frontend while Render deploys the API separately. The client has its own
lockfile. `client/vercel.json` configures React Router's SPA fallback:

| Vercel setting | Value |
| --- | --- |
| Root Directory | `client` |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| SPA routing | `client/vercel.json` rewrites routes to `index.html` |

Set this Production environment variable in Vercel before the final production
build:

| Variable | Value |
| --- | --- |
| `VITE_API_BASE_URL` | Render API origin only, e.g. `https://<service-name>.onrender.com`, without `/api` or trailing slash |

`VITE_API_BASE_URL` is public client configuration, not a secret. Never add
`GEMINI_API_KEY` or `MONGODB_URI` to Vercel or any `VITE_` variable.

Deployment order to resolve the cross-origin URLs:

1. Create the Vercel project and deploy once to obtain its assigned production
   domain. The app can build before the API URL is set, but it will not yet be
   able to load API data.
2. Add that exact `https://...` origin to Render's `CLIENT_ORIGINS` and deploy
   or restart the Render service.
3. Add the Render origin to Vercel's `VITE_API_BASE_URL` for Production and
   redeploy the frontend.
4. Test the final production URL only after both settings are updated.

For Vercel Preview deployments, add each preview origin explicitly to
`CLIENT_ORIGINS` if previews need API access. The API does not allow wildcard
origins or credentialed CORS.

## Environment files and variables

Local examples are in the root `.env.example` (server) and
`client/.env.example` (client). Local `.env` files are ignored by Git. The
server reads the variables below; only `VITE_API_BASE_URL` is consumed by the
frontend.

| Variable | Application | Required in production | Notes |
| --- | --- | --- | --- |
| `PORT` | Render API | No | Supplied by Render; locally defaults to `5001`. |
| `NODE_ENV` | Render API | Yes | Set to `production`. |
| `MONGODB_URI` | Render API | Yes | Atlas URI, secret. |
| `CLIENT_ORIGINS` | Render API | Yes | Comma-separated exact allowed origins. |
| `EVALUATION_PROVIDER` | Render API | Yes | Set to `gemini`, not `heuristic_demo`. |
| `GEMINI_API_KEY` | Render API | Yes | Secret; never a frontend variable. |
| `GEMINI_MODEL` | Render API | No | Defaults to `gemini-2.5-flash`. |
| `GEMINI_REQUEST_TIMEOUT_MS` | Render API | No | Defaults to `20000`. |
| `REQUEST_TIMEOUT_MS` | Render API | No | Defaults to `180000`. |
| `MONGODB_SERVER_SELECTION_TIMEOUT_MS` | Render API | No | Defaults to `5000`. |
| `VITE_API_BASE_URL` | Vercel build | Yes | Public Render API origin, no `/api` suffix. Empty means same-origin. |

## Production verification

Run these checks using your actual provider URLs:

1. Open the Vercel URL and refresh `/`, `/setup`, `/history`, and a saved
   `/report/:id` route directly. No route should return a Vercel 404.
2. Confirm dashboard/history API data loads and the browser console has no
   CORS or failed API-origin errors.
3. Confirm Render `/api/health` returns 200 and `/api/health/ready` returns
   200 with `database.connected: true`.
4. Send a preflight request from the real Vercel origin and confirm the
   `Access-Control-Allow-Origin` response exactly matches it:

   ```sh
   curl -i -X OPTIONS 'https://<your-render-service>.onrender.com/api/interviews' \
     -H 'Origin: https://<your-vercel-project>.vercel.app' \
     -H 'Access-Control-Request-Method: POST' \
     -H 'Access-Control-Request-Headers: content-type'
   ```

5. Create a test interview in the UI. Verify question retrieval, submit a typed
   answer, finish the session, and confirm Gemini generates the report. Refresh
   the report and check it remains available from Atlas.
6. Verify interview history includes the session. Delete test data using an
   authorized maintenance path if one is added; there is currently no admin
   deletion UI.
7. In a supported browser over HTTPS, test question playback, microphone
   permission, real recognition, transcript editing, and typed fallback. Speech
   recognition availability depends on the browser and may use a browser-
   managed service.
8. Check negative cases: malformed request/ID, unlisted CORS origin, missing
   database, and Gemini failure. These should return safe explicit errors; a
   failed Gemini evaluation can be retried without replacing it with fake
   scores.

Do not report the application as deployed until these checks pass using the
actual public URLs. No live Gemini call, Atlas connection, or provider
deployment has been performed as part of this repository preparation.

## Known limitations and production risks

- No authentication, session ownership checks, or API rate limiting. Do not
  use real candidate personal data or expose Gemini billing to arbitrary users
  until these protections are implemented.
- Speech recognition support, permission, and transcription quality are
  browser/device dependent and cannot be guaranteed by a frontend build.
- The question provider is a local mock catalog. Only Gemini answer evaluation
  is live AI when correctly configured.
- A working browser/API production workflow still requires manually provisioned
  Atlas, Render, Vercel, and Gemini credentials and testing on their actual
  public hosts.
