export type Strategy = "network-only" | "network-first" | "cache-first" | "navigation";

export const API_CACHE_NAME = "pgt-api";

export const API_READ_PATTERN = /^\/api\/(today|tasks|plan|revision\/due|tracks|insights\/summary)$/;

export const strategyFor = (url: URL, method: string): Strategy => {
  if (method !== "GET" || url.origin !== location.origin) return "network-only";
  const { pathname } = url;
  if (pathname.startsWith("/assets/")) return "cache-first";
  if (pathname === "/api" || pathname.startsWith("/api/")) return API_READ_PATTERN.test(pathname) ? "network-first" : "network-only";
  if (pathname === "/sw.js" || /\.[^/]+$/.test(pathname)) return "network-only";
  return "navigation";
};
