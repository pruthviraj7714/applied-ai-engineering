# Knowledge AI — core project

One continuing document Q&A application, including the NotebookLM-style features.

## Planned scope

Typed API → parsing/chunking → evaluated retrieval → queued ingestion → grounded multi-document answers. PostgreSQL/Prisma, Redis/BullMQ, Qdrant, Docker, and model APIs are introduced only when their lessons need them.

## Completion evidence

An indexed fixture, evaluation results, traceable citations, insufficient-evidence handling, and isolation checks.

## Run the Day 2 backend

From the repository root:

```sh
cd projects/knowledge-ai
npm ci
npm run dev
```

In another terminal:

```sh
curl -i http://127.0.0.1:3000/health
```

Expected: HTTP `200` with JSON `{"status":"ok","service":"knowledge-ai"}`. This is a liveness endpoint: it confirms the HTTP application can respond, not that a database or model provider is ready.

- `src/app.ts` defines the Express application and routes.
- `src/server.ts` validates `PORT` and opens a local listener (default `3000`).
- `npm run dev` runs TypeScript with Node's native type stripping. It does not type-check. Restart it after editing a file.
- `npm run typecheck` checks types without emitting JavaScript.
- `npm run build` compiles to `dist`; `npm start` runs that JavaScript.
- `PORT=3001 npm run dev` selects another port. Stop the server with Ctrl+C.

The `.ts` import in source is rewritten to `.js` during compilation. Dependencies are pinned in `package.json` and `package-lock.json`; use `npm ci` to reproduce the installation.

## Receive a question

First create a document using `POST /documents` below. Replace `YOUR_DOCUMENT_ID` with its returned ID. The question contract now requires `documentId`; earlier question-only examples must include it.

```sh
curl -i http://127.0.0.1:3000/questions \
  -H 'Content-Type: application/json' \
  -d '{"question":"How long does shipping take?","documentId":"YOUR_DOCUMENT_ID"}'
```

Expected: HTTP `200` with `{"status":"received","question":"How long does shipping take?","documentId":"YOUR_DOCUMENT_ID"}`. Empty, missing, or non-string questions return HTTP `400` with `{"error":"question must be a non-empty string"}`. Invalid/missing `documentId` values return HTTP `400` with `{"error":"documentId must be a non-empty string"}`. A non-empty ID that does not exist returns HTTP `404` with `{"error":"Document not found"}`. Both fields are trimmed. JSON request bodies are limited to 16 KB.

This route looks up the selected document and acknowledges the question. It does not search passages, generate an answer, or queue work. An existing document ID establishes scope in this local demo; it is not user authorization. Malformed JSON returns HTTP `400` with `{"error":"Invalid JSON"}` through error middleware registered after the routes and 404 fallback. Other errors are delegated to Express's default handler; for example, bodies exceeding 16 KB still return HTTP `413`.

Try a deliberately incomplete JSON body:

```sh
curl -i http://127.0.0.1:3000/questions \
  -H 'Content-Type: application/json' \
  -d '{"question":'
```

Unknown routes return HTTP `404` with `{"error":"Route not found"}`. The fallback is registered after the health and question routes.

## Create a plain-text document

```sh
curl -i http://127.0.0.1:3000/documents \
  -H 'Content-Type: application/json' \
  -d '{"title":"Shipping policy","text":"Shipping takes 3 to 5 business days."}'
```

Expected: HTTP `201` with `id` (generated UUID), `title`, `text`, and `createdAt` (ISO timestamp). Both input fields must be non-empty strings; leading/trailing whitespace is trimmed. Invalid fields return HTTP `400` with a JSON error. The shared 16 KB JSON body limit also applies here.

`src/document-store.ts` keeps records in a process-local `Map`, keyed by ID. Records disappear on restart and are not shared between server processes. This is a local, single-user learning backend without authentication; use synthetic data.

## Retrieve a document

Copy the `id` from the creation response and substitute it below:

```sh
curl -i http://127.0.0.1:3000/documents/YOUR_DOCUMENT_ID
```

`GET /documents/:id` uses the store's `getDocument` function. Existing IDs return HTTP `200` with the full stored document. Unknown IDs return HTTP `404` with `{"error":"Document not found"}`. Create and retrieve within the same server run, since restarting clears the store.

## Retrieve stored chunks

Document creation now generates structure-aware chunks with a maximum size of 500 UTF-16 code units and no overlap. The document and its chunks are stored together in memory. This small synchronous step runs during creation; background ingestion comes later.

```sh
curl -i http://127.0.0.1:3000/documents/YOUR_DOCUMENT_ID/chunks
```

Expected: HTTP `200` with `{"documentId":"...","chunks":[...]}`. Each chunk contains its text, ID, document ID, index, and exclusive-end source offsets. Unknown document IDs return HTTP `404` with `{"error":"Document not found"}`. The route reads existing chunks rather than splitting again.

Creating a record does not embed or index it. The question route still acknowledges questions only.

## Fixed-size chunking demo

Run `npm run demo:chunks` from this project folder. It compares fixed-size splitting, overlap, and structure-aware splitting. HTTP creation uses `src/structure-aware-chunker.ts`; the fixed-size variant remains available for comparison. See the [Day 3 lesson](../../03-chunking-strategies/README.md) for offset semantics and limitations.

Run `npm run demo:policy` for a checked comparison on `fixtures/returns-policy.txt`, a fictional store policy. It shows a return-window phrase recovered by overlap and a single order-number instruction duplicated across chunks. The 90/25 settings deliberately expose boundaries and do not change the HTTP ingestion default of 500. Reported code-unit totals are not token counts or measured API costs.

Status: local backend, health route, validated question receipt, and plain-text document creation implemented. File ingestion, persistent databases, retrieval, and model calls are not implemented yet.
