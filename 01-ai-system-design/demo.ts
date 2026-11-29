/** Day 1 teaching simulation: lexical search + fixed formatting, no model/API. */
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

// A small lexical baseline. It can match irrelevant text and miss paraphrases.
function retrieve(question: string, sources: Source[]): Match[] {
  const questionTerms = new Set(tokenize(question));

  return sources
    .map((source) => {
      const sourceTerms = new Set(tokenize(source.text));
      const score = [...questionTerms].filter((term) => sourceTerms.has(term)).length;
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

  // Fixed formatting quotes the selected record; it does not generate or verify a claim.
  return {
    status: 'evidence-found',
    text: `Selected evidence: "${evidence[0].source.text}"`,
    sourceIds: evidence.map((match) => match.source.id),
  };
}

for (const question of ['What is the refund window?', 'Warranty duration?']) {
  console.log(JSON.stringify({ question, result: answerQuestion(question, documents) }, null, 2));
}
