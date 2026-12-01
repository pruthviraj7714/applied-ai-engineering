# Day 04 — Document parsing and normalization

## Learning target

Markdown, HTML, text PDFs, extraction quality, size limits, unsupported scans, untrusted content.

## Deliverable

Normalize sample documents into text plus provenance; return explicit errors for unsupported input.

## Review checkpoint

Explain why PDF extraction order and scanned pages can break retrieval.

Use the [learning workflow](../docs/LEARNING_WORKFLOW.md) for theory, architecture, implementation, failure analysis, interview practice, and notes. This is a lesson outline; implementation is completed during the session.

## Step 1 — Decide what the chunker receives

Day 3's chunker works with the text stored by Knowledge AI. Add parsing before storage so that documents in different formats can produce the same text and paragraph boundaries.

```text
Source document → extract text and source locations → normalize text
                → store normalized text and provenance → chunk stored text
```

Extraction interprets the format. For example, a Markdown heading `# Returns` and an HTML heading `<h1>Returns</h1>` both contain the heading text `Returns`. Normalization gives extracted text a consistent shape, such as converting CRLF line endings to LF while retaining blank lines between paragraphs. Day 3's structure-aware splitter uses those blank lines to choose chunk boundaries.

Chunk offsets continue to index the stored normalized text using UTF-16 code units. `document.text.slice(startOffset, endOffset)` should still reproduce the chunk. For PDFs, keep page numbers with the ranges they contributed to the normalized text so a chunk can be traced back to one or more pages. A two-column PDF can contain selectable text that extracts in the wrong order. An image-only PDF can yield no text at all and should report that it needs OCR.

### First exercise

In `projects/knowledge-ai/src/document-parser.ts`, write a small `normalizeText(text: string): string` function. Convert CRLF and lone CR to LF, trim whitespace at the start and end, and keep interior whitespace and blank lines intact. Verify that `"  Returns\r\n\r\nRefunds take 5 days.\r\n"` becomes `"Returns\n\nRefunds take 5 days."`. Try an input with a lone CR as well.

Explain how removing the blank line would affect Day 3's chunker, and which text a chunk offset would refer to after normalization.

## Step 2 — Extract text from Markdown

