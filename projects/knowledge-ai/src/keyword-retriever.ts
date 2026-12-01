import type { DocumentChunk } from './chunker.ts';

export function tokenize(text: string): Set<string> {
  return new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? []);
}

export function scoreKeywordMatch(questionWords: Set<string>, chunkWords: Set<string>): number {
  let score = 0;
  for (const word of questionWords) {
    if (chunkWords.has(word)) score++;
  }
  return score;
}

export type RetrievalResult = { chunk: DocumentChunk; score: number };

// Callers supply the already-scoped chunks. This function does not authorize access.
export function retrieveByKeyword(
  question: string,
  chunks: DocumentChunk[],
  k = 3,
): RetrievalResult[] {
  if (!Number.isSafeInteger(k) || k <= 0) {
    throw new Error('k must be a positive safe integer');
  }
  const questionWords = tokenize(question);
  return chunks.map((chunk, index) => ({
    chunk,
    score: scoreKeywordMatch(questionWords, tokenize(chunk.text)),
    index,
  }))
    .filter(result => result.score > 0)
    // Preserve source order on ties so repeated evaluations are reproducible.
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, k)
    .map(({ chunk, score }) => ({ chunk, score }));
}
