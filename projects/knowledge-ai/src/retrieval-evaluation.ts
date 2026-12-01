import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { retrieveByKeyword, tokenize } from './keyword-retriever.ts';
import { chunkDocumentByStructure } from './structure-aware-chunker.ts';

type EvaluationFixture = {
  documentId: string;
  chunkSize: number;
  text: string;
  questions: { id: string; question: string; relevantEvidence: string[] }[];
};

const fixture: EvaluationFixture = JSON.parse(readFileSync(
  new URL('../fixtures/retrieval-evaluation.json', import.meta.url), 'utf8',
));
const chunks = chunkDocumentByStructure({ id: fixture.documentId, text: fixture.text }, fixture.chunkSize);
const k = 3;

assert.deepEqual([...tokenize('Refund refund, DAYS!')], ['refund', 'days']);
assert.equal(tokenize('!!!').size, 0);
for (const chunk of chunks) {
  assert.equal(chunk.text, fixture.text.slice(chunk.startOffset, chunk.endOffset));
}

const rows = fixture.questions.map(example => {
  // Labels describe evidence in the source; never derive relevance from retriever scores.
  const relevantIds = new Set(example.relevantEvidence.map(evidence => {
    const matches = chunks.filter(chunk => chunk.text.includes(evidence));
    assert.equal(matches.length, 1, `Label must resolve to one complete chunk: ${evidence}`);
    return matches[0].id;
  }));
  const results = retrieveByKeyword(example.question, chunks, k);
  const hits = results.filter(result => relevantIds.has(result.chunk.id)).length;
  const recall = relevantIds.size ? hits / relevantIds.size : null;
  // Precision uses the actual number returned, which can be fewer than k.
  const precision = results.length ? hits / results.length : null;
  console.log(`\n${example.id}: ${example.question}`);
  for (const { chunk, score } of results) {
    console.log(`  score=${score} relevant=${relevantIds.has(chunk.id)} ${JSON.stringify(chunk.text.trim())}`);
  }
  if (!results.length) console.log('  No positive keyword matches.');
  return {
    question: example.id,
    relevant: relevantIds.size,
    returned: results.length,
    hits,
    recall,
    precision,
    unsupportedMatch: relevantIds.size === 0 && results.length > 0,
  };
});

console.log(`\nKeyword evaluation: k=${k}, ${chunks.length} fixed source chunks`);
console.table(rows);
const answerable = rows.filter(row => row.recall !== null);
console.log('Mean recall on answerable questions:',
  answerable.reduce((sum, row) => sum + row.recall!, 0) / answerable.length);
console.log('Unanswerable questions returning evidence:', rows.filter(row => row.unsupportedMatch).length);
console.log('null = undefined metric; unanswerable questions are excluded from mean recall.');

assert.equal(rows.find(row => row.question === 'direct-refund')?.recall, 1);
assert.equal(rows.find(row => row.question === 'paraphrase-refund')?.recall, 0);
assert.equal(rows.find(row => row.question === 'damaged-custom')?.recall, 1);
assert.equal(rows.find(row => row.question === 'unsupported-shipping')?.unsupportedMatch, true);
assert.throws(() => retrieveByKeyword('refund', chunks, 0));
console.log('Checks passed, including the expected vocabulary miss and unsupported shipping match.');
