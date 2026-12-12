# Day 06 — Vector search with Qdrant

## Learning target

Exact versus approximate nearest neighbors, HNSW intuition, collections, payloads, distance functions, filters.

## Deliverable

Run Qdrant locally with Docker; index and query chunks with document filters.

## Review checkpoint

Explain approximate-search tradeoffs and how filtering protects document scope.

Use the [learning workflow](../docs/LEARNING_WORKFLOW.md) for theory, architecture, implementation, failure analysis, interview practice, and notes. This is a lesson outline; implementation is completed during the session.

## Current exercise

The [Qdrant demo](../projects/knowledge-ai/src/qdrant-demo.ts) uses the real 384-dimensional MiniLM embeddings from Day 5. It indexes the same three policy chunks plus one shipping chunk from another document in a Cosine collection, creates a keyword payload index on `documentId`, and queries with a mandatory document filter. See [run instructions and observed output](../projects/knowledge-ai/README.md#day-6-qdrant-demo).

The shipping question returns only unrelated policy chunks in the policy scope, and the shipping answer in the shipping scope. The script asserts that every returned payload has the requested document ID. This demonstrates filtering; it does not make the document ID an authorization mechanism. The application must establish the user's allowed document IDs before querying.

## Interview essentials

- **Exact versus approximate search:** Exact search scores every candidate vector. Approximate nearest neighbor search uses an index to examine fewer candidates, trading some recall for latency and scale. With four points, this exercise is too small to measure that tradeoff.
- **HNSW intuition:** It builds a navigable graph of vector neighbors. A query walks the graph toward closer points instead of comparing every vector. Build time, memory, and search effort affect latency and recall.
- **Collection:** A set of points with a vector configuration. The configured dimension must match the embedding model; Cosine ranks by vector direction. Mixing vectors from different models is invalid even if dimensions match.
- **Payload and filter:** Payload stores metadata such as document ID, chunk ID, text, and source offsets. A `must` match on `documentId` limits which points can be returned. A payload index makes that filter efficient as data grows.
- **Failure mode:** A vector match can still be irrelevant. In this exercise, the policy scope has no shipping answer, yet its top three results contain unrelated policy text. Retrieval scores do not prove answerability.

Review remains pending: explain how the graph trades recall for speed, why a document filter matters, and why the server must check authorization separately.
