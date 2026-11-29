import type { StoredDocument } from './document-store.ts';

export type DocumentChunk = {
  id: string;
  documentId: string;
  index: number;
  startOffset: number;
  endOffset: number;
  text: string;
};

export function chunkDocument(
  document: Pick<StoredDocument, 'id' | 'text'>,
  chunkSize: number,
  overlap = 0,
): DocumentChunk[] {
  if (!Number.isSafeInteger(chunkSize) || chunkSize <= 0) {
    throw new Error('chunkSize must be a positive safe integer');
  }

  if (!Number.isSafeInteger(overlap) || overlap < 0 || overlap >= chunkSize) {
    throw new Error('overlap must be a safe integer from 0 to chunkSize - 1');
  }

  const chunks: DocumentChunk[] = [];
  const step = chunkSize - overlap;

  // Offsets use JavaScript UTF-16 string indices; endOffset is exclusive.
  for (let start = 0; start < document.text.length; start += step) {
    const end = Math.min(start + chunkSize, document.text.length);
    const index = chunks.length;

    chunks.push({
      id: `${document.id}:fixed:${chunkSize}:${overlap}:${index}`,
      documentId: document.id,
      index,
      startOffset: start,
      endOffset: end,
      text: document.text.slice(start, end),
    });

    // Stop when the source is covered; avoid a redundant overlap-only tail.
    if (end === document.text.length) {
      break;
    }
  }

  return chunks;
}
