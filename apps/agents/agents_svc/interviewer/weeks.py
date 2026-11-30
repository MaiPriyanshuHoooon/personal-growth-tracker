_TABLE = {
    1: "LLM fundamentals, APIs, streaming, Pydantic structured output, model cost, prompt "
    "engineering (episodes 1.1–2.4); capstones: multi-provider chatbot, extraction pipeline",
    2: "RAG foundations, advanced RAG and evaluation (3.1–4.5); capstones: Document Q&A v1 and v2",
    3: "Function calling, ReAct, LangGraph, memory, MCP, multi-agent (5.1–6.4); capstones: "
    "research agent, multi-agent MCP workflow",
    4: "Observability, LLM-as-judge, guardrails, cost, FastAPI, Docker, "
    "fine-tuning intro (7.1–8.5)",
    5: "Interview prep and resume (9.1–10.3); polish one capstone; Phase 1 review",
    6: "Time complexity, hashmaps, two pointers; REST and FastAPI; estimates",
    7: "Sliding window, prefix sum; SQL schemas; load balancing, CDN",
    8: "Fast and slow pointers, list reversal; indexes, transactions; replication, sharding",
    9: "Kadane, merge intervals; auth (sessions, JWT, OAuth2); caching",
    10: "Stack; Redis; CAP, consistency",
    11: "Binary search; queues and workers; event-driven design",
    12: "Heap; concurrency and asyncio; API design, rate limiter",
    13: "Backtracking, greedy, bit manipulation; Docker; unique ID, URL shortener",
    14: "Trees; testing, CI/CD; key-value store",
    15: "Graphs part 1 (BFS, DFS, cycles, topological sort); NoSQL; news feed",
    16: "Graphs part 2 (Dijkstra, Bellman-Ford, Prim, Word Ladder); logging, API security; "
    "chat system",
    17: "Dynamic programming; start a mini REST API (Postgres and Redis); a design on paper",
    18: "Union-Find, tries, mediums; API gateway; project spec",
    19: "Tree and graph mediums; video streaming; core API",
    20: "DP mediums; ride matching and geo search; Redis cache, rate limiting",
    21: "Hard problems; payments and idempotency; async worker; resume polish",
    22: "Timed contest; autocomplete; Docker, CI, deploy; start applying",
    23: "Gap-list drills; distributed cache, consistent hashing; tests, metrics, README",
    24: "Mixed mediums, timed; collaborative editor; load test",
    25: "Mixed mediums and hards; redo 3 designs; 10-minute project walk-through",
    26: "3 timed mocks; mock design interview; behavioural round; month-6 checkpoint",
    **{week: "Full-loop mocks, applications, company prep, interviews" for week in range(27, 35)},
}

WEEK_TOPICS: dict[int, tuple[str, ...]] = {
    week: tuple(part.strip() for part in text.split(";")) for week, text in _TABLE.items()
}
