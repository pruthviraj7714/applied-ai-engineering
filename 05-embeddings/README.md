# Day 05 — Embeddings and retrieval evaluation baseline

## Learning target

Embedding meaning, dimensions, cosine similarity, keyword baseline, known-answer questions, recall at k.

## Deliverable

Build a small labeled question set and compare keyword retrieval with real embeddings on identical chunks.

## Review checkpoint

Distinguish retrieval quality from answer quality and explain a missed relevant chunk.

Use the [learning workflow](../docs/LEARNING_WORKFLOW.md) for theory, architecture, implementation, failure analysis, interview practice, and notes. This is a lesson outline; implementation is completed during the session.

## Current baseline

From `projects/knowledge-ai`, run `npm run eval:retrieval`. See the [project instructions](../projects/knowledge-ai/README.md#day-5-keyword-retrieval-baseline) for labels, metric definitions, and limitations.

The keyword baseline recovers direct refund evidence and both damaged-custom-item chunks, misses the refund paraphrase, and returns irrelevant refund evidence for an unsupported shipping question. Mean recall@3 across answerable questions is 2/3; unanswerable questions are evaluated separately.

Next: explain embeddings and cosine similarity, then compare real embeddings against this baseline on identical chunks and labels. Do not treat this small evaluation as evidence of production quality or mark the session reviewed before that comparison.
