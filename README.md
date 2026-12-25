# AI Mock Interviewer

An independently deployable React client and Express API. The client includes
a saved-data dashboard, interview setup, a browser-voice interview room,
generated performance reports, interview history, and workspace settings.
Interview sessions, questions, submitted transcripts, progress, and reports
use the Express API and MongoDB.

The repo-root `vercel.json` configures a Vercel multi-service deployment:
Vercel serves the client and routes `/api/*` to Express on the same origin.

## Features

- Configure a role, topics, difficulty, and question count before starting.
- Use browser speech synthesis for question playback and speech recognition
  where supported; text entry remains available as a fallback.
- Persist interview progress and submitted transcripts in MongoDB.
- Evaluate saved answers through a server-side Gemini adapter and retrieve
  reports after navigation or refresh.
- Review session history and dashboard scores from saved API data.
- Use a local question catalog because no authorized external provider endpoint
  was supplied.

## Architecture
p
```text
React/Vite browser
  ├─ React Router pages and reusable UI
  ├─ SpeechSynthesis / SpeechRecognition browser APIs
  └─ Same-origin /api requests
              │
              ▼
Vercel Services routes `/api/*` to Express
              │
              ▼
Express API
  ├─ Routes → controllers → validation → interview services
  ├─ Question and evaluation provider adapters
  └─ Mongoose models → MongoDB
              │
              └─ Gemini generateContent (server-side key only)
```

The client never receives `GEMINI_API_KEY`. Question generation, persistence,
and evaluation are separate server modules.

## Requirements

- Node.js 22.x
- npm

## Run locally

1. Copy `.env.example` to `server/.env`. The file contains placeholders only.
   Replace the MongoDB URI and Gemini key with your own values. For local
   development, the listed localhost origins are already allowed.
2. Optionally copy `client/.env.example` to `client/.env`. Leave
   `VITE_API_BASE_URL` empty for local development, where Vite proxies `/api`
   to port `5001`.
3. Install dependencies and start both apps from the project root:

   ```sh
   npm install
   npm run dev
   ```

   The client is served by Vite on port `5173`; the API listens on port `5001`.
   Vite proxies `/api` requests to the API server.
4. Open `http://localhost:5173`. The dashboard and interview history load
   persisted session data from the API. Create an interview from **New
   Interview**; the room opens only after the API successfully creates and
   persists its session. Liveness and readiness endpoints are
   `http://localhost:5001/api/health` and
   `http://localhost:5001/api/health/ready`.

To run either app separately, use `npm run dev:client` or `npm run dev:server`.
Build the frontend with `npm run build`.

### Environment variables

| Variable | App | Purpose |
| --- | --- | --- |
| `NODE_ENV` | Server | Runtime mode; use `production` when deployed. |
| `PORT` | Server | HTTP listen port; defaults to `5001`. |
| `MONGODB_URI` | Server | MongoDB Atlas or local MongoDB connection string. |
| `CLIENT_ORIGINS` | Server | Comma-separated exact browser origins allowed by CORS; no paths or trailing slashes. |
| `EVALUATION_PROVIDER` | Server | `gemini` by default; `heuristic_demo` is an explicitly selected non-AI evaluator. |
| `GEMINI_API_KEY` | Server | Secret key used only by the Gemini provider. |
| `GEMINI_MODEL` | Server | Gemini model name; defaults to `gemini-2.5-flash`. |
| `GEMINI_REQUEST_TIMEOUT_MS` | Server | Per-answer provider timeout; defaults to `20000`. |
| `REQUEST_TIMEOUT_MS` | Server | HTTP/database request timeout; defaults to `180000`. |
| `MONGODB_SERVER_SELECTION_TIMEOUT_MS` | Server | MongoDB connection timeout; defaults to `5000`. |
| `VITE_API_BASE_URL` | Client build | API origin for separately hosted deployments, e.g. `https://api.example.com`; leave empty when a reverse proxy serves `/api` on the frontend origin. |

The server exits on a configured but invalid/unreachable MongoDB connection.
If `MONGODB_URI` is unset, the API can start for development, but interview
routes return `503 DATABASE_UNAVAILABLE` and readiness returns `503`.

## Project structure

```text
client/
  .env.example              Optional public API-origin build setting
  index.html
  src/
    App.jsx                 Lazy-loaded React Router page routes
    app.css                 Tailwind CSS 4 theme and responsive design system
    api/
      client.js             Same-origin API requests and structured error handling
    components/
      AppLayout.jsx         Shared responsive navigation and API status
      ui.jsx                Reusable page, card, button, and state components
    pages/
      DashboardPage.jsx     Saved-session metrics, performance chart, recent sessions
      SetupPage.jsx         Role, topic, difficulty, and session creation
      InterviewRoomPage.jsx Browser speech controls and persisted answer workflow
      ReportPage.jsx        Saved report, score charts, and answer feedback
      HistoryPage.jsx       Searchable, filterable persisted session history
      SettingsPage.jsx      Local preview preferences
    hooks/
      useSpeechRecognition.js  Web Speech recognition and transcript state
      useSpeechSynthesis.js    Question playback using browser speech synthesis
    main.jsx                React entry point and router setup
  vite.config.js            React/Tailwind plugins and API development proxy
    package-lock.json         Standalone frontend dependency lock
server/
  src/
    app.js                  Express middleware and route registration
    config/env.js           Server environment configuration
    controllers/            HTTP request handlers
    database/connect.js     MongoDB connection and index initialization
    middleware/             Database guard and centralized JSON errors
    models/                 Session, question, answer, and evaluation schemas
    providers/
      questionProvider.js   Local topic/difficulty question catalog
      geminiEvaluationProvider.js Server-side Gemini API adapter and JSON schema
      heuristicDemoEvaluationProvider.js Explicitly selected non-AI demo adapter
    services/
      evaluationService.js  Provider selection, validation, and score methodology
      interviewService.js   Session, answer, progress, and report logic
    validators/              Request validation
    routes/                 Express route definitions
    index.js                API startup and timeout configuration
  test/
    interviewApi.test.js    Provider and Mongo-backed API integration tests
.env.example                Server-side environment variable template
vercel.json                 Vercel client/API services and public path routing
```

## Main dependencies

- **React / React DOM** render the browser application; **Vite** provides its
  development server and production build.
- **React Router DOM** handles client-side routes.
- **Tailwind CSS 4** provides utility styling through its official Vite plugin;
  this avoids the older PostCSS/Tailwind configuration flow.
- **Lucide React** supplies interface icons; **Recharts** renders the dashboard
  trend and report score visualizations.
- **React.lazy / Suspense** load page bundles on navigation and provide a real
  route-loading state.
- **Express** provides the HTTP API; **Mongoose** manages MongoDB connections
  and schemas; **dotenv** loads server-local environment values.
- Gemini uses Node's built-in `fetch`; no client SDK or frontend credential
  is needed. The server adapter sends structured JSON requests and validates
  each response before persistence.
- **concurrently** runs the independent client and server development processes
  from one root command.

## Interview API

All interview endpoints use the JSON envelope `{ "success": true, "data": ... }`.
Errors use `{ "success": false, "error": { "code", "message", "details" } }`.
Interview endpoints return `503 DATABASE_UNAVAILABLE` until MongoDB is
connected. IDs and request bodies are validated before operations are run.

| Method and path | Purpose |
| --- | --- |
| `POST /api/interviews` | Create a session and generate its questions. Body: `targetRole`, `selectedTopics`, `difficulty`, `totalQuestions` (`5`, `10`, or `15`), and optional `candidateName`. |
| `GET /api/interviews` | Get paginated history; accepts `page`, `limit`, and `status` query parameters. |
| `GET /api/interviews/:id` | Get a session, its questions, and submitted answers. |
| `GET /api/interviews/:id/questions` | Get ordered questions and answered/skipped state. |
| `POST /api/interviews/:id/answers` | Save one transcript. Body: `questionId`, `transcript`, and optional `duration` in seconds. A unique index prevents duplicate answers per session question. |
| `PATCH /api/interviews/:id/progress` | Advance by at most one question. Body: `currentQuestionIndex`; passing an unanswered question records it as skipped. |
| `POST /api/interviews/:id/complete` | Complete after every question has been answered or skipped. Repeating the request is safe. |
| `POST /api/interviews/:id/evaluate` | Evaluate submitted transcripts with the configured server-side provider and generate a report. Requires a completed session and at least one answer. A failed provider call returns an error; successful individual evaluations are retained so a retry can continue. |
| `GET /api/interviews/:id/report` | Retrieve the generated report for a completed session, including duration, answer counts, skill metrics, question feedback, and recommended practice topics. |
| `GET /api/health` | Liveness check for the HTTP process; includes database connection status without exposing connection details. |
| `GET /api/health/ready` | Readiness check; returns `503` until MongoDB is connected. |

The isolated mock question provider supports React, Node.js, JavaScript,
Python, SQL, DSA, System Design, and MongoDB at all three difficulty levels.
It is local because no authorized external question-provider endpoint was
supplied; no private API is accessed.

## Database schema

| Model | Stored data and relationships |
| --- | --- |
| `InterviewSession` | Optional candidate name, target role, selected topics, difficulty, total questions, question references, current index, skipped question IDs, status, start/completion timestamps, and overall score. Mongoose also stores creation/update timestamps. |
| `Question` | Question text, category, topic, difficulty, and expected concepts. Questions are generated for a session by the local provider. |
| `Answer` | Interview and question references, submitted transcript, duration in seconds, optional evaluation reference, and submission timestamp. A unique compound index prevents duplicate answers for a session question. |
| `Evaluation` | Five 0–10 criterion scores, weighted overall score, strengths, missing concepts, technical mistakes, improvements, feedback, example answer, score scale, and provider name. Each answer has at most one saved evaluation. |

Sessions own ordered question references. Answers and evaluations refer back
to their owning session, so submitted work and reports can be retrieved after a
browser refresh.

## Gemini answer evaluation

The default `gemini` provider sends the question, candidate transcript, target
role, topic, difficulty, and expected concepts from the Express server to the
Gemini `generateContent` endpoint. It requests schema-constrained JSON and
validates every score, list, and text field before saving the evaluation.
Set `GEMINI_MODEL` or `GEMINI_REQUEST_TIMEOUT_MS` in `server/.env` to configure
the model or per-answer timeout.

Scores for technical accuracy, relevance, depth, clarity, and communication
are integers from 0–10. An answer's overall score is the rounded weighted
average: technical accuracy 30%, relevance 25%, depth 20%, clarity 15%, and
communication 10%. The interview score is the arithmetic mean of submitted
answer scores; skipped questions are excluded. Reports include the aggregate
summary, strengths, improvement areas, recommendations, missing concepts,
technical mistakes, and an improved example answer. The evaluator is
instruction-aware, avoids inferring candidate achievements, and flags very
short transcripts as insufficient evidence. The API retains its 0–10 scoring
scale; the report page scales those saved values proportionally to 0–100 for
display.

Gemini timeouts, provider errors, missing credentials, and malformed output
return explicit API errors. No heuristic result is substituted on failure.
Successful answer evaluations are stored independently, so retrying
`POST /api/interviews/:id/evaluate` skips work already saved. At most three
Gemini requests run concurrently.

`heuristic_demo` remains available only when explicitly selected. It is not an
LLM and is clearly identified in reports. Existing 0–100 demo evaluations are
normalized when returned so reports use the current 0–10 scoring scale.

## API tests

The Node test runner includes Gemini adapter tests using a stubbed HTTP
response and an end-to-end API integration test. No real Gemini key or request
is used by tests. The MongoDB integration test runs when `TEST_MONGODB_URI`
points to a disposable database whose name contains `test`; it clears only the
test collections before and after the run:

```sh
TEST_MONGODB_URI=mongodb://127.0.0.1:27017/ai_mock_interviewer_test npm run test:server
```

Without that variable, the integration test is reported as skipped.

The frontend calls the interview API through Vite’s same-origin proxy. Its
shared request helper preserves the server’s structured error messages and
does not expose server environment variables.

## Browser voice support and limitations

The room uses the browser `SpeechSynthesis` API to read questions and the
browser `SpeechRecognition`/`webkitSpeechRecognition` API to transcribe
answers. Speech recognition support varies by browser and operating system;
some implementations use a remote recognition service and may require a
network connection. A working microphone, a secure context (HTTPS or
localhost), and user-granted permission are required. Firefox and some Safari
versions do not expose speech recognition. In unsupported browsers, or after
permission/network failures, candidates can type and edit answers instead.

Speech synthesis voices and playback behavior also vary by platform and may be
blocked by browser autoplay policies. Questions remain visible, and playback
can be repeated or stopped. The room’s animated waveform is a decorative
listening indicator, not a measurement of microphone volume. Speech is not
stored as audio; only an explicitly submitted transcript is sent to the API.

Dashboard, history, and report scores are loaded from saved API data; the
client does not substitute sample report scores. Reports identify the provider
that generated them. Gemini evaluations are model-generated feedback, not a
verified certification; `heuristic_demo` is only used when explicitly selected.

## Deployment preparation

The repo-root [vercel.json](./vercel.json) configures the Vercel client and API
services. [render.yaml](./render.yaml) remains an alternative for hosting the
API separately on Render. Follow [DEPLOYMENT.md](./DEPLOYMENT.md) for the
multi-service setup, Atlas access, environment variables, and smoke tests. The
application has not been deployed.

## Known limitations and security considerations

- There is no account system or per-session authorization. Anyone who obtains
  a session URL can retrieve its questions, transcripts, and report. Do not
  expose this API publicly with real candidate data until authentication and
  ownership checks are implemented.
- The API has no persistent rate limiting. Protect public deployments with an
  authenticated gateway or add API-level rate limits before accepting
  untrusted traffic; evaluation requests can incur Gemini usage charges.
- Only submitted transcripts and evaluations are persisted. A draft answer
  that has not been submitted is lost if the browser is refreshed.
- The local question provider produces templated questions, not questions
  tailored by a live external service.
- Browser speech recognition availability and transcription quality depend on
  the user's browser, microphone, permissions, network, and possibly a
  browser-managed remote service. Real microphone transcription is not
  guaranteed by automated/API tests.
- Automated Gemini tests stub the provider response. No live Gemini key or
  request is used by the test suite.
- Dashboard and history pages load at most the latest 100 sessions per request;
  the API itself supports pagination.
- `heuristic_demo` is a non-AI rubric estimate. Use `gemini` for model-based
  feedback, and treat all generated evaluations as practice guidance rather
  than a verified assessment.
