import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cosineSimilarity, retrieveByEmbedding, validateVector } from './embedding-retriever.ts';
import { createEmbeddingProvider } from './embedding-provider.ts';
import { chunkDocumentByStructure } from './structure-aware-chunker.ts';
import { measureRetrieval } from './retrieval-evaluation.ts';

const chunks = chunkDocumentByStructure({ id: 'test', text: 'First.\n\nSecond.\n\nThird.' }, 8);

test('cosine measures direction, includes negative scores, and keeps source order for ties', () => {
  assert.ok(Math.abs(cosineSimilarity([2, 0], [5, 0]) - 1) < 1e-12);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(cosineSimilarity([1, 0], [-1, 0]), -1);
  const results = retrieveByEmbedding([1, 0], chunks, [[-1, 0], [1, 0], [1, 0]], 3);
  assert.deepEqual(results.map(result => result.chunk.id), [chunks[1].id, chunks[2].id, chunks[0].id]);
  assert.equal(retrieveByEmbedding([1, 0], [], [], 3).length, 0);
});

test('rejects malformed vectors, dimension/count mismatches, and invalid k', () => {
  for (const vector of [[], [0, 0], [NaN], [Infinity], ['1'], null]) {
    assert.throws(() => validateVector(vector));
  }
  assert.throws(() => cosineSimilarity([1, 0], [1]));
  assert.throws(() => retrieveByEmbedding([1], chunks, [[1]], 3));
  assert.throws(() => retrieveByEmbedding([1], [], [], 0));
});

test('metrics preserve actual-result precision and undefined recall for unsupported questions', () => {
  const results = [{ chunk: chunks[0], score: 1 }];
  assert.deepEqual(measureRetrieval(results, new Set([chunks[0].id, chunks[1].id])), {
    relevant: 2, returned: 1, hits: 1, recall: 0.5, precision: 1, unsupportedMatch: false,
  });
  assert.equal(measureRetrieval([], new Set([chunks[0].id])).precision, null);
  assert.equal(measureRetrieval(results, new Set()).recall, null);
  assert.equal(measureRetrieval(results, new Set()).unsupportedMatch, true);
});

test('provider configuration is explicit with no fallback', async () => {
  await assert.rejects(createEmbeddingProvider({}), /EMBEDDING_PROVIDER/);
  await assert.rejects(createEmbeddingProvider({ EMBEDDING_PROVIDER: 'openai' }), /EMBEDDING_MODEL/);
  await assert.rejects(createEmbeddingProvider({ EMBEDDING_PROVIDER: 'openai', EMBEDDING_MODEL: 'test' }), /OPENAI_API_KEY/);
  await assert.rejects(createEmbeddingProvider({ EMBEDDING_PROVIDER: 'local', EMBEDDING_MODEL: 'test' }), /EMBEDDING_REVISION/);
  await assert.rejects(createEmbeddingProvider({ EMBEDDING_PROVIDER: 'local', EMBEDDING_MODEL: 'test', EMBEDDING_REVISION: 'test', EMBEDDING_LOCAL_FILES_ONLY: 'invalid' }), /EMBEDDING_LOCAL_FILES_ONLY/);
});

test('OpenAI adapter sends exact input, reorders indices, and fails on malformed/error responses', async () => {
  const originalFetch = globalThis.fetch;
  const provider = await createEmbeddingProvider({ EMBEDDING_PROVIDER: 'openai', EMBEDDING_MODEL: 'test', OPENAI_API_KEY: 'test-key' });
  try {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, 'https://api.openai.com/v1/embeddings');
      assert.deepEqual(JSON.parse(options!.body as string), { model: 'test', input: ['chunk', 'question'], encoding_format: 'float' });
      return Response.json({ data: [{ index: 1, embedding: [0, 1] }, { index: 0, embedding: [1, 0] }] });
    };
    assert.deepEqual(await provider.embed(['chunk', 'question']), [[1, 0], [0, 1]]);
    for (const data of [[], [{ index: 0, embedding: [1] }, { index: 0, embedding: [1] }],
      [{ index: 0, embedding: [1, 0] }, { index: 1, embedding: [1] }],
      [{ index: 0, embedding: [0] }, { index: 1, embedding: [1] }]]) {
      globalThis.fetch = async () => Response.json({ data });
      await assert.rejects(provider.embed(['chunk', 'question']));
    }
    globalThis.fetch = async () => new Response('private provider error', { status: 429 });
    await assert.rejects(provider.embed(['chunk']), /^Error: OpenAI embeddings request failed \(HTTP 429\)$/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('recorded comparison uses the current identical fixture, chunks, labels, and metric definitions', async () => {
  const { readFileSync } = await import('node:fs');
  const { createHash } = await import('node:crypto');
  const fixtureBytes = readFileSync(new URL('../fixtures/retrieval-evaluation.json', import.meta.url), 'utf8');
  const fixture = JSON.parse(fixtureBytes);
  const report = JSON.parse(readFileSync(new URL('../fixtures/retrieval-comparison.local.json', import.meta.url), 'utf8'));
  assert.equal(report.fixtureSha256, createHash('sha256').update(fixtureBytes).digest('hex'));
  assert.deepEqual(report.chunks, chunkDocumentByStructure({ id: fixture.documentId, text: fixture.text }, fixture.chunkSize));
  assert.deepEqual(report.questions, fixture.questions);
  assert.equal(report.k, 3);
  assert.deepEqual(report.evaluations.map((run: { retriever: string }) => run.retriever), ['keyword', 'embedding']);
  for (const run of report.evaluations) {
    assert.equal(run.rows.length, fixture.questions.length);
    for (const [i, row] of run.rows.entries()) {
      const relevant = new Set<string>(fixture.questions[i].relevantEvidence.map((evidence: string) => {
        const matches = report.chunks.filter((chunk: { text: string }) => chunk.text.includes(evidence));
        assert.equal(matches.length, 1);
        return matches[0].id;
      }));
      assert.equal(row.question, fixture.questions[i].id);
      const results = row.results.map((result: { chunkId: string; score: number }) => {
        const chunk = report.chunks.find((chunk: { id: string }) => chunk.id === result.chunkId);
        assert.ok(chunk);
        return { chunk, score: result.score };
      });
      const { question: _, results: __, ...metrics } = row;
      assert.deepEqual(metrics, measureRetrieval(results, relevant));
    }
  }
});
