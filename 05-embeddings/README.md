# Day 05 — Embeddings and retrieval evaluation baseline

## Learning target

Embedding meaning, dimensions, cosine similarity, keyword baseline, known-answer questions, recall at k.

## Deliverable

Build a small labeled question set and compare keyword retrieval with real embeddings on identical chunks.

## Review checkpoint

Distinguish retrieval quality from answer quality and explain a missed relevant chunk.

Use the [learning workflow](../docs/LEARNING_WORKFLOW.md) for theory, architecture, implementation, failure analysis, interview practice, and notes. This is a lesson outline; implementation is completed during the session.

## Current comparison

From `projects/knowledge-ai`, run `npm run eval:retrieval` for the offline keyword baseline. Copy `.env.example` to `.env`, then run `npm run eval:retrieval:compare` for explicitly configured real local embeddings. See the [project instructions](../projects/knowledge-ai/README.md#day-5-retrieval-comparison) and [recorded comparison](../projects/knowledge-ai/fixtures/retrieval-comparison.local.json).

On the unchanged three chunks and four labeled questions, mean answerable recall@3 is 2/3 for keyword and 1 for pinned MiniLM embeddings. Embeddings rank the refund evidence first for the paraphrase, which keyword misses. Both return irrelevant evidence for unsupported shipping. Embedding precision is 1/3, 1/3, 2/3, and 0 across the four questions, versus keyword's 1, undefined, 1, and 0.

Because k=3 covers the full corpus, embedding recall is guaranteed by returning all chunks. This comparison demonstrates the paraphrase ranking and the cost in irrelevant results, not general superiority or answer quality. No abstention threshold is calibrated. Provider/model/revision, dimensions, ranks, scores, fixture hash, and metrics are captured in the JSON evidence.

An embedding maps text to a learned vector; dimensions are coordinates, not named policy concepts. Cosine similarity compares vector direction using the dot product divided by both vector lengths. Corpus and query vectors must use the same model/configuration. Similarity does not prove that evidence answers a question: the shipping case remains unsupported.

The implementation and comparison are available for review. Next: learner explanation of cosine, the missed keyword paraphrase, why recall@3 is weak here, and the unsupported-question tradeoff. Do not mark reviewed without learner feedback or infer production readiness from four questions.
