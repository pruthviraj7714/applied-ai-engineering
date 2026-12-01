import { randomUUID } from 'node:crypto';
import type { DocumentChunk } from './chunker.ts';
import type { PdfPageRange } from './document-parser.ts';
import { chunkDocumentByStructure } from './structure-aware-chunker.ts';

type DocumentSource =
  | { format: 'markdown' | 'html' }
  | { format: 'pdf'; pages: PdfPageRange[] };

export type DocumentInput = {
  title: string;
  text: string;
  source?: DocumentSource;
};

export type StoredDocument = DocumentInput & {
  id: string;
  createdAt: string;
};

export type StoredChunk = DocumentChunk & { pageNumbers?: number[] };

// Learning-only storage: records disappear when this process restarts.
const documents = new Map<string, {
  document: StoredDocument;
  chunks: StoredChunk[];
}>();

export function createDocument(input: DocumentInput): StoredDocument {
  const document: StoredDocument = {
    id: randomUUID(),
    ...input,
    createdAt: new Date().toISOString(),
  };

  const baseChunks = chunkDocumentByStructure(document, 500);
  const chunks = document.source?.format === 'pdf'
    ? addPdfPageNumbers(baseChunks, document.source.pages)
    : baseChunks;
  documents.set(document.id, { document, chunks });
  return document;
}

export function getDocument(id: string): StoredDocument | undefined {
  return documents.get(id)?.document;
}

export function getDocumentChunks(id: string): StoredChunk[] | undefined {
  return documents.get(id)?.chunks;
}

function addPdfPageNumbers(chunks: DocumentChunk[], pages: PdfPageRange[]): StoredChunk[] {
  const textPages = pages.filter(page => page.startOffset < page.endOffset);
  let firstPossiblePage = 0;

  // Both the chunks and the page ranges are in text order.
  return chunks.map(chunk => {
    while (
      firstPossiblePage < textPages.length &&
      textPages[firstPossiblePage].endOffset <= chunk.startOffset
    ) {
      firstPossiblePage++;
    }

    const pageNumbers: number[] = [];
    for (let index = firstPossiblePage; index < textPages.length; index++) {
      const page = textPages[index];
      if (page.startOffset >= chunk.endOffset) break;
      pageNumbers.push(page.pageNumber);
    }

    return { ...chunk, pageNumbers };
  });
}
