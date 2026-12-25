/** Turns a stored media path (S3 URL, proxy path, JSON {front,back}) into a URL the browser can load. */
export const getMediaUrl = (input: unknown): string => {
  if (!input) return "";
  let path: unknown = input;

  if (typeof path === "string" && path.startsWith("{")) {
    try {
      path = JSON.parse(path);
    } catch {
      // ignore
    }
  }

  if (typeof path === "object" && path !== null) {
    const o = path as { url?: string; front?: string; back?: string };
    path = o.url || o.front || o.back || "";
  }

  if (typeof path !== "string" || !path) return "";

  const baseUrl = import.meta.env.VITE_MEDIA_URL || import.meta.env.VITE_BACKEND_URL || "http://localhost:5006";
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;

  if (path.includes("localhost:")) {
    try {
      const urlObj = new URL(path);
      return `${normalizedBase}${urlObj.pathname}${urlObj.search}`;
    } catch {
      // ignore
    }
  }

  if (path.includes("/api/media/proxy")) {
    if (path.startsWith("http")) return path;
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    return `${normalizedBase}${normalizedPath}`;
  }

  if (path.includes("amazonaws.com")) {
    return `${normalizedBase}/api/media/proxy?url=${encodeURIComponent(path)}`;
  }

  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("data:"))
    return path;

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
};
