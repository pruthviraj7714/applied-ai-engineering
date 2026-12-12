import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEmbeddingProvider } from './embedding-provider.ts';
import { chunkDocumentByStructure } from './structure-aware-chunker.ts';

const endpoint = 'http://127.0.0.1:6333';
const collection = 'knowledge_ai_day6';
const fixture = JSON.parse(readFileSync(new URL('../fixtures/retrieval-evaluation.json', import.meta.url), 'utf8')) as {
  documentId: string; text: string; chunkSize: number;
};
const policyChunks = chunkDocumentByStructure({ id: fixture.documentId, text: fixture.text }, fixture.chunkSize);
const otherDocumentId = 'shipping-policy:v1';
const otherChunks = chunkDocumentByStructure({
  id: otherDocumentId, text: 'Shipping takes two business days after dispatch.',
}, fixture.chunkSize);
const chunks = [...policyChunks, ...otherChunks];

async function request(path: string, method: string, body?: unknown) {
  const response = await fetch(`${endpoint}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const payload = await response.json() as { status?: string; result?: unknown };
  if (!response.ok || payload.status !== 'ok') {
    throw new Error(`Qdrant ${method} ${path} failed (HTTP ${response.status})`);
  }
  return payload.result;
}

async function ensureCollection(dimensions: number) {
  const response = await fetch(`${endpoint}/collections/${collection}`, { signal: AbortSignal.timeout(15_000) });
  if (response.status === 404) {
    await request(`/collections/${collection}`, 'PUT', { vectors: { size: dimensions, distance: 'Cosine' } });
    await request(`/collections/${collection}/index?wait=true`, 'PUT', {
      field_name: 'documentId', field_schema: 'keyword',
    });
    return;
  }
  if (!response.ok) throw new Error(`Qdrant collection lookup failed (HTTP ${response.status})`);
  const body = await response.json() as {
    result?: { config?: { params?: { vectors?: { size?: number; distance?: string } } }; payload_schema?: Record<string, unknown> };
  };
  assert.equal(body.result?.config?.params?.vectors?.size, dimensions, 'Existing collection has a different vector size');
  assert.equal(body.result?.config?.params?.vectors?.distance, 'Cosine', 'Existing collection uses a different distance');
  if (!body.result?.payload_schema?.documentId) {
    await request(`/collections/${collection}/index?wait=true`, 'PUT', {
      field_name: 'documentId', field_schema: 'keyword',
    });
  }
}

type Match = { score: number; payload?: { documentId?: string; chunkId?: string; text?: string } };

async function query(vector: number[], documentId: string) {
  const result = await request(`/collections/${collection}/points/query`, 'POST', {
    query: vector,
    filter: { must: [{ key: 'documentId', match: { value: documentId } }] },
    limit: 3,
    with_payload: true,
  }) as { points?: Match[] };
  assert.ok(Array.isArray(result.points), 'Qdrant returned no points array');
  for (const point of result.points) {
    assert.equal(point.payload?.documentId, documentId, 'Document scope leaked');
    assert.equal(typeof point.payload.chunkId, 'string');
    assert.equal(typeof point.payload.text, 'string');
  }
  return result.points;
}

async function main() {
  const provider = await createEmbeddingProvider();
  if (provider.configuration.provider !== 'local') throw new Error('This demo requires EMBEDDING_PROVIDER=local');
  const question = 'How many business days does shipping take?';
  const vectors = await provider.embed([...chunks.map(chunk => chunk.text), question]);
  const dimensions = vectors[0].length;
  await ensureCollection(dimensions);
  const upsert = await request(`/collections/${collection}/points?wait=true`, 'PUT', {
    points: chunks.map((chunk, index) => ({
      id: index + 1,
      vector: vectors[index],
      payload: {
        documentId: chunk.documentId, chunkId: chunk.id, text: chunk.text,
        startOffset: chunk.startOffset, endOffset: chunk.endOffset,
      },
    })),
  }) as { status?: string };
  assert.equal(upsert.status, 'completed');

  const policyResults = await query(vectors.at(-1)!, fixture.documentId);
  const shippingResults = await query(vectors.at(-1)!, otherDocumentId);
  assert.equal(policyResults.length, policyChunks.length);
  assert.equal(shippingResults.length, otherChunks.length);
  console.log(JSON.stringify({
    collection, dimensions, model: provider.configuration.model, question,
    policyScope: policyResults.map(point => ({ score: point.score, chunkId: point.payload?.chunkId, text: point.payload?.text })),
    shippingScope: shippingResults.map(point => ({ score: point.score, chunkId: point.payload?.chunkId, text: point.payload?.text })),
  }, null, 2));
  console.log('Document-filter assertions passed. The policy scope still cannot answer the shipping question.');
}

try { await main(); }
catch (error) {
  console.error(error instanceof Error ? error.message : 'Qdrant demo failed');
  process.exitCode = 1;
}
