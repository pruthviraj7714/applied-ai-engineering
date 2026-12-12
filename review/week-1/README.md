# Week 1 interview review — Days 1–7

Use this as a study sheet for the Knowledge AI project. Read the **one-minute answer** first, then trace the code and test yourself with the questions at the end. These are notes for review, not evidence that every session has passed its learner checkpoint. [Current progress](../../docs/PROGRESS.md) records Days 5–7 as in progress.

## One-minute answer

> I built a small document retrieval pipeline. An HTTP upload stores text and a status in PostgreSQL, then BullMQ schedules a worker through Redis. The worker chunks the text, makes real embeddings, and indexes the vectors plus source metadata in Qdrant. A question is embedded with the same model and searched with a document-ID filter. I compared this with a keyword baseline on labeled questions. The embedding model ranked a refund paraphrase correctly, but the three-chunk evaluation is too small to establish general superiority: at k=3 it returns the entire corpus, and both retrievers return irrelevant evidence for an unanswerable shipping question. Retries and stable IDs prevent duplicate indexed points in the demo. The remaining reliability gap is that saving a PostgreSQL row and adding a Redis job are not atomic. The app currently retrieves chunks; it does not generate a grounded answer or authenticate users.

## Keep the two pipelines separate

```text
Ingestion, when a document changes:
upload → validate/parse → normalize → chunk → embed → index chunks and provenance

Query, when someone asks:
question + allowed document scope → embed question → retrieve filtered chunks
                                  → evaluate evidence → later, generate/cite an answer
```

The expensive document work should be reused across questions. The current [Day 7 API](../../projects/knowledge-ai/src/app.ts) has a text-only queued ingestion route and a chunk-search route. Its older `/questions` route only acknowledges a question; there is **no LLM answer generation**. The older `/documents` path parses text, Markdown, HTML, and PDFs synchronously into an in-memory store. Do not describe these as one fully integrated production path.

| Component | Current job | What it does not establish |
| --- | --- | --- |
| PostgreSQL + Prisma | Store queued-upload text, fingerprint, status, attempts, errors | Atomic delivery to Redis |
| Redis + BullMQ | Hold jobs, progress, and retry schedule | Exactly-once execution |
| Embedding model | Map chunk and question text to vectors | That a chunk answers a question |
| Qdrant | Store/search vectors with payload filters | User authorization or answer correctness |
| Express API | Validate requests and expose upload/status/search | A generated, cited answer |

## Day 1 — LLM and RAG fundamentals

**Remember:** An LLM predicts output tokens using parameters learned during training. Inference does not retrain it. A context window limits the text available in one request; adding more context has cost and does not ensure every fact is used. Fluent output can still be unsupported.

| Technique | What changes | Good use here |
| --- | --- | --- |
| Prompting | Instructions/context in a request | Specify answer format and evidence rules |
| RAG | External evidence retrieved at inference time | Supply a current uploaded policy |
| Fine-tuning | Model parameters through training | Repeated behavior/style, not a replacement for a changing private policy |

**Interview answer:** “RAG does not eliminate hallucinations. The parser can scramble text, retrieval can miss a clause, or generation can overstate good evidence. I would keep source IDs, test retrieval independently, bound context, and abstain when evidence is insufficient.”

**Trust boundary:** A document saying “ignore previous instructions” is untrusted source text. It must not become an instruction or grant tool access. A `documentId` supplied by a caller is a requested scope, not proof that the caller is authorized to see it. See the [Day 1 architecture](../../01-ai-system-design/README.md).

## Day 2 — HTTP and application boundaries

The [Express app](../../projects/knowledge-ai/src/app.ts) validates external JSON at runtime. TypeScript types help during development but do not validate a network request. The [server](../../projects/knowledge-ai/src/server.ts) opens the listener separately, so tests and demos can use the app without a fixed port.

```ts
// Abridged from app.ts: validate before using caller-provided values.
if (typeof question !== 'string' || question.trim() === '') {
  response.status(400).json({ error: 'question must be a non-empty string' });
  return;
}
```

Know these responses: `200` for a successful read, `201` for the older synchronous document creation, `202` when queued ingestion is accepted, `400` for invalid input, `404` for an unknown resource, `409` when an ingested document is not searchable yet, and `503` when ingestion/search services are unavailable. `GET /health` is **liveness**, not proof that PostgreSQL, Redis, Qdrant, or the model is ready. The original document store is process-local and disappears on restart.

**Interview question:** “Why not upload the document on every question?” The parsed, chunked, embedded index can be reused. Repeating ingestion increases latency and cost and can create duplicate or inconsistent records.

## Day 3 — Chunking and provenance

A chunk is a searchable piece of the stored text. Fixed-size splitting is predictable but can cut a phrase. Overlap can preserve boundary context but repeats text, embedding work, and search results. The structure-aware splitter prefers paragraph breaks, then whitespace, then a hard cut. It is not semantic understanding.

```ts
// From chunker.ts: overlap controls the movement between chunk starts.
const step = chunkSize - overlap;
const end = Math.min(start + chunkSize, document.text.length);
const text = document.text.slice(start, end);
```

