import type { DocumentChunk } from './chunker.ts';
import type { StoredDocument } from './document-store.ts';

function preferredBoundary(window: string): number {
  const firstContent = window.search(/\S/);

  // Try paragraph breaks first, then any whitespace between words.
  for (const separator of [/\r?\n[ \t]*\r?\n/g, /\s+/g]) {
    let end = 0;

    for (const match of window.matchAll(separator)) {
      // Avoid choosing a boundary made only from leading whitespace.
      if (firstContent >= 0 && match.index > firstContent) {
        end = match.index + match[0].length;
      }
    }

    if (end > 0) {
      return end;
    }
  }

  return window.length;
}

export function chunkDocumentByStructure(
  document: Pick<StoredDocument, 'id' | 'text'>,
  chunkSize: number,
): DocumentChunk[] {
  if (!Number.isSafeInteger(chunkSize) || chunkSize <= 0) {
    throw new Error('chunkSize must be a positive safe integer');
  }

  const chunks: DocumentChunk[] = [];
  let start = 0;

  while (start < document.text.length) {
    const limit = Math.min(start + chunkSize, document.text.length);
    const window = document.text.slice(start, limit);
    const end = limit === document.text.length
      ? limit
      : start + preferredBoundary(window);
    const index = chunks.length;

    chunks.push({
      id: `${document.id}:structure:${chunkSize}:${index}`,
      documentId: document.id,
      index,
      startOffset: start,
      endOffset: end,
      text: document.text.slice(start, end),
    });

    start = end;
  }

  return chunks;
}
