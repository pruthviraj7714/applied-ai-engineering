# Applied AI Engineering Bootcamp

A 30-session learning path from LLM application fundamentals to evaluated retrieval and tool-using systems. TypeScript is our primary language; Python is optional where a specific ecosystem justifies it.

The objective is to explain, implement, debug, and defend engineering decisions. Thirty sessions can produce a solid foundation and portfolio evidence; they do not guarantee production mastery, employment, or a salary.

## Start here

1. Read the [refined curriculum](docs/CURRICULUM.md).
2. Start [Day 1: AI system design](01-ai-system-design/README.md).
3. Run `npm run day1` with Node 24 or newer. No install, account, or API key is needed for this lesson.
4. Complete the Day 1 exercise and share your answers and code for review.

Node runs the demo's erasable TypeScript syntax directly. It does not type-check it. We will add the TypeScript compiler and development tooling when we introduce the application in Day 2.

## How we learn

Each session moves through theory, architecture, implementation, failure analysis, project integration, interview explanation, and an assignment. Reading completion alone does not pass a session. See [learning workflow](docs/LEARNING_WORKFLOW.md) and [progress](docs/PROGRESS.md).

## Repository map

- `01-*` through `30-*`: daily goals, deliverables, and review checkpoints.
- `projects/knowledge-ai`: core document Q&A application, including NotebookLM-style multi-document features.
- `projects/cli-agent`: core bounded coding assistant.
- `projects/autowiki`: core repository understanding application.
- `projects/ai-pitch-deck` and `projects/memory-agent`: small extension labs.
- `mcp-server`: interoperability lab, reusing an existing capability.
- `docs`: curriculum, study workflow, decisions, and progress tracking.
- `review/week-1`: interview study notes for the first seven sessions.

Future SDKs and services will be selected and their official documentation checked at the lesson where they are used. We will pin installed versions then, rather than guessing dependencies now.

## Working agreements

Use synthetic or public learning data. Keep credentials in ignored local environment files and provide placeholder-only `.env.example` files when configuration is introduced. Never commit uploaded private documents or real customer data. Before running unfamiliar shell commands, understand their effects.

Make small commits after reviewed milestones. The initial setup does not initialize a second repository, configure a remote, or publish anything.
