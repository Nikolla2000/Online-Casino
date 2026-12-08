# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

"Elite Casino" — a portfolio full-stack casino (not real gambling). Two independent npm projects, no root `package.json`:

- `client/` — React 18 + Vite SPA (Redux Toolkit, TanStack Query, React Router 6, Socket.io client, SCSS/Bootstrap/MUI/Tailwind). Deployed to Netlify.
- `server/` — Node 22 + Express 4 (CommonJS), Mongoose/MongoDB, Redis, Socket.io, Groq AI chatbot, Zod, Jest. Deployed to Render.

## Commands

Run each in its own directory (`cd client` / `cd server`).

**Client**
- `npm run dev` — Vite dev server (port 5173)
- `npm run build` / `npm run preview`
- `npm run lint` — ESLint, `--max-warnings 0`
- `npm test` — `vitest run` (happy-dom); `npm run test:watch`, `npm run test:coverage`
- Single test: `npx vitest run src/Pages/SlotsPage/tests/SpinButton.test.jsx` or `npx vitest run -t "test name"`

**Server**
- `npm start` — `nodemon app.js` (port `PORT` or 3000)
- `npm test` — Jest (matches `**/__tests__/**/*.test.js`); `npm run test:coverage`
- Single test: `npx jest __tests__/unit/services/slotsService.test.js` or `npx jest -t "test name"`

**Full stack:** `docker compose up --build` from the repo root (uses `server/.env` and `client/.env`; MongoDB is external — the compose mongo service is commented out).

## Environment

- Server `.env`: `MONGO_URL`, `REDIS_URL` (defaults to `redis://localhost:6379`), `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`, `NODE_ENV`, `LOCAL_FRONTEND_URL` / `PRODUCTION_FRONTEND_URL` (CORS for both Express and Socket.io), `GROQ_AI_*`, `SMTP_*`, `CONTACT_EMAIL`. See `.github/workflows/server.yml` for the full list.
- Client `.env`: `VITE_ENV`, `VITE_LOCAL_SERVER_URL`, `VITE_PRODUCTION_SERVER_URL`, `VITE_GOOGLE_*`, `VITE_ADMIN_USER*`. The server URL includes the `/server` prefix; API paths in client code are relative to it (e.g. `/v1/user/stats`). `VITE_ENV !== 'production'` selects the local URL. Client tests in CI need the three `VITE_ENV`/`*_SERVER_URL` vars.

## CI/CD

`.github/workflows/client.yml` and `server.yml` trigger on changes under their respective folder. Tests gate deployment; pushes to `main` deploy (client → Netlify, server → Render deploy hook).

## Server architecture

- `app.js` wires everything and exports `app` (only connects to Mongo/Redis and listens when run directly — Supertest imports it). All routes live under `/server`: `/server/v1/{user,auth,email,chats,chatbot,game}` and `/server/v2/users`. Swagger UI at `/server/docs`, generated from `@swagger` JSDoc blocks in the router files (`config/swagger.js`, shared schemas in `docs/schemas.js`) — keep those comments updated when changing endpoints.
- Layering: `routes/` → `controllers/` (thin, wrapped in `helpers/asyncHandler`) → `services/` (business logic; services are singleton class instances, e.g. `slotsService`, `rouletteService`, `userService`). Older controllers still contain logic directly; v2 user routes are the newer, RESTful versions of v1 user endpoints.
- Auth: `middleware/authentication.js` `verifyJWT` reads `Authorization: Bearer`, sets `req.userId`. Refresh token is in an HTTP-only cookie; access token lives in the client's Redux state (never localStorage).
- Errors: throw `AppError` (`middleware/errorHandler.js`) or subclasses in `helpers/errors.js` (`ValidationError`, `NotFoundError`, …); the global `errorHandler` formats responses and logs via Winston (`helpers/logger.js`).
- Validation: `middleware/validateRequest.js` takes a Zod schema of shape `{ body, query, params }` (schemas in `validation-schemas/`) and puts the result on `req.validatedData`.
- Rate limiting is Redis-backed (`middleware/rateLimiterRedis.js`, `config/redisRateLimitStore.js`): a general limiter plus specific ones for auth, chatbot and game routes.
- Games are fully server-authoritative: the client sends only bet params; services validate, generate the result, update the user with a single atomic `$inc`, and return the full outcome. `GameHistory`/`Transaction` records are written **only when `NODE_ENV === 'production'`**. After each round, Redis cache keys `user:stats:<id>`, `user:history:<id>`, `user:recent-activity:<id>` are invalidated — keep that in sync with caching in `userService` (also `user:profile:<id>`).
- Real-time chat: `socket/socket.js`. Rooms are `user_<userId>` and `chat_<chatId>`. A new conversation starts with a client-generated `temp_…` chat id; on first `private_message` the server creates the `Chat` and emits `chat_created { tempChatId, realChatId }`.

## Server testing

`jest.setup.js` mocks `config/redis` globally with jest fns and runs an in-memory MongoDB (`mongodb-memory-server`), wiping all collections after each test. Integration tests use Supertest against the exported `app`; `__tests__/setup/testHelpers.js` provides `generateTestToken(userId)`.

## Client architecture

- Entry `src/main.jsx` → providers (Redux, React Query, `SocketProvider`) → `router/Router.jsx` (routes defined in `utils/routes.jsx`; private pages wrapped in `ProtectedRoute`).
- `src/axiosConfig.js` exports the shared `api` instance. `setupInterceptors(store)` (called from `redux/store/store.js`) attaches the access token and, on 401/403, dispatches `auth/refresh` and retries once; also toasts on 429.
- Redux slices in `src/redux/features/*` (auth, authModals, slotMachine, roulette, chat, socket, aiChatbot). Server data fetching increasingly uses React Query hooks in `src/hooks/` and API wrappers in `src/services/api/`; older code calls `api` directly from `src/lib/`.
- Sockets: the live chat uses `client/context/SocketContext.jsx` (note: outside `src/`), connected based on auth state. `redux/features/socket` + `hooks/useSocket.js` + `redux/middleware/socketMiddleware.js` are an alternate Redux-based path; the middleware is not registered in the store.
- Styling: per-component `.scss` files, shared colors in `src/colorConstants.scss`.

## Client testing

Vitest with globals, happy-dom, `mockReset: true`; setup in `src/setupTests.js` (media file mocks, `matchMedia`). Use `renderWithProviders` from `src/utils/testUtils.jsx` to render with a real Redux store (optionally seeded with initial state), a test `QueryClient` and `BrowserRouter`. The same file exports `mockUseQuery` / `mockUseMutation` for stubbing React Query hooks.