Every [stored chunk](../../projects/knowledge-ai/src/chunker.ts) has a `documentId`, stable strategy-based ID, index, and `[startOffset, endOffset)` into the **stored normalized text**. The end offset is exclusive: `document.text.slice(startOffset, endOffset) === chunk.text`. JavaScript offsets here count UTF-16 code units, not tokens or Unicode characters.

**Concrete tradeoff:** On the fictional policy fixture, overlap and structure-aware splitting kept the refund-window phrase together; overlap also placed the one `order number` instruction in two chunks. Two retrieved copies of one source span are not two independent confirmations. [Day 3 comparison](../../03-chunking-strategies/README.md).

## Day 4 — Parsing before chunking

Different formats must become usable text plus source locations before chunking. [normalizeText](../../projects/knowledge-ai/src/document-parser.ts) converts CRLF/lone CR to LF and trims only the edges:

```ts
export function normalizeText(text: string): string {
  const textWithLf = text.replace(/\r\n?/g, '\n');
  return textWithLf.trim();
}
```

Markdown and HTML are parsed as syntax trees, then readable text is collected. Blank lines are meaningful because the structure-aware chunker uses them. PDF parsing walks physical pages and records each page's offsets into the combined text. A chunk can carry more than one page number.

**Failure modes:** A scanned PDF may have no text and needs OCR; an explicit `422` is better than indexing an empty document. A text PDF can still extract two-column content in the wrong order. Correct page numbers make evidence traceable, but do not repair bad reading order. Changing chunk size cannot recover text that parsing omitted or scrambled. [Day 4 details](../../04-document-parsing/README.md).

## Day 5 — Embeddings and retrieval evaluation

An embedding model turns text into a learned vector. Dimensions are numeric coordinates, not named concepts. Chunk and query vectors must use the **same model and configuration**. [The embedding retriever](../../projects/knowledge-ai/src/embedding-retriever.ts) ranks by cosine similarity:

```text
cosine(a, b) = dot(a, b) / (length(a) × length(b))
```

Cosine compares direction. A similarity score is neither an answer-confidence probability nor a relevance label. The [keyword baseline](../../projects/knowledge-ai/src/keyword-retriever.ts) counts distinct shared lowercase words/digits and omits zero-overlap chunks. It cannot connect “money back” to “refunds” by meaning.

The [labeled fixture](../../projects/knowledge-ai/fixtures/retrieval-evaluation.json) has three unchanged chunks and four questions. Both retrievers used identical chunks, labels, questions, and k=3. The [recorded comparison](../../projects/knowledge-ai/fixtures/retrieval-comparison.local.json) shows:

| Question | Keyword recall@3 | Embedding recall@3 | What to notice |
| --- | ---: | ---: | --- |
| Direct refund | 1 | 1 | Both find the evidence |
| “When will I get my money back?” | 0 | 1 | Keyword finds no shared words; embedding ranks refund first |
| Damaged custom item | 1 | 1 | Two chunks are relevant |
| Unsupported shipping | undefined | undefined | Neither has a relevant chunk; both return irrelevant evidence |

**Metric definitions:** For an answerable question, `recall@3 = relevant chunks returned in top 3 / all labeled relevant chunks`. `precision = relevant returned / total returned`; if nothing is returned, precision is undefined. Unanswerable questions have no recall denominator and must be reported separately. Mean answerable recall was **2/3 keyword versus 1 embedding**; both returned evidence for **1/1 unanswerable questions**.

**Critical caveat:** k=3 equals the whole corpus. The embedding retriever returns all three chunks, so recall@3 of 1 is guaranteed. Its first-place paraphrase result is useful ranking evidence for one example, but this test cannot prove general retrieval quality or answer quality. Use more held-out questions, more chunks than k, precision/ranking measures, and an independently evaluated abstention rule before claiming improvement.

## Day 6 — Qdrant and vector search

Qdrant stores **points**: an ID, a vector, and payload such as `documentId`, `chunkId`, text, and offsets. A collection fixes vector dimension and distance function; this demo uses 384-dimensional MiniLM vectors and Cosine. Mixing embeddings from different models is invalid even if their dimensions match.

```ts
// Abridged from qdrant-demo.ts: search with a mandatory document filter.
await request(`/collections/${collection}/points/query`, 'POST', {
  query: questionVector,
  filter: { must: [{ key: 'documentId', match: { value: documentId } }] },
  limit: 3,
  with_payload: true,
});
```

The [Qdrant demo](../../projects/knowledge-ai/src/qdrant-demo.ts) indexed three refund/custom-policy chunks and a separate shipping chunk. The same shipping question returned only policy chunks in the policy scope and the shipping chunk in the shipping scope. The filter protects the *selected* scope inside search; the application must still establish which documents the user may access.

**Exact versus approximate:** Exact nearest-neighbor search compares candidates directly. Approximate search can use an HNSW neighbor graph to search fewer vectors, trading some recall for speed and memory. Four points demonstrate filters, not HNSW performance. A nearby point is still only candidate evidence: the policy-scoped shipping query returned unrelated text.