[`parseMarkdown`](../projects/knowledge-ai/src/document-parser.ts) uses `fromMarkdown` to turn CommonMark into a syntax tree. A heading and a paragraph become separate nodes. Bold text and links have children that contain their readable text. [Parser documentation](https://github.com/syntax-tree/mdast-util-from-markdown)

1. Parse the source into the tree.
2. Walk the tree and collect text. Keep link labels, code content, and image alt text. Separate list items with newlines and top-level blocks with blank lines. Raw HTML nodes and link definitions yield no text in this pass.
3. Call `normalizeText` on the extracted string to standardize line endings and trim its edges.

For example, `"# Returns\r\n\r\nRefunds take **5 days**."` becomes `"Returns\n\nRefunds take 5 days."`. The two newlines retain the paragraph boundary that Day 3's chunker can use.

Try it from `projects/knowledge-ai` after running `npm ci` in that directory.

```sh
node --input-type=module <<'NODE'
import { parseMarkdown } from './src/document-parser.ts';

const markdown = '# Returns\r\n\r\nRefunds take **5 days**.';
console.log(parseMarkdown(markdown));
NODE
```

This step exposes a text extraction helper. Source provenance and API integration follow during ingestion. A document with no extractable Markdown text yields an empty string here.

## Step 3 — Extract text from HTML

[`parseHtml`](../projects/knowledge-ai/src/document-parser.ts) uses `parse5` to build a document tree from an HTML page or snippet. The parser interprets nested tags and decodes character references such as `&amp;`. [parse5 documentation](https://parse5.js.org/functions/parse5.parse.html)

1. Walk the tree and collect text nodes. Skip comments, document metadata in `<head>`, scripts, styles, templates, and elements with the `hidden` attribute.
2. Preserve readable structure. Join inline text in place, add a newline at `<br>`, and mark recognized block elements such as headings and paragraphs with blank lines. Collapse source indentation and extra spaces.
3. Call `normalizeText` on the extracted text before returning it.

Try this from `projects/knowledge-ai` after running `npm ci` in that directory.

```sh
node --input-type=module <<'NODE'
import { parseHtml } from './src/document-parser.ts';

const html = '<h1>Returns &amp; refunds</h1><p>Refunds take <strong>5 days</strong>.</p>';
console.log(JSON.stringify(parseHtml(html)));
NODE
```

Expected output is `"Returns & refunds\n\nRefunds take 5 days."`. This helper uses the HTML tree and a fixed set of tag rules. It does not evaluate CSS or preserve indentation inside `<pre>`.

## Step 4 — Extract text from a PDF and keep page numbers

[`parsePdf`](../projects/knowledge-ai/src/document-parser.ts) accepts PDF bytes and returns `{ text, pages }`. It uses PDF.js to open the document and walk its physical pages in order, starting at page 1. [PDF.js Node example](https://github.com/mozilla/pdf.js/blob/master/examples/node/getinfo.mjs)

1. Read each page's text items. Keep their extraction order and add a newline where PDF.js reports a line ending.
2. Run `normalizeText` on each page, then append the non-empty page text to the document. Add a blank line between pages that contribute text.
3. Record each page number and its `[startOffset, endOffset)` in the combined text. The separator between pages belongs to neither range. A page without text gets a zero-length range, so later page numbers stay aligned with the PDF.

Try this from `projects/knowledge-ai` after running `npm ci` in that directory.

```sh
node --input-type=module <<'NODE'
import { readFile } from 'node:fs/promises';
import { parsePdf } from './src/document-parser.ts';

const { text, pages } = await parsePdf(await readFile('fixtures/returns-policy.pdf'));
for (const { pageNumber, startOffset, endOffset } of pages) {
  console.log(pageNumber, `[${startOffset}, ${endOffset})`, JSON.stringify(text.slice(startOffset, endOffset)));
}
NODE
```

The sample gives page 1 `[0, 28)` and page 2 `[30, 69)`. To trace a chunk to its pages, match its offsets against every non-empty page range it overlaps. A chunk can span multiple pages.

An image-only scan needs OCR. A PDF with no extractable text raises an explicit error. Even when a text layer exists, the order returned by the parser can differ from visual reading order, especially in multi-column layouts. Page ranges identify where the text came from even when the extracted order needs review.

## Step 5 — Ingest parsed documents through the API

1. `POST /documents` checks the input and selects the parser from `format`. Markdown and HTML take source markup in `text`. PDFs take bytes encoded in `base64`. The existing plain-text request works with `format` omitted.
2. Store the extracted text with its source format. For a PDF, store the page ranges alongside the same normalized text used to compute them.
3. Generate chunks once. A page belongs in a chunk's `pageNumbers` when the page range is non-empty, the page starts before the chunk ends, and the chunk starts before the page ends. Strict comparisons keep a page out when the ranges only touch at an endpoint.

The sample PDF fits in one chunk, so `GET /documents/:id/chunks` returns `pageNumbers: [1, 2]`. Cross-check each chunk with `document.text.slice(chunk.startOffset, chunk.endOffset)`, then compare its offsets to `document.source.pages`. [Run the API example](../projects/knowledge-ai/README.md#create-a-markdown-html-or-pdf-document)

## Step 6 — See how extraction errors reach retrieval

Imagine two columns on the same PDF page. The standard-orders column says refunds take five days. The custom-orders column says final sale. Simulate an extraction error by pairing each heading with the other column's sentence. Run both versions through the existing chunker from `projects/knowledge-ai`.

```sh
node --input-type=module <<'NODE'
import { normalizeText } from './src/document-parser.ts';
import { chunkDocumentByStructure } from './src/structure-aware-chunker.ts';

const samples = {
  correct: 'Standard orders\nRefunds take 5 days.\n\nCustom orders\nFinal sale.',
  misordered: 'Standard orders\nFinal sale.\n\nCustom orders\nRefunds take 5 days.',
};

for (const [id, rawText] of Object.entries(samples)) {
  const text = normalizeText(rawText);
  const chunks = chunkDocumentByStructure({ id, text }, 40);
  const evidence = chunks.find(chunk => chunk.text.includes('Standard orders'));
  console.log(id, JSON.stringify(evidence?.text.trim()));
}
NODE
```

The example selects a chunk by its heading to isolate the effect of extraction order. The same heading now leads to different evidence. A page citation would still point to the right page because both columns are on it. Inspect the rendered page against the extracted text, then consider a layout-aware extractor if that format recurs.

A fully image-only PDF fails with `422` because the current parser cannot extract text from the image. OCR is a separate extraction path. An oversized JSON request fails with `413` before parsing. The 16 KB limit counts encoded bytes in the request, including base64 overhead, so it does not measure the amount of text a PDF might yield. Extracted text remains untrusted input, including any text that looks like an instruction.

### Day 4 review checkpoint

For a question about standard-order refunds, explain why the simulated misordered extraction can produce misleading evidence even when the offsets and page number are correct. Then explain what happens for a fully scanned PDF and what you would change if the product needed to support it.
