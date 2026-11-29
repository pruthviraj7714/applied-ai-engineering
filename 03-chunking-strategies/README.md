# Day 03 — Chunking and source provenance

## Learning target

Fixed-size and recursive splitting, overlap, stable source IDs, offsets; semantic chunking as an experiment.

## Deliverable

Implement two splitters and preserve source metadata; compare boundary behavior on a small fixture.

## Review checkpoint

Show a case where overlap helps and a case where it creates duplicate results.

Use the [learning workflow](../docs/LEARNING_WORKFLOW.md) for theory, architecture, implementation, failure analysis, interview practice, and notes. This is a lesson outline; implementation is completed during the session.

## Step 1 — Fixed-size chunking

Implementation: [chunker.ts](../projects/knowledge-ai/src/chunker.ts).

```sh
cd projects/knowledge-ai
npm run demo:chunks
npm run typecheck
```

The demo creates an in-memory document with text `ABCDEFGHIJKL` and calls `chunkDocument(document, 5)`:

| Index | Text | Start offset | End offset (exclusive) |
| --- | --- | --- | --- |
| 0 | ABCDE | 0 | 5 |
| 1 | FGHIJ | 5 | 10 |
| 2 | KL | 10 | 12 |

Each chunk carries its document ID and a deterministic ID containing the document ID, splitting strategy, chunk size, overlap, and index. Repeated splitting of the same unchanged document with the same settings produces the same IDs. A future document update/versioning scheme must distinguish changed source text.

Offsets refer to the stored text, after the document endpoint's trimming, not the original uploaded payload. `document.text.slice(startOffset, endOffset)` must exactly reproduce a chunk. The chunker itself does not trim or normalize text.

Sizes and offsets use JavaScript UTF-16 code units, not model tokens or Unicode code points. This simple splitter can cut words, sentences, and emoji surrogate pairs. Structure-aware boundaries and overlap follow later in Day 3.

Empty text produces no chunks; non-positive, fractional, or unsafe sizes are rejected. This function is not wired into the HTTP endpoints yet, and chunks are not persisted.

## Step 2 — Overlap

Call `chunkDocument(document, 5, 2)` for a maximum size of 5 and overlap of 2. The default overlap is 0, preserving the previous call's text boundaries. The demo now prints both variants.

The step between starts is `chunkSize - overlap`: here, `5 - 2 = 3`.

| Text | Start | End (exclusive) |
| --- | --- | --- |
| ABCDE | 0 | 5 |
| DEFGH | 3 | 8 |
| GHIJK | 6 | 11 |
| JKL | 9 | 12 |

The splitter stops once a chunk reaches the source end, avoiding extra chunks made entirely from already covered trailing text. Overlap must be a safe integer from 0 through `chunkSize - 1`; otherwise the step could be zero or negative.

Overlap can keep a short phrase near a boundary together in at least one chunk. It cannot guarantee that arbitrarily long sentences or a distant exception stay together. It also duplicates content, increasing embedding/storage volume and potentially returning redundant retrieval results. Joining chunk texts now repeats the overlapping portions; reconstruct using source offsets instead.

## Step 3 — Structure-aware boundaries

Implementation: [structure-aware-chunker.ts](../projects/knowledge-ai/src/structure-aware-chunker.ts). Call `chunkDocumentByStructure(document, 45)`; `npm run demo:chunks` now compares it with fixed splitting on a policy fixture.

For each maximum-size window, select the last paragraph break (a blank line, including CRLF/blank lines containing spaces). If none is usable, select the last whitespace boundary. If none exists, use a hard cut. If all remaining text fits, keep it together.

This is a hierarchical boundary fallback, not semantic or sentence-aware splitting. Paragraph boundaries take priority even if a chunk becomes shorter. A paragraph longer than the limit falls back to word boundaries; an oversized word is cut. The new splitter does not apply overlap.

Whitespace is retained, so concatenating chunks exactly restores stored text. Each chunk uses the same document ID/start/end metadata contract as the fixed splitter, with distinct strategy IDs. Offsets remain UTF-16 indices and hard cuts can split surrogate pairs. Neither splitter guarantees that distant exceptions remain beside a general rule.

## Step 4 — Generate once, read many times

`createDocument` now runs the structure-aware splitter with a maximum size of 500 and stores the document/chunks together. `GET /documents/:id/chunks` reads those stored chunks; questions and reads do not rerun chunking. The fixed-size splitter remains a comparison implementation.

Restart the server, create a document using the [project examples](../projects/knowledge-ai/README.md), and call its chunks endpoint. Verify each chunk against the stored text using `text.slice(startOffset, endOffset)`. This is still synchronous, in-memory ingestion without embeddings or vector indexing.

## Step 5 — Compare on a policy

Run `npm run demo:policy` in `projects/knowledge-ai`. The [fictional fixture](../projects/knowledge-ai/fixtures/returns-policy.txt) includes a standard refund window, return requirements, a custom-product exception, and shipping-fee terms.

All strategies use a maximum size of 90; the overlap variant repeats 25 positions. These settings intentionally expose the fixture's boundaries, not a recommended configuration. The example asserts that fixed cuts split `within 30 days of delivery`, while overlap and structure-aware splitting each preserve it in a chunk.

The single `order number` occurrence also appears fully in two overlapping chunks. Source offsets establish that this is the same original evidence, not two independent confirmations. Retrieving both could waste context or displace a different passage; future retrieval can merge overlapping source ranges or diversify results.

The summary reports chunk count, total/repeated code units, and evidence-span coverage. Coverage and offsets are asserted for every strategy. This is a boundary experiment, not a search-quality benchmark: preserving a phrase does not prove it will be retrieved, and no strategy is universally best.

## Day 3 review

- Fixed-size splitting is predictable but can cut words and separate required context.
- Overlap repeats source ranges and can preserve boundary context, while increasing volume and redundant evidence.
- Structure-aware splitting prefers paragraphs and whitespace but is not semantic or sentence-aware.
- Chunk IDs, document IDs, and exclusive-end offsets keep evidence traceable to stored text.
- Creation generates and stores chunks once; reads reuse them. Storage remains process-local.

Type-checking, source-offset/coverage checks, and the policy comparison assertions passed. The comparison preserved the refund-window phrase with overlap and structure-aware splitting; overlap also duplicated the same order-number evidence. Semantic chunking remains an optional later experiment rather than an implemented feature.

Next: parse Markdown, HTML, and text PDFs into usable text before chunking, preserving provenance and reporting unsupported extraction explicitly.
