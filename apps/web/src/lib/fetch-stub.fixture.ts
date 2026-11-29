import { vi } from "vitest";

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export const problem = (status: number, title: string) =>
  new Response(JSON.stringify({ type: "about:blank", title, status }), {
    status,
    headers: { "content-type": "application/problem+json" },
  });

export const never = () => new Promise<Response>(() => undefined);

type Handler = (body: unknown) => Response | Promise<Response>;

export const requestOf = (call: unknown[]) => {
  const [input, init = {}] = call as [RequestInfo | URL, RequestInit | undefined];
  return {
    url: String(input),
    method: (init.method ?? "GET").toUpperCase(),
    credentials: init.credentials,
    contentType: new Headers(init.headers).get("content-type"),
    body: typeof init.body === "string" ? (JSON.parse(init.body) as unknown) : undefined,
  };
};

export const stubFetch = (routes: Record<string, Handler>) => {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const { url, method, body } = requestOf([input, init]);
    const handler = routes[`${method} ${url}`];
    return handler ? handler(body) : problem(404, "Not Found");
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

export const callsTo = (fetchMock: ReturnType<typeof stubFetch>, method: string, url: string) =>
  fetchMock.mock.calls.map(requestOf).filter((r) => r.method === method && r.url === url);

export const user = { id: "user-1", name: "Priya", email: "priya@example.com" };
export const sessionBody = { session: { id: "s-1", userId: user.id }, user };

export const trackJson = (overrides: Record<string, unknown> = {}) => ({
  id: "11111111-1111-4111-8111-111111111111",
  name: "DSA",
  template: "course",
  color: "spruce",
  parentId: null,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  ...overrides,
});