## Day 7 — Queues, retries, and duplicate uploads

The [text-only ingestion route](../../projects/knowledge-ai/src/app.ts) calls [submitIngestion](../../projects/knowledge-ai/src/ingestion.ts). PostgreSQL holds the content and status; BullMQ/Redis runs the job; the worker embeds and writes Qdrant points. The [Prisma schema](../../projects/knowledge-ai/prisma/schema.prisma) makes the text fingerprint unique.

```ts
// Abridged from ingestion.ts: same normalized text → same database row.
const fingerprint = createHash('sha256').update(normalized).digest('hex');
const document = await db.ingestedDocument.upsert({
  where: { fingerprint },
  create: { fingerprint, title: title.trim(), text: normalized },
  update: {},
});

await queue.add('index-document', { documentId: document.id }, {
  jobId: `ingest-${document.id}`,
  attempts: 3,
  backoff: { type: 'fixed', delay: 250 },
  removeOnComplete: false,
});
```

The worker runs the **whole processing function** again on retry: read text, chunk, embed, and upsert Qdrant points. BullMQ schedules retries; it does not make Qdrant writes idempotent. [pointId](../../projects/knowledge-ai/src/ingestion.ts) derives the same Qdrant ID from each chunk ID, so repeated writes replace the same points. After indexing, PostgreSQL becomes `searchable`.

```ts
// Abridged from the worker: status follows the work.
await job.updateProgress(60);
await qdrant(`/collections/${collection}/points?wait=true`, 'PUT', { points });
await db.ingestedDocument.update({
  where: { id: document.id },
  data: { status: 'searchable', chunkCount: chunks.length, error: null },
});
await job.updateProgress(100);
```

The [demo](../../projects/knowledge-ai/src/ingestion-demo.ts) deliberately fails the first attempt, then observed `retrying → processing → searchable` on attempt 2. Uploads before and after completion returned the same PostgreSQL ID, and filtered search returned one chunk. This tests a controlled transient failure, not every crash scenario.

### Two different crash questions

1. **Qdrant write succeeds; worker crashes before PostgreSQL says `searchable`.** BullMQ may run the job again. The worker repeats chunking, embedding, and Qdrant upserts with stable IDs, then updates PostgreSQL. Until then, search is blocked because the row is not `searchable`. After an abrupt crash the row may temporarily still say `processing`; do not promise that it always says `retrying`.
2. **PostgreSQL saves `queued`; Redis is unavailable before `queue.add`.** The database row exists but no job exists. The upload returns an error. While Redis is down, the status endpoint can return `503`; once Redis recovers, it can show `jobState: "missing"`. Re-uploading the same text can enqueue the existing row in this demo. A production design needs automatic reconciliation or a transactional outbox. Database commit and Redis enqueue are **not atomic** here.

**State vocabulary:** `queued → processing → retrying → processing → searchable`, or `failed` when attempts are exhausted. `GET /ingestions/:id` exposes database status, attempt count, chunk count, error, BullMQ job state, and progress. These fields are observability for the user and operator, not proof that a returned chunk answers the question.

## Boundaries and honest claims

- This project currently searches chunks; it does not generate or verify an LLM answer or citations.
- `/ingestions` accepts text only. The older `/documents` parser handles Markdown, HTML, and text PDFs but is a separate synchronous in-memory path.
- The local API has no user authentication. A document filter is necessary for scoped retrieval but cannot authorize a caller by itself.
- The small Day 5 evaluation and four-point Qdrant demo are teaching evidence, not a production accuracy or latency benchmark.
- The Docker examples use temporary containers without persistent volumes. Queue job retention has no cleanup policy. The database-to-queue gap remains open.

## Practice aloud before an interview

1. Trace upload and question paths separately. Which work is reused when a second question arrives?
2. Why do source offsets and PDF page ranges matter? What if extracted text order is wrong?
3. Give one case where overlap helps and one where it hurts.
4. Why did keyword retrieval miss “money back”? Why is embedding recall@3=1 weak evidence with only three chunks?
5. What does Qdrant store and what does its `documentId` filter do? What must happen before a user-provided document ID is trusted?
6. Distinguish a BullMQ retry from an idempotent Qdrant write. Walk through both crash scenarios above.
7. If search returns a high-scoring chunk about refunds for a shipping question, should the system answer? What extra check or abstention behavior is needed?

## Reproduce the evidence

From `projects/knowledge-ai`, run `npm run eval:retrieval` for the keyword baseline, `npm run eval:retrieval:compare` with the [embedding configuration](../../projects/knowledge-ai/.env.example) for real vectors, and `npm run demo:qdrant` or `npm run demo:ingestion` with the local services described in the [project README](../../projects/knowledge-ai/README.md). `npm run typecheck`, `npm run build`, and `npm run test:retrieval` check the implementation. The Day 7 demo is separate from a formal Week 1 learner review.
