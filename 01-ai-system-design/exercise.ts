/** Day 1 guided exercise: add one source and query it. No model/API. */
type Source = {
  id: string;
  title: string;
  text: string;
};

type Match = { source: Source; score: number };

type Answer = {
  status: 'evidence-found' | 'insufficient-evidence';
  text: string;
  sourceIds: string[];
};

// Synthetic public learning data. Each record stands in for one prepared chunk.
const documents: Source[] = [
  {
    id: 'shipping-policy:v1:chunk-1',
    title: 'Shipping policy',
    text: 'Shipping takes 3 to 5 business days.',
  },
  {
    id: 'refund-policy:v1:chunk-1',
    title: 'Refund policy',
    text: 'Customers can request a refund within 30 days of purchase.',
  },
  {
    id: 'support-policy:v1:chunk-1',
    title: 'Support policy',
    text: 'Customer support is available Monday to Friday by email.',
  },
];

function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

function calculateWordWeights(sources: Source[]): Map<string, number> {
  const documentFrequency = new Map<string, number>();

  for (const source of sources) {
    const uniqueTerms = new Set(tokenize(source.text));

    for (const term of uniqueTerms) {
      const count = documentFrequency.get(term) ?? 0;
      documentFrequency.set(term, count + 1);
    }
  }

  const weights = new Map<string, number>();

  for (const [term, count] of documentFrequency) {
    const weight = Math.log((sources.length + 1) / (count + 1)) + 1;
    weights.set(term, weight);
  }

  return weights;
}

// A small lexical baseline. It can match irrelevant text and miss paraphrases.
function retrieve(question: string, sources: Source[]): Match[] {
  const questionTerms = new Set(tokenize(question));
  const wordWeights = calculateWordWeights(sources);

  return sources
    .map((source) => {
      const sourceTerms = new Set(tokenize(source.text));
      const score = [...questionTerms].reduce((total, term) => {
        if (!sourceTerms.has(term)) {
          return total;
        }

        return total + (wordWeights.get(term) ?? 0);
      }, 0);
      console.log({
        source,
        score
      })
      return { source, score };
    })
    .filter((match) => match.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 1);
}

function answerQuestion(question: string, sources: Source[]): Answer {
  const evidence = retrieve(question, sources);

  if (evidence.length === 0) {
    return {
      status: 'insufficient-evidence',
      text: 'No matching evidence was found. I cannot answer from these documents.',
      sourceIds: [],
    };
  }

  for (const match of evidence) {
    console.log({
      sourceId: match.source.id,
      title: match.source.title,
      text: match.source.text,
    });
  }

  // Fixed formatting quotes the selected record; it does not generate or verify a claim.
  return {
    status: 'evidence-found',
    text: `Selected evidence: "${evidence[0].source.text}"`,
    sourceIds: evidence.map((match) => match.source.id),
  };
}

for (const question of ['What is the refund window?', 'Warranty duration?', 'How long does shipping take?', 'When will my parcel arrive?', 'Does shipping include insurance?', 'Shipping days?',]) {
  console.log(JSON.stringify({ question, result: answerQuestion(question, documents) }, null, 2));
}
