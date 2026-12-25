# Deployment guide

The recommended deployment uses one Vercel project with two Vercel Services:
the Vite client serves the site and the Express API handles `/api/*` requests.
MongoDB Atlas stores interview data, and the API calls Gemini server-side.
The repo-root `vercel.json` defines the services and routes. No deployment has
been made or verified yet.

The existing `render.yaml` is an alternative for hosting the API separately on
Render. Do not deploy both API services for the same Vercel frontend unless you
intentionally configure the client to call the separate Render origin.

## Vercel project

Import the repository as a single Vercel project and keep the project root at
the repository root. Do not select `client` as the project root: Vercel needs
the root `vercel.json` to build and route both services.

| Service | Root | Framework | Public routes |
| --- | --- | --- | --- |
| `client` | `client` | Vite | All non-API paths, including React Router routes |
| `ai-mock-interviewer-api` | `server` | Express | `/api/*` |

The API rewrite is ordered before the frontend catch-all and preserves the
original path. For example, `/api/interviews` reaches Express as
`/api/interviews`. The client service rewrites its paths to `index.html` so
direct navigation and refresh work for React Router routes.

Vercel detects the Vite and Express build settings from each service. The
server declares Node.js 22.x in `server/package.json`. Express exports its app
from `server/src/app.js`; the database connection is established on demand by
the API routes and readiness check.

## MongoDB Atlas

1. Create an Atlas cluster and a dedicated database user. Grant `readWrite`
   access only to the application's database.
2. In Atlas **Network Access**, permit connections from the Vercel service's
   outbound network according to the current Vercel/Atlas networking options.
   Do not use `0.0.0.0/0` for a production database unless you understand and
   explicitly accept that exposure.
3. Copy the Atlas application connection string, select a database name such
   as `ai_mock_interviewer`, and percent-encode special characters in the
   username and password.
4. Enter the complete URI only as the Vercel server environment variable
   `MONGODB_URI`. Never put it in a `VITE_` variable or commit it.

URI shape for documentation only:

```text
mongodb+srv://<db-user>:<encoded-password>@<cluster-host>/ai_mock_interviewer?retryWrites=true&w=majority
```

## Vercel environment variables

Add server variables to the Vercel project's Production environment. Vercel
shares project environment variables with services; do not create or expose
secrets as client build variables.

| Variable | Required | Value |
| --- | --- | --- |
| `NODE_ENV` | Yes | `production` |
| `MONGODB_URI` | Yes | Private Atlas URI |
| `GEMINI_API_KEY` | Yes | Private server-side Gemini key |
| `EVALUATION_PROVIDER` | Yes | `gemini` |
| `CLIENT_ORIGINS` | Yes | Comma-separated exact Vercel origin(s), no paths or trailing slash |
| `GEMINI_MODEL` | No | Defaults to `gemini-2.5-flash` |
| `GEMINI_REQUEST_TIMEOUT_MS` | No | Defaults to `20000` |
| `REQUEST_TIMEOUT_MS` | No | Defaults to `180000` |
| `MONGODB_SERVER_SELECTION_TIMEOUT_MS` | No | Defaults to `5000` |
| `VITE_API_BASE_URL` | No | Leave unset or empty; same-origin `/api` requests are routed by Vercel |

`CLIENT_ORIGINS` is used by the API's CORS middleware. Add the exact
production origin and any preview origins that need browser access. The API
key and database URI must never be prefixed with `VITE_`.

## Deploy

1. Push the changes, including the root `vercel.json`, to the Git repository.
2. In Vercel, import that repository as one project with the repository root
   as the project root. Confirm it detects both services.
3. Add the server environment variables above. Obtain the Vercel production
   origin, then set it in `CLIENT_ORIGINS` and redeploy if needed.
4. Deploy the project. The first Vercel deployment may be Production, so
   verify the configured secrets and database access before deploying.
5. Use the Vercel-assigned URL shown in the project; do not guess the URL.

## Production checks

Replace `<deployment-origin>` with the actual URL assigned by Vercel:

```sh
curl -i https://<deployment-origin>/api/health
curl -i https://<deployment-origin>/api/health/ready
```

The health endpoint should return HTTP 200. Readiness should return HTTP 200
with `database.connected: true`; otherwise check the `MONGODB_URI`, Atlas
network access, and database user permissions in Vercel's runtime logs.

Then verify all of the following against the deployed URL:

1. Open and refresh `/`, `/setup`, `/history`, `/interview/:id`, and
   `/report/:id`; React Router routes should load.
2. Confirm dashboard and history requests reach `/api` and return saved data.
3. Create a test interview, retrieve its questions, submit an answer, complete
   it, and generate an evaluation with Gemini.
4. Refresh the report and confirm it is still available from Atlas.
5. On a supported browser over HTTPS, test question playback, microphone
   permission, speech recognition, transcript editing, and typed fallback.
6. Test invalid IDs and requests, unavailable MongoDB, and Gemini failures.
   Failures must return explicit errors and must not produce fake evaluations.

Do not mark the app deployed until the assigned public URL and these checks
have been tested. No Vercel deployment, Atlas connection, or live Gemini call
has been performed as part of repository configuration.

## Limitations

- The app has no authentication, session ownership checks, or API rate
  limiting. Do not use real candidate data or expose Gemini billing to
  arbitrary users until those protections are added.
- Speech recognition support and accuracy depend on the browser and device.
- Interview questions come from the local mock provider; only answer
  evaluation uses Gemini when configured.
- Vercel Services are currently a Beta feature. Review Vercel plan limits and
  function duration limits, especially for interviews with many answers.
- The root `render.yaml` remains available for a separate Render API
  deployment, but that is a different architecture from this Vercel Services
  setup.
