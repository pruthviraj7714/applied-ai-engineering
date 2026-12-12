import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { retrieveByKeyword, tokenize } from './keyword-retriever.ts';
import type { RetrievalResult } from './keyword-retriever.ts';
import { chunkDocumentByStructure } from './structure-aware-chunker.ts';
import { createEmbeddingProvider } from './embedding-provider.ts';
import { retrieveByEmbedding, validateVector } from './embedding-retriever.ts';

type EvaluationFixture = {
  documentId: string;
  chunkSize: number;
  text: string;
  questions: { id: string; question: string; relevantEvidence: string[] }[];
};

export function measureRetrieval(results: RetrievalResult[], relevantIds: Set<string>) {
  const hits = results.filter(result => relevantIds.has(result.chunk.id)).length;
  return {
    relevant: relevantIds.size,
    returned: results.length,
    hits,
    recall: relevantIds.size ? hits / relevantIds.size : null,
    // Preserve baseline semantics: denominator is actual results, not k.
    precision: results.length ? hits / results.length : null,
    unsupportedMatch: relevantIds.size === 0 && results.length > 0,
  };
}

export async function runEvaluation(args = process.argv.slice(2)) {
  if (args.some(arg => arg !== '--compare')) throw new Error('Usage: eval:retrieval [--compare]');
  const fixtureBytes = readFileSync(new URL('../fixtures/retrieval-evaluation.json', import.meta.url), 'utf8');
  const fixture: EvaluationFixture = JSON.parse(fixtureBytes);
  const chunks = chunkDocumentByStructure({ id: fixture.documentId, text: fixture.text }, fixture.chunkSize);
  const k = 3;
  const labels = fixture.questions.map(example => new Set(example.relevantEvidence.map(evidence => {
    const matches = chunks.filter(chunk => chunk.text.includes(evidence));
    assert.equal(matches.length, 1, `Label must resolve to one complete chunk: ${evidence}`);
    return matches[0].id;
  })));
  assert.deepEqual([...tokenize('Refund refund, DAYS!')], ['refund', 'days']);
  assert.equal(tokenize('!!!').size, 0);
  for (const chunk of chunks) {
    assert.equal(chunk.text, fixture.text.slice(chunk.startOffset, chunk.endOffset));
  }

  const keyword = fixture.questions.map(example => retrieveByKeyword(example.question, chunks, k));
  const runs: { retriever: string; results: RetrievalResult[][] }[] = [{ retriever: 'keyword', results: keyword }];
  let embeddingConfiguration: Record<string, string | number> | null = null;
  if (args.includes('--compare')) {
    const provider = await createEmbeddingProvider();
    // One model/configuration embeds the exact chunk texts and exact questions. No prompt rewriting.
    const vectors = await provider.embed([...chunks.map(chunk => chunk.text), ...fixture.questions.map(q => q.question)]);
    assert.equal(vectors.length, chunks.length + fixture.questions.length);
    for (const vector of vectors) validateVector(vector, vectors[0].length);
    embeddingConfiguration = { ...provider.configuration, dimensions: vectors[0].length, threshold: 'none' };
    runs.push({
      retriever: 'embedding',
      results: fixture.questions.map((_, i) => retrieveByEmbedding(vectors[chunks.length + i], chunks, vectors.slice(0, chunks.length), k)),
    });
  }
  const evaluations = runs.map(({ retriever, results }) => {
    const rows = fixture.questions.map((example, i) => {
      console.log(`\n${retriever} / ${example.id}: ${example.question}`);
      for (const { chunk, score } of results[i]) {
        console.log(`  score=${score} relevant=${labels[i].has(chunk.id)} ${JSON.stringify(chunk.text.trim())}`);
      }
      if (!results[i].length) console.log('  No results.');
      return {
        question: example.id, ...measureRetrieval(results[i], labels[i]),
        results: results[i].map(({ chunk, score }) => ({ chunkId: chunk.id, score, relevant: labels[i].has(chunk.id) })),
      };
    });
    const answerable = rows.filter(row => row.recall !== null);
    const summary = {
      meanAnswerableRecall: answerable.length ? answerable.reduce((sum, row) => sum + row.recall!, 0) / answerable.length : null,
      unanswerableQuestionsReturningEvidence: rows.filter(row => row.unsupportedMatch).length,
    };
    console.log(`\n${retriever}: k=${k}, ${chunks.length} fixed source chunks`);
    console.table(rows.map(({ results: _, ...row }) => row));
    console.log(summary);
    return { retriever, rows, summary };
  });
  const rows = evaluations[0].rows;
  assert.equal(rows.find(row => row.question === 'direct-refund')?.recall, 1);
  assert.equal(rows.find(row => row.question === 'paraphrase-refund')?.recall, 0);
  assert.equal(rows.find(row => row.question === 'damaged-custom')?.recall, 1);
  assert.equal(rows.find(row => row.question === 'unsupported-shipping')?.unsupportedMatch, true);
  assert.throws(() => retrieveByKeyword('refund', chunks, 0));
  console.log('null = undefined metric; unanswerable questions are excluded from mean recall.');
  if (embeddingConfiguration) {
    console.log('Embedding configuration:', embeddingConfiguration);
    console.log('No abstention threshold. When k covers the corpus, recall cannot distinguish ranking quality.');
  }
  const report = {
    runtime: {
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      transformers: JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).dependencies['@huggingface/transformers'],
    },
    fixtureSha256: createHash('sha256').update(fixtureBytes).digest('hex'),
    k, chunks, questions: fixture.questions, embeddingConfiguration, evaluations,
  };
  if (process.env.RETRIEVAL_REPORT_PATH) {
    writeFileSync(process.env.RETRIEVAL_REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`);
  }
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await runEvaluation(); }
  catch (error) {
    console.error(error instanceof Error ? error.message : 'Retrieval evaluation failed');
    process.exitCode = 1;
  }
}
