# Learning progress

Status: not started → in progress → ready for review → reviewed. Repository setup and instructor examples do not count as completed learning.

| Day | Topic | Status | Evidence / revisit |
| --- | --- | --- | --- |
| 01 | AI system design and LLM fundamentals | reviewed | Guided exercise completed: paraphrase failure, misleading matches, threshold tradeoffs, IDF weighting, and source tracing. Final understanding check passed in chat. |
| 02 | RAG architecture and TypeScript application shell | reviewed | TypeScript backend, health, document create/read, scoped question receipt, validation, and JSON errors verified. Learner ran health/typecheck and explained document ID reuse in the final chat review. |
| 03 | Chunking and source provenance | reviewed | Reviewed fixed-size/overlap and structure-aware splitting, provenance, stored chunks, and a verified policy comparison showing boundary recovery and repeated evidence. Type-checking and example assertions passed. |
| 04 | Document parsing and normalization | reviewed | Text, Markdown, HTML, and PDF ingestion implemented with PDF page provenance. Typecheck and sample PDF extraction passed. Chat review passed: learner explained same-page column mixing despite correct citations, why chunk size cannot repair extraction, and the 422/OCR path for fully scanned PDFs. |
| 05 | Embeddings and retrieval evaluation baseline | in progress | Keyword and real local MiniLM embeddings compared on identical three chunks/four labels at k=3; recorded JSON in projects/knowledge-ai/fixtures/retrieval-comparison.local.json. Mean answerable recall@3: 2/3 vs 1; embedding paraphrase evidence ranks first, but returns all chunks (precision 1/3, 1/3, 2/3, 0). Both return evidence for unsupported shipping (1/1); keyword returns one irrelevant chunk, embeddings return three. k equals corpus size, so recall alone proves no ranking improvement. Typecheck, build, six retrieval tests, and both CLIs passed on 2026-12-12; learner explanation/review remains pending. |
| 06 | Vector search with Qdrant | in progress | Pinned Qdrant v1.20.3 ran locally on 2026-12-12. Standalone demo indexed Day 5's three policy chunks plus one shipping chunk with real MiniLM vectors, a Cosine collection, document-ID payloads and a keyword payload index. The same shipping query returned only points from each requested document scope (3 policy, 1 shipping); scope and count assertions passed. Four points do not demonstrate ANN performance. Learner explanation and review remain pending. |
| 07 | Reliable ingestion and Week 1 review | in progress | Text-only HTTP upload/status/search path wired through PostgreSQL/Prisma, Redis/BullMQ, local MiniLM embeddings, and Qdrant. On 2026-12-12 the end-to-end demo showed a transient first-attempt failure, delayed retry, searchable state after attempt 2, duplicate uploads before and after completion resolving to one document ID, and one filtered search chunk. Clean install, migration command, typecheck, build, and retrieval tests passed. Enqueue is not atomic with the database row; re-upload repairs a missing job in this demo. Learner explanation and Week 1 review remain pending. |
| 08 | Retrieval failures and experiments | not started | — |
| 09 | Document trees and vectorless retrieval | not started | — |
| 10 | Hybrid retrieval and reranking | not started | — |
| 11 | Grounded multi-document Q&A | not started | — |
| 12 | Structured generation and pitch deck lab | not started | — |
| 13 | Chains, workflows, and agents | not started | — |
| 14 | Tool contracts and safe execution | not started | — |
| 15 | CLI agent from scratch | not started | — |
| 16 | Files, shell commands, and boundaries | not started | — |
| 17 | OpenAI Agents SDK comparison | not started | — |
| 18 | Sessions, state, handoffs, and tracing | not started | — |
| 19 | Managed retrieval, search, and code tools | not started | — |
| 20 | Streaming and optional realtime voice | not started | — |
| 21 | Claude integration and cost engineering | not started | — |
| 22 | Claude Agent SDK and CLI review | not started | — |
| 23 | AutoWiki repository indexing | not started | — |
| 24 | Memory design and policies | not started | — |
| 25 | Memory frameworks as an optional extension | not started | — |
| 26 | Graph retrieval and relationships | not started | — |
| 27 | MCP foundations and first server | not started | — |
| 28 | MCP packaging, skills, and integrations | not started | — |
| 29 | Deployment and operational review | not started | — |
| 30 | Portfolio and engineering interview review | not started | — |
