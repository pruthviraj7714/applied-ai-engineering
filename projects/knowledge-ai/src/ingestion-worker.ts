import { startIngestionWorker } from './ingestion.ts';

const { worker, close } = startIngestionWorker();
worker.on('completed', job => console.log(`Ingestion completed: ${job.id}`));
worker.on('failed', (job, error) => console.error(`Ingestion attempt failed: ${job?.id}: ${error.message}`));
worker.on('error', error => console.error(`Ingestion worker error: ${error.message}`));
console.log('Ingestion worker listening');

let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  await close();
}
process.on('SIGINT', () => { void shutdown(); });
process.on('SIGTERM', () => { void shutdown(); });
