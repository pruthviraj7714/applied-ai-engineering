import express from 'express';
import type { ErrorRequestHandler } from 'express';
import { createDocument, getDocument, getDocumentChunks } from './document-store.ts';
import type { StoredChunk } from './document-store.ts';
import { parseHtml, parseMarkdown, parsePdf, PdfParseError } from './document-parser.ts';
import { ingestionStatus, searchIngestedDocument, submitIngestion } from './ingestion.ts';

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
  chunks: StoredChunk[];
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

app.post('/documents', async (request, response) => {
  const rawTitle: unknown = request.body?.title;
  const format: unknown = request.body?.format;

  if (typeof rawTitle !== 'string' || rawTitle.trim() === '') {
    const body: ErrorResponse = { error: 'title must be a non-empty string' };
    response.status(400).json(body);
    return;
  }
  const title = rawTitle.trim();

  if (format === 'pdf') {
    const base64: unknown = request.body?.base64;
    const bytes = typeof base64 === 'string' ? Buffer.from(base64, 'base64') : undefined;
    if (!bytes?.length || bytes.toString('base64') !== base64) {
      response.status(400).json({ error: 'base64 must contain PDF bytes in standard base64' });
      return;
    }

    try {
      const { text, pages } = await parsePdf(bytes);
      const document = createDocument({ title, text, source: { format, pages } });
      response.status(201).json(document);
    } catch (error) {
      if (!(error instanceof PdfParseError)) throw error;
      response.status(422).json({ error: error.message });
    }
    return;
  }

  if (format !== undefined && format !== 'text' && format !== 'markdown' && format !== 'html') {
    response.status(415).json({ error: 'format must be text, markdown, html, or pdf' });
    return;
  }

  const rawText: unknown = request.body?.text;
  if (typeof rawText !== 'string' || rawText.trim() === '') {
    const body: ErrorResponse = { error: 'text must be a non-empty string' };
    response.status(400).json(body);
    return;
  }

  let text = rawText.trim();
  if (format === 'markdown') text = parseMarkdown(rawText);
  if (format === 'html') text = parseHtml(rawText);
  if (!text) {
    response.status(422).json({ error: 'Document contains no extractable text' });
    return;
  }

  const document = createDocument(format === 'markdown' || format === 'html'
    ? { title, text, source: { format } }
    : { title, text });
  response.status(201).json(document);
});

// Day 7's text-only queued path is separate from the earlier synchronous document demo.
app.post('/ingestions', async (request, response) => {
  const { title, text } = request.body ?? {};
  if (typeof title !== 'string' || !title.trim() || typeof text !== 'string' || !text.trim()) {
    response.status(400).json({ error: 'title and text must be non-empty strings' });
    return;
  }
  try {
    const document = await submitIngestion(title, text, process.env.INGESTION_DEMO_FAIL_FIRST === 'true');
    response.status(202).json(document);
  } catch {
    response.status(503).json({ error: 'Ingestion services unavailable' });
  }
});

app.get('/ingestions/:id', async (request, response) => {
  if (!uuidPattern.test(request.params.id)) {
    response.status(400).json({ error: 'Invalid ingestion ID' });
    return;
  }
  try {
    const status = await ingestionStatus(request.params.id);
    response.status(status ? 200 : 404).json(status ?? { error: 'Ingestion not found' });
  } catch {
    response.status(503).json({ error: 'Ingestion services unavailable' });
  }
});

app.post('/ingestions/:id/search', async (request, response) => {
  const question = request.body?.question;
  if (!uuidPattern.test(request.params.id) || typeof question !== 'string' || !question.trim()) {
    response.status(400).json({ error: 'Valid ingestion ID and question are required' });
    return;
  }
  try {
    const results = await searchIngestedDocument(request.params.id, question.trim());
    response.status(results ? 200 : 404).json(results ? { results } : { error: 'Ingestion not found' });
  } catch (error) {
    if (error instanceof Error && error.message === 'Document is not searchable yet') {
      response.status(409).json({ error: error.message });
      return;
    }
    response.status(503).json({ error: 'Search services unavailable' });
  }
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
