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

## Day 5 keyword retrieval baseline

Run `npm run eval:retrieval` from this project directory. No API key or server is needed.

`src/keyword-retriever.ts` ranks supplied chunks by distinct shared lowercase English words and digits, keeps positive scores, and preserves source order on ties. It does not stem words, remove stop words, or understand synonyms. Callers must supply the intended document scope.

`fixtures/retrieval-evaluation.json` contains a synthetic policy and four manually labeled questions: direct wording, a paraphrase, two relevant chunks, and unsupported shipping. The evaluation chunks the same source once at a deliberately small size of 90 code units; this does not change HTTP ingestion's 500 default. Labels resolve to complete evidence-bearing chunks and fail explicitly if chunk changes invalidate them.

Observed keyword results: mean recall@3 on the three answerable questions is 2/3. The refund paraphrase retrieves nothing; the shipping question incorrectly retrieves refund evidence. Unanswerable cases have undefined recall and are reported separately. Precision uses the number actually returned, at most three; with no results it is undefined. This tiny teaching fixture demonstrates failure modes, not general retrieval quality. Similarity scores are not confidence probabilities.

The CLI includes assertions for provenance, valid labels, and these expected behaviors. Real embeddings and a comparison on identical chunks remain unfinished. The HTTP question route still only acknowledges receipt.

Status: local backend with parsing and chunking, plus a standalone keyword retrieval evaluation. Persistent databases, HTTP retrieval, and model calls are future work.
