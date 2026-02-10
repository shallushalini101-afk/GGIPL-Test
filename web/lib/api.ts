export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api";

export function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(options.headers || {});
  headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  if (typeof window !== "undefined" && (path.includes("/auth/login") || path.includes("/auth/register"))) {
    // Debug log for auth calls
    // eslint-disable-next-line no-console
    console.log("[apiFetch] auth request", {
      url: `${API_BASE_URL}${path}`,
      method: options.method || "GET",
      hasToken: Boolean(token),
    });
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch (err) {
    throw new Error("API unreachable. Ensure the backend is running and API_BASE_URL is correct.");
  }

  if (typeof window !== "undefined" && (path.includes("/auth/login") || path.includes("/auth/register"))) {
    // eslint-disable-next-line no-console
    console.log("[apiFetch] auth response", {
      url: `${API_BASE_URL}${path}`,
      status: res.status,
      ok: res.ok,
    });
  }
  if (res.status === 401 && typeof window !== "undefined") {
    localStorage.removeItem("token");
    window.location.href = "/login";
    throw new Error("Unauthorized");
  }
  if (!res.ok) {
    const msg = await res.json().catch(() => ({}));
    const err: any = new Error(msg.message || "Request failed");
    err.status = res.status;
    err.errors = msg.errors;
    throw err;
  }
  return res.json();
}
