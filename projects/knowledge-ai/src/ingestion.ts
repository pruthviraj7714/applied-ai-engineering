import { createHash } from 'node:crypto';
import { Queue, Worker } from 'bullmq';
import type { Job } from 'bullmq';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.ts';
import { createEmbeddingProvider } from './embedding-provider.ts';
import { chunkDocumentByStructure } from './structure-aware-chunker.ts';

const queueName = 'knowledge-ai-ingestion-day7';
const collection = 'knowledge_ai_ingestion_day7';
type JobData = { documentId: string; failFirstAttempt?: boolean };

function required(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required for ingestion`);
  return value;
}

function redisConnection() {
  const url = new URL(required('REDIS_URL'));
  if (url.protocol !== 'redis:' || !url.hostname) throw new Error('REDIS_URL must be a redis:// URL');
  return { host: url.hostname, port: Number(url.port || 6379), maxRetriesPerRequest: null };
}

function database() {
  const adapter = new PrismaPg({ connectionString: required('DATABASE_URL') });
  return new PrismaClient({ adapter });
}

function qdrantUrl() {
  const url = required('QDRANT_URL');
  if (!url.startsWith('http://127.0.0.1:')) throw new Error('Day 7 demo requires a loopback QDRANT_URL');
  return url.replace(/\/$/, '');
}

async function qdrant(path: string, method: string, body?: unknown) {
  const response = await fetch(`${qdrantUrl()}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const payload = await response.json() as { status?: string; result?: unknown };
  if (!response.ok || payload.status !== 'ok') throw new Error(`Qdrant ${method} ${path} failed (HTTP ${response.status})`);
  return payload.result;
}

async function ensureCollection(dimensions: number) {
  const response = await fetch(`${qdrantUrl()}/collections/${collection}`, { signal: AbortSignal.timeout(15_000) });
  if (response.status === 404) {
    await qdrant(`/collections/${collection}`, 'PUT', { vectors: { size: dimensions, distance: 'Cosine' } });
  } else {
    if (!response.ok) throw new Error(`Qdrant collection lookup failed (HTTP ${response.status})`);
    const payload = await response.json() as { result?: { config?: { params?: { vectors?: { size?: number; distance?: string } } } } };
    if (payload.result?.config?.params?.vectors?.size !== dimensions ||
        payload.result.config.params.vectors.distance !== 'Cosine') {
      throw new Error('Existing Qdrant collection has incompatible vector settings');
    }
  }
  await qdrant(`/collections/${collection}/index?wait=true`, 'PUT', {
    field_name: 'documentId', field_schema: 'keyword',
  });
}

function pointId(chunkId: string) {
  const hash = createHash('sha256').update(chunkId).digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

export async function submitIngestion(title: string, text: string, failFirstAttempt = false) {
  const normalized = text.trim();
  if (!title.trim() || !normalized) throw new Error('title and text must be non-empty');
  const fingerprint = createHash('sha256').update(normalized).digest('hex');
  const db = database();
  const queue = new Queue<JobData>(queueName, { connection: redisConnection() });
  try {
    const document = await db.ingestedDocument.upsert({
      where: { fingerprint },
      create: { fingerprint, title: title.trim(), text: normalized },
      update: {},
    });
    // Retained BullMQ jobs make this safe across duplicate uploads and process restarts.
    await queue.add('index-document', { documentId: document.id, failFirstAttempt }, {
      jobId: `ingest-${document.id}`, attempts: 3,
      backoff: { type: 'fixed', delay: 250 },
      removeOnComplete: false, removeOnFail: false,
    });
    return { id: document.id, status: document.status, fingerprint };
  } finally {
    await queue.close();
    await db.$disconnect();
  }
}

export async function ingestionStatus(id: string) {
  const db = database();
  const queue = new Queue<JobData>(queueName, { connection: redisConnection() });
  try {
    const document = await db.ingestedDocument.findUnique({ where: { id } });
    if (!document) return null;
    const job = await queue.getJob(`ingest-${id}`);
    return {
      id: document.id, title: document.title, status: document.status,
      attempts: document.attempts, chunkCount: document.chunkCount, error: document.error,
      jobState: job ? await job.getState() : 'missing', progress: job?.progress ?? 0,
    };
  } finally {
    await queue.close();
    await db.$disconnect();
  }
}

export async function searchIngestedDocument(id: string, question: string) {
  const db = database();
  try {
    const document = await db.ingestedDocument.findUnique({ where: { id } });
    if (!document) return null;
    if (document.status !== 'searchable') throw new Error('Document is not searchable yet');
    const provider = await createEmbeddingProvider();
    const [vector] = await provider.embed([question]);
    const result = await qdrant(`/collections/${collection}/points/query`, 'POST', {
      query: vector, filter: { must: [{ key: 'documentId', match: { value: id } }] },
      limit: 3, with_payload: true,
    }) as { points?: { score: number; payload?: { documentId?: string; chunkId?: string; text?: string } }[] };
    if (!Array.isArray(result.points)) throw new Error('Qdrant returned no points array');
    return result.points.map(point => {
      if (point.payload?.documentId !== id || typeof point.payload.text !== 'string') {
        throw new Error('Qdrant returned a point outside document scope');
      }
      return { score: point.score, chunkId: point.payload.chunkId, text: point.payload.text };
    });
  } finally {
    await db.$disconnect();
  }
}

export function startIngestionWorker() {
  const db = database();
  const worker = new Worker<JobData>(queueName, async (job: Job<JobData>) => {
    const document = await db.ingestedDocument.findUniqueOrThrow({ where: { id: job.data.documentId } });
    await db.ingestedDocument.update({ where: { id: document.id }, data: {
      status: 'processing', attempts: job.attemptsMade + 1, error: null,
    } });
    await job.updateProgress(10);
    try {
      if (job.data.failFirstAttempt && job.attemptsMade === 0) {
        throw new Error('Injected transient failure for retry demonstration');
      }
      const chunks = chunkDocumentByStructure({ id: document.id, text: document.text }, 500);
      const provider = await createEmbeddingProvider();
      const vectors = await provider.embed(chunks.map(chunk => chunk.text));
      await job.updateProgress(60);
      await ensureCollection(vectors[0].length);
      await qdrant(`/collections/${collection}/points?wait=true`, 'PUT', {
        points: chunks.map((chunk, index) => ({
          id: pointId(chunk.id), vector: vectors[index],
          payload: { documentId: document.id, chunkId: chunk.id, text: chunk.text,
            startOffset: chunk.startOffset, endOffset: chunk.endOffset },
        })),
      });
      await job.updateProgress(90);
      await db.ingestedDocument.update({ where: { id: document.id }, data: {
        status: 'searchable', chunkCount: chunks.length, error: null,
      } });
      await job.updateProgress(100);
      return { chunkCount: chunks.length };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Ingestion failed';
      await db.ingestedDocument.update({ where: { id: document.id }, data: {
        status: job.attemptsMade + 1 < (job.opts.attempts ?? 1) ? 'retrying' : 'failed', error: message,
      } });
      throw error;
    }
  }, { connection: redisConnection(), concurrency: 1 });
  return { worker, close: async () => { await worker.close(); await db.$disconnect(); } };
}
