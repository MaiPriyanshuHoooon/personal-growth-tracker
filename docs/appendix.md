# Appendix A: study roadmap (seed data)

Start Monday 30 Nov 2026, 34 weeks, end 25 Jul 2027; 2 hours a day, 14 hours a week. DSA in Java, AI in Python, backend in Python by default.

| Phase | Weeks and dates | Daily routine | Targets |
|---|---|---|---|
| 1: AI engineering | 1–5, 30 Nov – 3 Jan | 10 min recall, 75 min course, 5 min notes (summary, 2 flashcards, 1 interview question), 30 min Google Skills | 3 capstones, ADK badge lab |
| 2: DSA, backend, design | 6–17, 4 Jan – 28 Mar | Mon–Sat: 10 min recall, 70 min DSA, 35 min backend (Mon, Wed, Fri) or system design (Tue, Thu, Sat), 5 min notes | About 8 problems a week; about 100 by week 17; 8 designs; mini API started |
| 3: depth and project | 18–26, 29 Mar – 30 May | 10 min recall, 50 min DSA, 50 min system design (Mon, Wed, Fri) or backend project (Tue, Thu, Sat), 10 min notes | 12–14 problems a week; about 220 by 30 May; 15 designs; deployed service; applications from week 22 (5–10 a week plus 3 referral requests) |
| 4: interview sprint | 27–34, 31 May – 25 Jul | Mocks and prep; about 1 hour a day once interviews start | 2 full-loop mocks a week, 10 applications a week, offers |

Sunday every week: flashcards, rebuild one piece from scratch, a mock interview on that week's topics, cheat-sheet update (plus 30 min Google Skills in Phase 1).

## Resources

- Padho with Pratyush AI Engineer course: 44 episodes (37 core over 8 course weeks plus 7 bonus on interviews and resume). Syllabus
- Google Skills: Develop Agents with ADK, ending with the Engineer AI Agents with ADK badge lab.
- Padho with Pratyush DSA Patterns 2025: 127 videos, about 68 h 40 m, watched at 1.5x.
- Backend checklist: roadmap.sh backend. System design: System Design Primer.

## Week topics

AI episode numbers follow the syllabus.

| Week | Topics |
|---|---|
| 1 | LLM fundamentals, APIs, streaming, Pydantic structured output, model cost, prompt engineering (episodes 1.1–2.4); capstones: multi-provider chatbot, extraction pipeline |
| 2 | RAG foundations, advanced RAG and evaluation (3.1–4.5); capstones: Document Q&A v1 and v2 |
| 3 | Function calling, ReAct, LangGraph, memory, MCP, multi-agent (5.1–6.4); capstones: research agent, multi-agent MCP workflow |
| 4 | Observability, LLM-as-judge, guardrails, cost, FastAPI, Docker, fine-tuning intro (7.1–8.5) |
| 5 | Interview prep and resume (9.1–10.3); polish one capstone; Phase 1 review |
| 6 | Time complexity, hashmaps, two pointers; REST and FastAPI; estimates |
| 7 | Sliding window, prefix sum; SQL schemas; load balancing, CDN |
| 8 | Fast and slow pointers, list reversal; indexes, transactions; replication, sharding |
| 9 | Kadane, merge intervals; auth (sessions, JWT, OAuth2); caching |
| 10 | Stack; Redis; CAP, consistency |
| 11 | Binary search; queues and workers; event-driven design |
| 12 | Heap; concurrency and asyncio; API design, rate limiter |
| 13 | Backtracking, greedy, bit manipulation; Docker; unique ID, URL shortener |
| 14 | Trees; testing, CI/CD; key-value store |
| 15 | Graphs part 1 (BFS, DFS, cycles, topological sort); NoSQL; news feed |
| 16 | Graphs part 2 (Dijkstra, Bellman-Ford, Prim, Word Ladder); logging, API security; chat system |
| 17 | Dynamic programming; start a mini REST API (Postgres and Redis); a design on paper |
| 18 | Union-Find, tries, mediums; API gateway; project spec |
| 19 | Tree and graph mediums; video streaming; core API |
| 20 | DP mediums; ride matching and geo search; Redis cache, rate limiting |
| 21 | Hard problems; payments and idempotency; async worker; resume polish |
| 22 | Timed contest; autocomplete; Docker, CI, deploy; start applying |
| 23 | Gap-list drills; distributed cache, consistent hashing; tests, metrics, README |
| 24 | Mixed mediums, timed; collaborative editor; load test |
| 25 | Mixed mediums and hards; redo 3 designs; 10-minute project walk-through |
| 26 | 3 timed mocks; mock design interview; behavioural round; month-6 checkpoint |
| 27–34 | Full-loop mocks, applications, company prep, interviews |

## Revision rules

- Day-1 review is the daily recall; Sunday reviews cover days 3 and 7; days 21 and 45 mean re-solve or redraw from a blank page.
- On the first Sunday of each month, run a cumulative review: 5 random older topics plus a Python rebuild of a small RAG pipeline and agent.
- A missed card goes back to 1 day. A missed study day never doubles up; it moves to the next free slot.

## Checkpoints

- 3 Jan: capstones and badge lab.
- 28 Mar: about 100 problems, 8 designs, mini API started.
- 30 May: about 220 problems, 15 designs, deployed service, applications out.
- 25 Jul: offers.

## Guitar

No plan exists yet. Create a Guitar track with Rhythm and Lead sub-tracks, ask for level and goals, and let the Guitar coach propose the first 4-week plan.

# Appendix B: interviewer agent spec

The interviewer runs a realistic mock interview on topics just studied, so interview skill grows alongside knowledge instead of being crammed at the end. Already used as a Claude skill; port its behaviour into the app.

Setup: pick a week or topic (the agent expands a week number using the plan), a round type, and optionally the gap list. For full-loop rounds it asks for the target company and role and imitates that company's style, without claiming to know its real questions.

## Behaviour

- A friendly but rigorous senior engineer.
- One question at a time, short messages (often on a phone).
- Two-thirds of the questions come from the chosen week and one-third revisit topics from about 3 and 6 weeks earlier.
- Think aloud; it probes why, scale, trade-offs and tests.
- No praise by default; it says plainly when an answer is wrong and allows a retry.
- Hints come as a ladder (nudge, hint, partial approach, answer), and how far up was reached is recorded.
- It never claims to run code. A sandboxed Java and Python runner can be a later, separately secured feature.

| Round | Length | Format |
|---|---|---|
| Concept | 10–15 min | Explain, compare, what breaks at scale |
| DSA | 30–40 min | One problem in Java: clarify, brute force, optimise, code, complexity, edge cases, dry run, follow-up variant |
| System design | 40 min | Requirements, estimates, API, data model, architecture, deep dive, failure modes |
| AI and agentic | 20–30 min | RAG, agents, MCP, evals, guardrails, cost; Python sketches |
| Behavioural | 15 min | Situation, action, result stories, probing own contribution |
| Full loop | 90+ min | DSA, design, behavioural and a project walk-through in one sitting |

## Wrap-up, always

1. Scorecard: 1–5 for correctness, problem-solving and structure, communication, depth and trade-offs, and hint handling, each with one line of evidence, plus an honest pass, borderline or fail signal.
2. The three biggest gaps, each with where to relearn it (course episode or pattern videos).
3. A model answer outline for each missed question.
4. Three to five flashcards, created directly in the Revision module.
5. Next review dates at +1, +3, +7, +21 and +45 days.

In the app, store every session and round, link gaps to topics and cards, and feed scores into the mock interview trend and the skill radar.
