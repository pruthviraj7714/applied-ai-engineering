import { randomUUID } from 'node:crypto';

export type DocumentInput = {
  title: string;
  text: string;
};

export type StoredDocument = DocumentInput & {
  id: string;
  createdAt: string;
};

// Learning-only storage: records disappear when this process restarts.
const documents = new Map<string, StoredDocument>();

export function createDocument(input: DocumentInput): StoredDocument {
  const document: StoredDocument = {
    id: randomUUID(),
    title: input.title,
    text: input.text,
    createdAt: new Date().toISOString(),
  };

  documents.set(document.id, document);
  return document;
}

export function getDocument(id: string): StoredDocument | undefined {
  return documents.get(id);
}
