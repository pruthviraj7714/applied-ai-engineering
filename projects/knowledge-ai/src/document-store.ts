import { randomUUID } from 'node:crypto';
import type { DocumentChunk } from './chunker.ts';
import { chunkDocumentByStructure } from './structure-aware-chunker.ts';

export type DocumentInput = {
  title: string;
  text: string;
};

export type StoredDocument = DocumentInput & {
  id: string;
  createdAt: string;
};

// Learning-only storage: records disappear when this process restarts.
const documents = new Map<string, {
  document: StoredDocument;
  chunks: DocumentChunk[];
}>();

export function createDocument(input: DocumentInput): StoredDocument {
  const document: StoredDocument = {
    id: randomUUID(),
    title: input.title,
    text: input.text,
    createdAt: new Date().toISOString(),
  };

  const chunks = chunkDocumentByStructure(document, 500);
  documents.set(document.id, { document, chunks });
  return document;
}

export function getDocument(id: string): StoredDocument | undefined {
  return documents.get(id)?.document;
}

export function getDocumentChunks(id: string): DocumentChunk[] | undefined {
  return documents.get(id)?.chunks;
}
