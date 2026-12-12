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

## Create a Markdown, HTML, or PDF document

Use `format: "markdown"` or `format: "html"` with the source markup in `text`. For example:

```sh
curl -i http://127.0.0.1:3000/documents \
  -H 'Content-Type: application/json' \
  -d '{"title":"Returns","format":"markdown","text":"# Returns\n\nRefunds take **5 days**."}'
```

PDFs use `format: "pdf"` and a `base64` field containing standard base64-encoded PDF bytes. Run this example from `projects/knowledge-ai` with the server running.

```sh
node --input-type=module <<'NODE'
import { readFile } from 'node:fs/promises';

const bytes = await readFile('fixtures/returns-policy.pdf');
const response = await fetch('http://127.0.0.1:3000/documents', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ title: 'Returns', format: 'pdf', base64: bytes.toString('base64') }),
});
const document = await response.json();
console.log(response.status, document);
if (response.ok) {
  const chunks = await fetch(`http://127.0.0.1:3000/documents/${document.id}/chunks`);
  console.log(await chunks.json());
}
NODE
```

Success returns HTTP `201` with normalized `text` and `source.format`. PDF documents also have `source.pages`, which lists the physical page numbers and their start and exclusive end offsets in the stored text. The example PDF fits into one chunk with `pageNumbers: [1, 2]`.

Missing or malformed fields return `400`, unsupported formats return `415`, and unreadable, password-protected, or textless PDFs return `422`. Markdown or HTML that yields no text also returns `422`. The 16 KB JSON limit applies to the complete request, including base64 and JSON overhead. Larger requests return `413`.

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

Expected: HTTP `200` with `{"documentId":"...","chunks":[...]}`. Each chunk contains its text, ID, document ID, index, and exclusive-end source offsets. PDF chunks also carry the `pageNumbers` whose text ranges overlap the chunk. An empty PDF page contributes no page number to a chunk. Unknown document IDs return HTTP `404` with `{"error":"Document not found"}`. The route reads existing chunks rather than splitting again.

Creating a record does not embed or index it. The question route still acknowledges questions only.

## Fixed-size chunking demo

Run `npm run demo:chunks` from this project folder. It compares fixed-size splitting, overlap, and structure-aware splitting. HTTP creation uses `src/structure-aware-chunker.ts`; the fixed-size variant remains available for comparison. See the [Day 3 lesson](../../03-chunking-strategies/README.md) for offset semantics and limitations.

Run `npm run demo:policy` for a checked comparison on `fixtures/returns-policy.txt`, a fictional store policy. It shows a return-window phrase recovered by overlap and a single order-number instruction duplicated across chunks. The 90/25 settings deliberately expose boundaries and do not change the HTTP ingestion default of 500. Reported code-unit totals are not token counts or measured API costs.

## Day 5 retrieval comparison

Run the original offline keyword baseline with `npm run eval:retrieval`. For a real local embeddings comparison, copy `.env.example` to `.env` and run:

```sh
npm ci
npm run eval:retrieval:compare
npm run test:retrieval
npm run typecheck
npm run build
```

The example explicitly selects `EMBEDDING_PROVIDER=local`, `EMBEDDING_MODEL=Xenova/all-MiniLM-L6-v2`, and a pinned `EMBEDDING_REVISION`. First use downloads model artifacts to ignored `.cache/models`; subsequent inference runs on CPU with q8 weights, mean pooling, normalization, and 384 dimensions. After the first download, set `EMBEDDING_LOCAL_FILES_ONLY=true` to run entirely from the cache. In offline mode, the adapter loads the revision-specific cached directory directly to avoid metadata requests from the library. This uses a pretrained neural embedding model through Transformers.js, not keyword-derived or synthetic vectors. See the [model card](https://huggingface.co/Xenova/all-MiniLM-L6-v2) for the pooling setup.

Alternatively set `EMBEDDING_PROVIDER=openai`, `EMBEDDING_MODEL=text-embedding-3-small`, and `OPENAI_API_KEY` in `.env` or the shell. This sends the synthetic chunk/question text to the [OpenAI embeddings API](https://developers.openai.com/api/reference/resources/embeddings/methods/create) and incurs provider usage. No key is bundled or searched for; no provider or model is implicitly selected. Do not set a real key in `.env.example`. OpenAI adapter behavior is tested with mocked HTTP responses; the recorded comparison below uses the local model only.

`src/keyword-retriever.ts` ranks supplied chunks by distinct shared lowercase English words and digits, keeps positive scores, and preserves source order on ties. It does not stem words, remove stop words, or understand synonyms. `src/embedding-retriever.ts` ranks by cosine similarity (normalized dot product), preserving source order on ties. It returns the top k without an abstention threshold, including negative scores if needed. Neither score is a confidence probability or authorization decision; callers supply the intended scope.

`fixtures/retrieval-evaluation.json` is unchanged: a synthetic policy and four manually labeled questions cover direct wording, a paraphrase, two relevant chunks, and unsupported shipping. Both retrievers receive the same three chunks from one structure-aware split at 90 code units, the same question text, labels, and k=3. This does not change HTTP ingestion's 500 default. Labels resolve to complete evidence-bearing chunks and fail if chunk changes invalidate them. The embedding model sees exact texts, without label-derived prompts.

The shared evaluator reports relevant/returned/hit counts, recall@3, precision, mean answerable recall, and unanswerable questions returning evidence. Precision divides by the number actually returned, at most three, and is undefined (`null`) for no results. Unanswerable recall is undefined and excluded from mean recall. Embeddings may return more results than keyword because the latter filters zero-overlap chunks; the unchanged metric denominators make that difference visible.

Recorded local run on 2026-12-09:

| Question | Keyword recall@3 | Embedding recall@3 | Keyword returned | Embedding returned | Keyword precision | Embedding precision |
| --- | --- | --- | --- | --- | --- | --- |
| direct-refund | 1 | 1 | 1 | 3 | 1 | 1/3 |
| paraphrase-refund | 0 | 1 | 0 | 3 | undefined | 1/3 |
| damaged-custom | 1 | 1 | 2 | 3 | 1 | 2/3 |
| unsupported-shipping | undefined | undefined | 1 | 3 | 0 | 0 |

Mean answerable recall@3: **2/3 keyword, 1 embeddings**. Unanswerable questions returning evidence: **1 of 1 for each**. The refund paraphrase's relevant chunk ranks first with embeddings; keyword returns nothing. However, k equals the entire three-chunk corpus, so embedding recall is guaranteed by returning everything and cannot establish better ranking quality. Embeddings add irrelevant results, lowering precision, and do not solve unsupported questions. The observed paraphrase ranking is useful evidence for this one example, not general retrieval or answer quality. A larger held-out corpus, k smaller than corpus size, and independently evaluated abstention are needed before stronger claims. No threshold was tuned on these labels.

[Recorded JSON evidence](fixtures/retrieval-comparison.local.json) includes the fixture SHA-256, exact chunks and labels, model revision/configuration, runtime versions, per-question ranks/scores, and metrics. To write a fresh report, set `RETRIEVAL_REPORT_PATH=path/to/report.json` before running the comparison (overwrites that file only after a successful evaluation). Provider failures exit nonzero without a partial report or fabricated results. Local downloads require network access; the keyword baseline and unit tests do not.

Validation passed on 2026-12-12: `npm run typecheck`, `npm run build`, `npm run test:retrieval` (6 tests), the original keyword CLI, and the real local comparison from the cached model. Tests cover cosine direction/scaling, ties, invalid vectors/dimensions, metric edge cases, explicit configuration, OpenAI response indexing/failures, and recorded report consistency with current fixture/chunks/labels. `skipLibCheck` skips incompatible third-party Transformers.js/tokenizers declaration internals under NodeNext; strict checking remains enabled for project source.

Status: standalone keyword and real embeddings evaluation implemented. HTTP questions still only acknowledge receipt. Persistent databases, HTTP retrieval, and answer generation remain future work. Day 5 learner review remains pending.

## Day 6 Qdrant demo

Start the pinned local service, bound to loopback only:

```sh
docker run -d --rm --name knowledge-ai-day6-qdrant -p 127.0.0.1:6333:6333 qdrant/qdrant:v1.20.3
```

Set the same local embedding variables as Day 5 in `.env` (or the shell), then run `npm run demo:qdrant`. The demo uses the cached MiniLM model, or downloads its artifacts on first use. Stop the container with `docker stop knowledge-ai-day6-qdrant` when finished; `--rm` makes its Qdrant data temporary. For a rerun after stopping, start a fresh container with the command above.

The script creates `knowledge_ai_day6` with 384-dimensional Cosine vectors and a keyword index on `documentId`, then upserts the three unchanged Day 5 policy chunks and one shipping chunk from a separate document. Each point carries document ID, chunk ID, exact text, and source offsets. Both queries use the same shipping question vector and a Qdrant `must` filter for the requested document. On 2026-12-12, Qdrant v1.20.3 returned three unrelated policy chunks for `retrieval-policy:v1` and the single shipping chunk for `shipping-policy:v1`; the script asserted every returned document ID and point count. The shipping chunk scored about 0.72 in its own scope. Scores are similarity, not answer confidence.

This four-point exercise verifies collection setup, indexing, payloads, and filtering. It cannot benchmark HNSW or approximate-search recall. Document filtering enforces the caller's selected scope inside Qdrant; the current local app has no user authorization, so a caller-chosen document ID alone is not an access control boundary. This remains a standalone demo and does not change the HTTP question route. See the [Day 6 lesson](../../06-qdrant/README.md) for the interview concepts and [Qdrant's API documentation](https://api.qdrant.tech/api-reference/search/query-points) for the query endpoint.

## Day 7 queued ingestion

Start isolated, temporary local services (if the Day 6 Qdrant container is already running, omit its line):

```sh
docker run -d --rm --name knowledge-ai-day6-qdrant -p 127.0.0.1:6333:6333 qdrant/qdrant:v1.20.3
docker run -d --rm --name knowledge-ai-day7-postgres -e POSTGRES_USER=knowledge -e POSTGRES_PASSWORD=knowledge_local -e POSTGRES_DB=knowledge_ai -p 127.0.0.1:5434:5432 postgres:17-alpine
docker run -d --rm --name knowledge-ai-day7-redis -p 127.0.0.1:6380:6379 redis:7.2-alpine
```

Copy `.env.example` to `.env`. For a cached local embedding model, set `EMBEDDING_LOCAL_FILES_ONLY=true`. From this project directory run `npm ci`, `npm run db:migrate`, then `npm run demo:ingestion`. The demo starts an HTTP server and worker on an ephemeral port, uploads the same synthetic text twice before completion and once after, injects one transient failure, polls status, and searches the indexed chunk. Its first run can download the configured model; the recorded check used cached model artifacts. Prisma client generation runs on `npm ci`; schema and migration are in `prisma/`.

Recorded on 2026-12-12: the demo observed `retrying` after attempt 1, then `processing`, then `searchable` after attempt 2. Uploads before and after completion returned the same PostgreSQL document ID. Qdrant returned one chunk for the refund question after indexing, with no duplicate point from the retry or duplicate uploads. The HTTP path, `npm run typecheck`, and `npm run build` passed.

To try the API yourself, run `npm run worker:ingestion` in one terminal and `npm run dev` in another. Then:

```sh
curl -sS -X POST http://127.0.0.1:3000/ingestions -H 'Content-Type: application/json' -d '{"title":"Refund policy","text":"Refunds take five business days after inspection."}'
curl -sS http://127.0.0.1:3000/ingestions/YOUR_INGESTION_ID
curl -sS -X POST http://127.0.0.1:3000/ingestions/YOUR_INGESTION_ID/search -H 'Content-Type: application/json' -d '{"question":"How many business days do refunds take?"}'
```

Upload returns `202` with ID, status, and content fingerprint. Polling returns PostgreSQL status plus BullMQ job state/progress. Search returns `409` until status is `searchable`; then it embeds the question and queries Qdrant with a mandatory `documentId` filter. It does not generate an answer. This local path accepts text only and has no user authentication. The content fingerprint is based on trimmed text, so duplicate text under a different title resolves to the first upload. BullMQ jobs remain stored to preserve the duplicate job ID; no retention policy is configured.

The upload row and queue job are not created atomically. If Redis fails after PostgreSQL accepts the row, the row can remain `queued` without a job. While Redis is unavailable the status endpoint may return `503`; after recovery it can report `jobState: "missing"`. Submitting the same text again re-enqueues the existing row. A transactional outbox or reconciliation loop is needed before calling this reliable in production. The Docker commands use `--rm` without volumes, so data is temporary. Stop them with `docker stop knowledge-ai-day7-redis knowledge-ai-day7-postgres knowledge-ai-day6-qdrant` when finished. See [Day 7 notes](../../07-production-ingestion/README.md) for the review questions and [BullMQ's retry guide](https://docs.bullmq.io/guide/retrying-failing-jobs) for attempt/backoff semantics.
