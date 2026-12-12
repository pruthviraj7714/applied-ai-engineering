# Day 07 — Reliable ingestion and Week 1 review

## Learning target

PostgreSQL/Prisma, Redis/BullMQ, jobs, retries, idempotency, state transitions, observability.

## Deliverable

Wire a minimal queued ingestion slice; show job progress, a retried failure, and duplicate-upload behavior.

## Review checkpoint

Demonstrate upload to searchable chunks and report retrieval results; hardening can continue on Day 11.

Use the [learning workflow](../docs/LEARNING_WORKFLOW.md) for theory, architecture, implementation, failure analysis, interview practice, and notes. This is a lesson outline; implementation is completed during the session.

## Implemented slice

The [Knowledge AI project](../projects/knowledge-ai/README.md#day-7-queued-ingestion) now has a text-only HTTP upload path backed by PostgreSQL/Prisma, a Redis/BullMQ worker, and Qdrant indexing. `POST /ingestions` returns an ID, `GET /ingestions/:id` reports status, attempts, chunk count, job state, and progress, and `POST /ingestions/:id/search` returns document-filtered chunks once searchable. The existing synchronous `/documents` and receipt-only `/questions` routes remain separate.

The content fingerprint is unique in PostgreSQL. Repeating the same normalized text returns the same document ID; the BullMQ job uses a stable ID and is retained after completion. Each chunk has a deterministic Qdrant point ID, so reprocessing overwrites points. A worker can safely retry after indexing succeeds but before PostgreSQL status is updated. The demo deliberately fails its first attempt, then shows one retry, one document, one indexed chunk, and a search result.

## Failure reasoning for interviews

- **Queue versus database:** PostgreSQL is the durable source and status record. Redis/BullMQ schedules work, tracks attempts, and retries transient failures. Qdrant holds searchable vectors and payloads. A queue is not a substitute for a document database.
- **At least once processing:** A job may run again after a crash. Stable IDs and upserts make repeated writes safe. A worker should never assume that execution happens exactly once.
- **State transitions:** `queued → processing → retrying → processing → searchable`, or `failed` after attempts are exhausted. Progress and error fields explain where work stopped.
- **The crash question:** If Qdrant accepts points and the worker crashes before marking the row searchable, BullMQ retries. It overwrites the same point IDs and then marks the row searchable. The document stays unavailable to search while its status is not searchable.
- **Remaining gap:** PostgreSQL creation and BullMQ enqueue are not atomic. If Redis is unavailable after the row is committed, the row stays queued with a missing job. Re-uploading the same content repairs it in this demo; a production system would use an outbox or reconciliation loop. The exercise is text-only and has no authentication or durable Docker volumes.

Week 1 review is pending: demonstrate the upload, status, retry, duplicate, and filtered search flow, then explain the crash case and remaining enqueue gap.
