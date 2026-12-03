# RagTrace Frontend

React + TypeScript + Vite + Tailwind CSS frontend for RagTrace.

## Requirements

- Node.js 20.19+ or 22.12+ (developed with Node 24)

## Setup

```bash
cd frontend
npm install
cp .env.example .env.local   # optional; adjust VITE_API_BASE_URL if needed
```

`VITE_API_BASE_URL` is the backend's address. It defaults to `http://localhost:8000`.

`VITE_*` variables are bundled into browser code and are **public**. Never put secrets
(such as the Anthropic API key) in frontend environment files. The backend handles all
communication with Anthropic.

## Scripts

| Command              | Description                                      |
| -------------------- | ------------------------------------------------ |
| `npm run dev`        | Start the dev server at http://localhost:5173    |
| `npm test`           | Run tests once with Vitest                       |
| `npm run test:watch` | Run tests in watch mode                          |
| `npm run lint`       | Lint with oxlint                                 |
| `npm run build`      | Type-check and create a production build `dist/` |
| `npm run preview`    | Serve the production build locally               |

The dev server uses port 5173 because the backend's CORS configuration allows
`http://localhost:5173`.

## Pages

| URL           | Page                               |
| ------------- | ---------------------------------- |
| `/`           | Redirects to `/ask`                |
| `/ask`        | Ask questions about your documents |
| `/documents`  | Manage uploaded documents          |
| anything else | Page not found                     |

The Documents page loads real data from the backend (`GET /documents`), so start the
backend first (see the root README). If it isn't running, the page shows a connection
error with a "Try again" button.

Routing uses React Router. When deploying, the host must serve `index.html` for every
path (an "SPA fallback") so that opening `/documents` directly works. The Vite dev and
preview servers already do this.

## Folder structure

```
src/
  api/          # API client and backend request functions
  components/   # Reusable React components
  types/        # Shared TypeScript types (e.g. API response shapes)
  test/         # Test setup
  App.tsx       # Root component
  main.tsx      # Entry point
  index.css     # Tailwind CSS import
```
