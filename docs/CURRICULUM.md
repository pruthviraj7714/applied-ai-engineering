# Refined 30-session curriculum

The sequence follows the original plan while reducing parallel project scope. Sessions are nominal study days; extend a topic when its review gate is not met. Prior JavaScript/backend experience affects the pace. We will check that on Day 1.

## What changed and why

- Retrieval evaluation starts in Week 1 so improvements can be measured rather than guessed.
- Knowledge AI and the NotebookLM-style app are one continuing application.
- Knowledge AI, CLI Agent, and AutoWiki are the three core projects. Other deliverables are smaller labs; voice, advanced memory frameworks, graphs, and public distribution are stretch work.
- Security, source provenance, budgets, and observability begin early and deepen throughout the course.
- A working baseline comes before frameworks, multi-agent handoffs, and additional databases.
- API names, model support, SDK interfaces, prices, and protocol details will be checked against official documentation at implementation time. This roadmap does not lock future lessons to remembered APIs.

## Weekly milestones

1. **Days 1–7:** a runnable ingestion/retrieval slice, an evaluation set, and visible failure states.
2. **Days 8–14:** grounded multi-document answers with traceable citations, a retrieval comparison, structured output, and bounded tool dispatch.
3. **Days 15–21:** a manual CLI agent with constrained tools, documented failures, state, and a measured SDK comparison.
4. **Days 22–30:** repository indexing and documentation, a small memory/MCP extension, and portfolio evidence. Prioritize completing core projects over stretch integrations.

## Daily roadmap

| Day | Topic | Deliverable |
| --- | --- | --- |
| [01](../01-ai-system-design/README.md) | AI system design and LLM fundamentals | Draw document ingestion and question-answering flows; run the local simulation; complete the prerequisite diagnostic. |
| [02](../02-rag-architecture/README.md) | RAG architecture and TypeScript application shell | Create the Knowledge AI service skeleton with typed request/response contracts and a health endpoint. |
| [03](../03-chunking-strategies/README.md) | Chunking and source provenance | Implement two splitters and preserve source metadata; compare boundary behavior on a small fixture. |
| [04](../04-document-parsing/README.md) | Document parsing and normalization | Normalize sample documents into text plus provenance; return explicit errors for unsupported input. |
| [05](../05-embeddings/README.md) | Embeddings and retrieval evaluation baseline | Build a small labeled question set and compare keyword retrieval with real embeddings on identical chunks. |
| [06](../06-qdrant/README.md) | Vector search with Qdrant | Run Qdrant locally with Docker; index and query chunks with document filters. |
| [07](../07-production-ingestion/README.md) | Reliable ingestion and Week 1 review | Wire a minimal queued ingestion slice; show job progress, a retried failure, and duplicate-upload behavior. |
| [08](../08-rag-failures/README.md) | Retrieval failures and experiments | Collect failure cases and record one controlled retrieval experiment. |
| [09](../09-vectorless-retrieval/README.md) | Document trees and vectorless retrieval | Build a small document outline index; compare navigation against the same retrieval evaluation set. |
| [10](../10-hybrid-retrieval/README.md) | Hybrid retrieval and reranking | Add one measured retrieval improvement; compare relevance, latency, and cost with the baseline. |
| [11](../11-multi-document-qa/README.md) | Grounded multi-document Q&A | Complete a multi-document Q&A slice with verified source IDs, an insufficient-evidence response, and isolation checks. |
| [12](../12-structured-generation/README.md) | Structured generation and pitch deck lab | Generate and validate a slide JSON document; presentation export is a stretch task. |
| [13](../13-agent-fundamentals/README.md) | Chains, workflows, and agents | Model a bounded tool-using task and implement its state transitions with a fake model. |
| [14](../14-tool-calling/README.md) | Tool contracts and safe execution | Implement a dispatcher with malformed-input, tool-failure, and step-limit cases. |
| [15](../15-cli-agent-loop/README.md) | CLI agent from scratch | Build a TypeScript CLI loop with a small real model integration and a hard step budget. |
| [16](../16-agent-files-and-shell/README.md) | Files, shell commands, and boundaries | Add scoped file tools and an explicitly approved command runner in a disposable sandbox. |
| [17](../17-agent-sdk/README.md) | OpenAI Agents SDK comparison | Port one working manual agent task to the supported TypeScript SDK after checking official docs. |
| [18](../18-agent-state-and-handoffs/README.md) | Sessions, state, handoffs, and tracing | Persist a single-agent session and inspect a redacted trace; try one handoff only if justified. |
| [19](../19-managed-tools/README.md) | Managed retrieval, search, and code tools | Evaluate one available managed tool against the existing local capability. |
| [20](../20-realtime-voice/README.md) | Streaming and optional realtime voice | Core: add cancellable streaming to a working application. Stretch: a bounded realtime voice demo. |
| [21](../21-claude-api/README.md) | Claude integration and cost engineering | Compare one task across provider adapters using current official API docs; record observed cost and quality. |
| [22](../22-claude-agent-sdk/README.md) | Claude Agent SDK and CLI review | Study the supported SDK and compare one task with the manual CLI; integrate only if scope permits. |
| [23](../23-repository-indexing/README.md) | AutoWiki repository indexing | Index a local public/sample repository and find files plus functions/classes using an appropriate parser. |
| [24](../24-memory-architecture/README.md) | Memory design and policies | Add a small inspectable memory store with provenance, user scope, expiry, and deletion. |
| [25](../25-memory-frameworks/README.md) | Memory frameworks as an optional extension | Evaluate the manual memory policy; optionally implement it with a verified framework API. |
| [26](../26-knowledge-graphs/README.md) | Graph retrieval and relationships | Represent a few repository relationships and compare graph traversal with existing search. |
| [27](../27-mcp-foundations/README.md) | MCP foundations and first server | Expose one read-only repository lookup capability through a locally tested MCP server. |
| [28](../28-mcp-and-skills/README.md) | MCP packaging, skills, and integrations | Document and test local server setup and one reusable skill; public distribution is optional. |
| [29](../29-production-readiness/README.md) | Deployment and operational review | Prepare a reproducible deployment for one core project and run documented failure/isolation checks. |
| [30](../30-portfolio-review/README.md) | Portfolio and engineering interview review | Polish the three core project READMEs and demos; record results and complete a mock architecture interview. |

## Portfolio completion standard

Each core project should have reproducible setup, a small public/synthetic fixture, an architecture diagram, a demonstrated user flow, meaningful failure checks, and documented limitations. Knowledge AI also needs retrieval/answer evidence; CLI Agent needs permission and termination evidence; AutoWiki needs source-linked documentation and an incremental-update example.

Export polish, a full web frontend, or a deployment should not hide an unreliable core. A target left unfinished is recorded honestly rather than marked complete because the calendar ended.
