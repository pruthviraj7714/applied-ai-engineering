import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { app } from './app.ts';
import { startIngestionWorker } from './ingestion.ts';

const text = `Demo ${randomUUID()}. Refunds take five business days after inspection.`;
process.env.INGESTION_DEMO_FAIL_FIRST = 'true';
const { close } = startIngestionWorker();
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
type Status = { id: string; status: string; jobState: string; progress: unknown; attempts: number; chunkCount: number; error: string | null };

async function upload(title: string) {
  const response = await fetch(`${base}/ingestions`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, text }),
  });
  assert.equal(response.status, 202);
  return response.json() as Promise<{ id: string }>;
}

try {
  assert.equal((await fetch(`${base}/ingestions/not-a-uuid`)).status, 400);
  const first = await upload('Demo refund policy');
  const duplicate = await upload('Duplicate upload');
  assert.equal(duplicate.id, first.id, 'Duplicate upload created another document');
  const seen = new Set<string>();
  const deadline = Date.now() + 30_000;
  let final: Status | undefined;
  while (Date.now() < deadline) {
    const response = await fetch(`${base}/ingestions/${first.id}`);
    assert.equal(response.status, 200);
    const status = await response.json() as Status;
    if (!seen.has(status.status)) {
      seen.add(status.status);
      console.log(`status=${status.status} job=${status.jobState} progress=${JSON.stringify(status.progress)} attempts=${status.attempts}`);
    }
    if (status.status === 'searchable') { final = status; break; }
    if (status.status === 'failed') throw new Error(status.error ?? 'Ingestion failed');
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(final, 'Ingestion did not finish within 30 seconds');
  assert.equal(final.attempts, 2, 'Injected first-attempt failure did not retry once');
  assert.equal(final.chunkCount, 1);
  const afterCompletion = await upload('Duplicate after completion');
  assert.equal(afterCompletion.id, first.id, 'Completed upload was not deduplicated');
  const afterStatus = await fetch(`${base}/ingestions/${first.id}`).then(response => response.json()) as Status;
  assert.equal(afterStatus.attempts, 2, 'Duplicate upload reprocessed a completed job');
  const searchResponse = await fetch(`${base}/ingestions/${first.id}/search`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: 'How many business days do refunds take?' }),
  });
  assert.equal(searchResponse.status, 200);
  const { results } = await searchResponse.json() as { results: { score: number; chunkId: string; text: string }[] };
  assert.equal(results.length, 1, 'Duplicate upload or retry created extra search points');
  assert.match(results[0].text, /Refunds take five business days/);
  console.log(JSON.stringify({ documentId: first.id, duplicateId: duplicate.id,
    afterCompletionId: afterCompletion.id,
    status: final.status, attempts: final.attempts, chunkCount: final.chunkCount,
    search: results }, null, 2));
} finally {
  await close();
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}
