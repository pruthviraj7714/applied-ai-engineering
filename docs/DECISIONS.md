# Engineering decisions

Record decisions as the projects grow. A decision should name the problem, options, chosen approach, reason, consequences, and evidence that would cause us to revisit it.

## Initial curriculum decisions

- Reuse one knowledge application for enterprise document Q&A and NotebookLM-style features. They share an ingestion/retrieval foundation.
- Build three core portfolio projects: Knowledge AI, CLI Agent, and AutoWiki. Pitch decks, memory, realtime voice, and MCP are bounded extensions rather than seven promised production apps.
- Add retrieval evaluation before retrieval complexity. Use a keyword baseline and known-answer questions before adding hybrid retrieval or reranking.
- Introduce authorization, data boundaries, cost tracking, and observability with the first application; deepen them at later milestones.
- Implement a bounded agent loop before using an agent framework. Add multiple agents only for a demonstrated coordination need.
- Day 1 uses a deterministic local simulation to make the request lifecycle visible. It contains no embedding model, vector database, or LLM. Real implementations come later.
