import express from 'express';
import type { ErrorRequestHandler } from 'express';
import { createDocument, getDocument, getDocumentChunks } from './document-store.ts';
import type { DocumentChunk } from './chunker.ts';

type HealthResponse = {
  status: 'ok';
  service: string;
};

type QuestionReceivedResponse = {
  status: 'received';
  question: string;
  documentId: string;
};

type ErrorResponse = {
  error: string;
};

type DocumentChunksResponse = {
  documentId: string;
  chunks: DocumentChunk[];
};

export const app = express();

app.use(express.json({ limit: '16kb' }));

app.get('/health', (_request, response) => {
  const body: HealthResponse = {
    status: 'ok',
    service: 'knowledge-ai',
  };
  response.status(200).json(body);
});

app.post('/questions', (request, response) => {
  const question: unknown = request.body?.question;
  const documentId: unknown = request.body?.documentId;

  if (typeof question !== 'string' || question.trim() === '') {
    response.status(400).json({
      error: 'question must be a non-empty string',
    });
    return;
  }

  if (typeof documentId !== 'string' || documentId.trim() === '') {
    const body: ErrorResponse = { error: 'documentId must be a non-empty string' };
    response.status(400).json(body);
    return;
  }

  const document = getDocument(documentId.trim());

  if (!document) {
    const body: ErrorResponse = { error: 'Document not found' };
    response.status(404).json(body);
    return;
  }

  const body: QuestionReceivedResponse = {
    status: 'received',
    question: question.trim(),
    documentId: document.id,
  };

  response.status(200).json(body);
});

app.post('/documents', (request, response) => {
  const title: unknown = request.body?.title;
  const text: unknown = request.body?.text;

  if (typeof title !== 'string' || title.trim() === '') {
    const body: ErrorResponse = { error: 'title must be a non-empty string' };
    response.status(400).json(body);
    return;
  }

  if (typeof text !== 'string' || text.trim() === '') {
    const body: ErrorResponse = { error: 'text must be a non-empty string' };
    response.status(400).json(body);
    return;
  }

  const document = createDocument({ title: title.trim(), text: text.trim() });
  response.status(201).json(document);
});

app.get('/documents/:id', (request, response) => {
  const document = getDocument(request.params.id);

  if (!document) {
    const body: ErrorResponse = { error: 'Document not found' };
    response.status(404).json(body);
    return;
  }

  response.status(200).json(document);
});

app.get('/documents/:id/chunks', (request, response) => {
  const chunks = getDocumentChunks(request.params.id);

  if (!chunks) {
    const body: ErrorResponse = { error: 'Document not found' };
    response.status(404).json(body);
    return;
  }

  const body: DocumentChunksResponse = {
    documentId: request.params.id,
    chunks,
  };
  response.status(200).json(body);
});

// Keep this fallback after every route so valid endpoints can respond first.
app.use((_request, response) => {
  const body: ErrorResponse = {
    error: 'Route not found',
  };

  response.status(404).json(body);
});

// Four parameters identify this as error middleware. Keep it after routes.
const handleJsonErrors: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (
    typeof error === 'object' &&
    error !== null &&
    'type' in error &&
    error.type === 'entity.parse.failed'
  ) {
    const body: ErrorResponse = { error: 'Invalid JSON' };
    response.status(400).json(body);
    return;
  }

  // Let Express handle other errors without mislabeling them as invalid JSON.
  next(error);
};

app.use(handleJsonErrors);
