import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chunkDocument } from './chunker.ts';
import type { DocumentChunk } from './chunker.ts';
import { chunkDocumentByStructure } from './structure-aware-chunker.ts';

const document = {
  id: 'returns-policy:v1',
  text: readFileSync(new URL('../fixtures/returns-policy.txt', import.meta.url), 'utf8'),
};

// Deliberately small settings expose boundaries; these are not production defaults.
const chunkSize = 90;
const overlap = 25;
const boundaryEvidence = 'within 30 days of delivery';
const duplicateEvidence = 'order number';

function containingEvidence(chunks: DocumentChunk[], phrase: string): DocumentChunk[] {
  const start = document.text.indexOf(phrase);
  assert.ok(start >= 0, `Missing fixture phrase: ${phrase}`);
  assert.equal(document.text.lastIndexOf(phrase), start, 'Evidence must occur once in source');
  const end = start + phrase.length;
  return chunks.filter(chunk => chunk.startOffset <= start && chunk.endOffset >= end);
}

const strategies = [
  { name: 'Fixed, no overlap', chunks: chunkDocument(document, chunkSize) },
  { name: 'Fixed, overlap 25', chunks: chunkDocument(document, chunkSize, overlap) },
  { name: 'Structure-aware', chunks: chunkDocumentByStructure(document, chunkSize) },
];

for (const { chunks } of strategies) {
  let coveredUntil = 0;
  for (const [index, chunk] of chunks.entries()) {
    assert.equal(chunk.documentId, document.id);
    assert.equal(chunk.index, index);
    assert.equal(chunk.text, document.text.slice(chunk.startOffset, chunk.endOffset));
    assert.ok(chunk.text.length > 0 && chunk.text.length <= chunkSize);
    assert.ok(chunk.startOffset <= coveredUntil, 'Source must have no coverage gaps');
    assert.ok(chunk.endOffset > coveredUntil, 'Every chunk must add source coverage');
    coveredUntil = chunk.endOffset;
  }
  assert.equal(coveredUntil, document.text.length);
}

const [fixed, overlapping, structured] = strategies;
assert.equal(containingEvidence(fixed.chunks, boundaryEvidence).length, 0);
assert.ok(containingEvidence(overlapping.chunks, boundaryEvidence).length >= 1);
assert.ok(containingEvidence(structured.chunks, boundaryEvidence).length >= 1);
assert.ok(containingEvidence(overlapping.chunks, duplicateEvidence).length >= 2);

console.log(`Fictional policy: ${document.text.length} UTF-16 code units; maximum chunk size ${chunkSize}.`);
console.table(strategies.map(({ name, chunks }) => {
  const total = chunks.reduce((sum, chunk) => sum + chunk.text.length, 0);
  return {
    strategy: name,
    chunks: chunks.length,
    totalCodeUnits: total,
    repeatedCodeUnits: total - document.text.length,
    fullWindowPhrase: containingEvidence(chunks, boundaryEvidence).length,
    orderNumberCopies: containingEvidence(chunks, duplicateEvidence).length,
  };
}));

console.log(`\nOverlap preserves: "${boundaryEvidence}"`);
for (const chunk of containingEvidence(overlapping.chunks, boundaryEvidence)) {
  console.log(`[${chunk.startOffset}, ${chunk.endOffset}) ${JSON.stringify(chunk.text)}`);
}

const evidenceStart = document.text.indexOf(duplicateEvidence);
console.log(`\nSame source evidence [${evidenceStart}, ${evidenceStart + duplicateEvidence.length}) repeated in:`);
for (const chunk of containingEvidence(overlapping.chunks, duplicateEvidence)) {
  console.log(`[${chunk.startOffset}, ${chunk.endOffset}) ${JSON.stringify(chunk.text)}`);
}
console.log('\nChecks passed: phrase preservation, repeated source evidence, complete coverage, and exact offsets.');
console.log('These are boundary checks, not retrieval or answer-quality measurements.');
