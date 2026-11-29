import { chunkDocument } from './chunker.ts';
import { createDocument } from './document-store.ts';
import { chunkDocumentByStructure } from './structure-aware-chunker.ts';

const document = createDocument({
  title: 'Chunking example',
  text: 'ABCDEFGHIJKL',
});

for (const overlap of [0, 2]) {
  console.log(JSON.stringify({
    chunkSize: 5,
    overlap,
    chunks: chunkDocument(document, 5, overlap),
  }, null, 2));
}

const policy = createDocument({
  title: 'Refund policy',
  text: 'Refunds are available within 30 days.\n\nCustom products are non-refundable. Keep your receipt.',
});

for (const strategy of ['fixed', 'structure'] as const) {
  const chunks = strategy === 'fixed'
    ? chunkDocument(policy, 45)
    : chunkDocumentByStructure(policy, 45);

  console.log(JSON.stringify({ strategy, chunkSize: 45, chunks }, null, 2));
}
