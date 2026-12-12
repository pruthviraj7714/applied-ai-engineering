import type { DocumentChunk } from './chunker.ts';
import type { RetrievalResult } from './keyword-retriever.ts';

export function validateVector(vector: unknown, dimensions?: number): asserts vector is number[] {
  if (!Array.isArray(vector) || vector.length === 0 ||
    (dimensions !== undefined && vector.length !== dimensions) ||
    !vector.every(value => typeof value === 'number' && Number.isFinite(value)) ||
    !Number.isFinite(Math.hypot(...vector)) || Math.hypot(...vector) === 0) {
    throw new Error('Expected a finite, nonzero embedding with consistent dimensions');
  }
}

export function cosineSimilarity(a: number[], b: number[]): number {
  validateVector(a);
  validateVector(b, a.length);
  const aNorm = Math.hypot(...a);
  const bNorm = Math.hypot(...b);
  return Math.max(-1, Math.min(1,
    a.reduce((sum, value, i) => sum + (value / aNorm) * (b[i] / bNorm), 0)));
}

// Vectors and query must come from the same model/configuration. Scope is supplied by the caller.
export function retrieveByEmbedding(
  query: number[], chunks: DocumentChunk[], vectors: number[][], k = 3,
): RetrievalResult[] {
  if (!Number.isSafeInteger(k) || k <= 0) throw new Error('k must be a positive safe integer');
  if (vectors.length !== chunks.length) throw new Error('One embedding is required per chunk');
  validateVector(query);
  return chunks.map((chunk, index) => ({
    chunk, score: cosineSimilarity(query, vectors[index]), index,
  }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, k)
    .map(({ chunk, score }) => ({ chunk, score }));
}
