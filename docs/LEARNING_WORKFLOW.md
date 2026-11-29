# Learning workflow

## Session structure

Use up to twelve 25-minute focus blocks: two for theory, two for architecture and examples, four for implementation, three for project integration and failure investigation, and one for review. That is five hours of focused work, plus breaks. Take five-minute breaks between blocks and a longer break when needed. Reduce scope when time is limited; do not skip the checkpoint to match a calendar.

1. Explain the problem, why the technique exists, and how it works.
2. Draw components, trust boundaries, and the request/data lifecycle.
3. Implement a small piece and explain its important lines.
4. Investigate edge cases, cost, latency, security, and failures.
5. Apply it to a continuing project.
6. Answer an interview scenario and complete an independent exercise.
7. Share the work for review; fix material gaps before the next dependent topic.

## Review gate

A session passes when you can explain the mechanism without repeating notes, demonstrate the deliverable, identify at least one failure mode and mitigation, and justify a design tradeoff. A runnable example without understanding does not pass. Record evidence in `docs/PROGRESS.md`; only mark a session reviewed after feedback.

When requesting review, include the day, relevant file paths or commit, run command and output, your explanation, and anything that confused you. Reviews cover correctness, architecture, failure handling, and clarity. Feedback should distinguish blocking issues from optional improvements.

## Daily notes template

```markdown
# Day NN notes
## My explanation
## Architecture and request lifecycle
## What I implemented and how to run it
## Tradeoffs and failure cases
## Validation evidence
## Interview answer
## What I learned and need to revisit
```

Save a `notes.md` next to the lesson. Lessons describe targets, not pre-completed assignments. Keep the learner's implementation separate from instructor examples.

## Prerequisite adjustment

Day 1 includes a short JavaScript/backend diagnostic. If functions, arrays, async/await, HTTP, JSON, or basic Git are unfamiliar, insert foundation sessions before the related implementation. The 30 days are an ordered roadmap, not a deadline that overrides understanding.
