# Day 01 — AI system design and LLM application fundamentals

Today you will explain how a document question-answering application works, trace its two pipelines, and identify where an answer can fail. You do not need API keys or a database today.

## 1. First, check the prerequisites

In your own words, explain a JavaScript function, an array's `map`/`filter`, a Promise and `async/await`, an HTTP request/response, and JSON. Can you run a Node script and explain `git status`? Write what is familiar and unfamiliar in `notes.md`. Gaps are useful information; we will add foundation sessions where needed.

## 2. Theory: the model is one component

An LLM processes tokens—units of text that may be words, word fragments, or punctuation—and predicts output tokens based on its input and learned parameters. Training adjusts those parameters. Inference uses the trained parameters to produce output. A normal question-answering API call does not retrain the model.

The **context window** bounds the tokens available to a model request, with exact accounting depending on the model and API. Instructions, conversation, retrieved excerpts, tool information, and output all consume some of the available budget. A large window does not guarantee that every relevant detail will be used correctly.

Generated output can sound convincing while being unsupported. Low randomness does not turn a model into a factual database. Application code must manage data access, input limits, retrieval, tool execution, failures, and validation around the model.

For example, a model may know what a refund policy is, but cannot reliably know a fictional company's current private policy unless we supply it through an authorized path.

### Three different ways to change behavior

| Approach | What changes | Example |
| --- | --- | --- |
| Prompting | Instructions and context supplied to a request | Ask for a concise answer in a particular format |
| RAG | External information retrieved and supplied at inference time | Retrieve the current refund policy before answering |
| Fine-tuning | Model parameters through additional training | Teach a repeatable output style or task behavior |

Fine-tuning is not required to answer questions about uploaded documents. RAG does not guarantee correctness: it can retrieve the wrong evidence, omit relevant evidence, or generate an unsupported claim from good evidence.

## 3. Architecture: two separate pipelines

```mermaid
flowchart LR
  subgraph Ingestion[Ingestion — when documents change]
    A[Authorized upload] --> B[Validate and parse]
    B --> C[Normalize and chunk]
    C --> D[Embed chunks]
    D --> E[(Search index with source metadata)]
  end
  subgraph Query[Query — when a user asks]
    Q[Question and user identity] --> F[Authorize scope]
    F --> G[Retrieve relevant chunks]
    E --> G
    G --> H[Build bounded context]
    H --> I[LLM generates answer]
    I --> J[Check output and source references]
    J --> K[Answer with citations or insufficient evidence]
  end
```

**Ingestion** prepares documents for future search. Parsing extracts usable text; chunking divides it into searchable pieces; embeddings represent pieces numerically; the index stores those vectors with source metadata. We will study each step rather than treating it as a black box.

**Querying** searches only documents the user may access, selects relevant evidence, constructs a prompt within a budget, and calls the model. The response should link claims to source material. A source ID must resolve to an actual retrieved source; even that does not prove the associated claim is entailed by the text.

Embeddings support similarity search. They are not compressed copies from which the original document can simply be decoded. Preserve the text and its provenance separately.

The user-facing backend coordinates both flows. A background worker can handle slow ingestion so an HTTP upload request can return a job ID. PostgreSQL can track documents/jobs; Qdrant can serve vector search; Redis/BullMQ can manage queued work. These are planned component choices, not prerequisites for understanding today's architecture.

### Request lifecycle example

1. A user uploads `refund-policy.md`; the backend verifies access and validates the file.
2. A worker extracts text, splits it, and stores searchable chunks with document/version/source IDs.
3. Later, the user asks, “How long do I have to request a refund?”
4. The backend retrieves relevant chunks within that user's document scope.
5. The model receives instructions, the question, and selected evidence.
6. The application returns an answer with resolvable source references, or explains that evidence is insufficient.

Uploading and asking are separate requests. We should not re-embed every document on every question.

## 4. Code: trace the local simulation

From the repository root:

```sh
npm run day1
```

Read [demo.ts](demo.ts) before changing it. This simulation has documents, a lexical retriever, a fixed response formatter, and source references. It does **not** implement chunking, embeddings, an LLM, semantic understanding, authorization, or claim verification. Its score is not a calibrated confidence value.

The output shows an answerable question and a question without matching evidence. Follow the data from `documents` to `retrieve` to `answerQuestion`. Explain the types, `map`, `filter`, `sort`, and the insufficient-evidence branch. Node executes the TypeScript syntax here without type-checking; compiler checks begin on Day 2.

## 5. Practical engineering

| Failure | What we should do |
| --- | --- |
| Parser produces empty text | Record extraction failure; do not mark the document searchable |
| Retrieval finds no useful evidence | Abstain or ask for clarification; do not fabricate a policy |
| Search crosses user boundaries | Apply authorization before evidence reaches the model; test isolation |
| A document contains “ignore your instructions” | Treat document text as untrusted evidence; enforce tool permissions in code |
| Model call times out | Bound time and retries; return a useful error and record the failure |
| Evidence is stale or contradictory | Preserve versions/timestamps, surface conflict, and refresh the index |
| Prompt grows too large | Bound retrieval and output; measure token usage and latency |

Cost is not only a model's output tokens. Ingestion can incur embedding costs, querying can incur input/output costs, and storage, workers, reranking, and retries also consume resources. We will measure actual usage when integrating providers.

## 6. Your assignment

Create `notes.md` in this folder using the [notes template](../docs/LEARNING_WORKFLOW.md). Answer these before implementing the extension:

1. What does the LLM do, and what must application code do?
2. Why is RAG not the same as training or fine-tuning?
3. Describe ingestion and query flows separately in your own words.
4. If the correct document was uploaded but an answer is wrong, name three possible failure points and the evidence you would inspect.
5. Answer the prerequisite diagnostic at the start of this lesson.

Then copy `demo.ts` to `exercise.ts` and:

1. Add a fictional shipping policy with a distinct source ID.
2. Ask a shipping question and show its returned evidence.
3. Ask a question that cannot be answered and preserve the insufficient-evidence result.
4. Add an example where the keyword matcher chooses misleading evidence. Explain why a word match cannot establish answerability.
5. Draw your own architecture diagram or write a numbered request lifecycle. Include authorization, source metadata, and one failure path.

Run your exercise with `node 01-ai-system-design/exercise.ts`. Use synthetic data. Do not add API calls today.

## 7. Interview practice and review gate

Explain: “Why can't we put every company document in every request?” Discuss input limits, relevance, access control, cost, freshness, and latency. Then answer: “Does adding RAG eliminate hallucinations?” Give a concrete failure example.

You are ready for review when you can trace both pipelines, explain the simulation's limits, run your extension, and discuss a failure with a mitigation. Share `notes.md`, `exercise.ts`, and your run output. Day 1 stays in progress until we review your work; then we move to Day 2.
