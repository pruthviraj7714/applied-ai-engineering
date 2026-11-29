# Day 02 — RAG architecture and TypeScript application shell

## Learning target

Offline indexing versus online querying; API contracts, async work, configuration, and basic TypeScript tooling.

## Deliverable

Create the Knowledge AI service skeleton with typed request/response contracts and a health endpoint.

## Review checkpoint

Trace one upload and one question through the components without conflating the two pipelines.

Use the [learning workflow](../docs/LEARNING_WORKFLOW.md) for theory, architecture, implementation, failure analysis, interview practice, and notes. This is a lesson outline; implementation is completed during the session.

## Step 1 — Run the backend

The implementation lives in [Knowledge AI](../projects/knowledge-ai/README.md).

```sh
cd projects/knowledge-ai
npm ci
npm run dev
```

Node runs our TypeScript directly in development. Separately, run `npm run typecheck` to catch type errors. Running code alone does not perform that check.

## Step 2 — Call the health endpoint

In a second terminal:

```sh
curl -i http://127.0.0.1:3000/health
```

The request path is: HTTP request → Express → matching `GET /health` handler → HTTP 200 JSON response.

## Step 3 — Read the two files

`src/app.ts` creates the app and registers a route. `src/server.ts` starts the network listener. Keeping them separate lets us use the app without automatically opening a fixed port.

`HealthResponse` checks the response shape during type-checking. External inputs will need runtime validation when we introduce them.

This endpoint is a liveness check. It does not verify database connectivity or RAG correctness. Upload/question contracts and the remaining architecture checkpoint follow after this first step.

Official references: [Express installation](https://expressjs.com/en/starter/installing/), [TypeScript compiler options](https://www.typescriptlang.org/tsconfig/).

## Step 4 — Trace document creation and a scoped question

Use the [project request examples](../projects/knowledge-ai/README.md) to create a document, retrieve it by ID, and submit a question with that `documentId`.

- Document intake: request → JSON parser → validate title/text → store record in memory → HTTP 201.
- Question receipt: request → JSON parser → validate question/documentId → look up existing document → HTTP 200 acknowledgment.
- Invalid fields return 400; a missing document returns 404; malformed JSON goes to error middleware.

These are separate requests. Document creation currently stores text only; chunking, embedding, and indexing are future ingestion steps. Question receipt selects a document only; passage retrieval and generation are future query steps. The in-memory store is not durable, and lookup is not authorization.

Review checkpoint: explain why asking another question should reuse the stored document rather than upload it again, and identify where the future ingestion and query stages will attach.

## Day 2 recap

- Built an Express backend with TypeScript type-checking and compilation.
- Added health, document create/read, and document-scoped question receipt endpoints.
- Validated external fields at runtime and typed successful responses.
- Returned JSON errors for invalid fields, missing resources/routes, and malformed JSON.
- Verified successful flows and error cases over HTTP; type-checking and build passed.

Final learner review: the document is already stored, so subsequent questions reuse its ID instead of uploading it again. Future ingestion work can also be reused until content or indexing configuration changes.

Current limits: process-local storage clears on restart; no authentication, file parsing, chunking, embeddings, or generated answers yet. Next: Day 3 introduces chunking while retaining source provenance.
