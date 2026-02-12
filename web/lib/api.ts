export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api";

export function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

export function showToast(message: string, type: "success" | "error") {
  if (typeof window !== "undefined" && (window as any).pushToast) {
    (window as any).pushToast(message, type);
  }
}

export async function apiFetch<T>(path: string, options: RequestInit & { silent?: boolean } = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(options.headers || {});
  headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);


  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch (err) {
    const msg = "API unreachable. Ensure the backend is running.";
    if (!options.silent) showToast(msg, "error");
    throw new Error(msg);
  }

  if (res.status === 401 && typeof window !== "undefined") {
    localStorage.removeItem("token");
    window.location.href = "/login";
    throw new Error("Unauthorized");
  }
  if (!res.ok) {
    const raw = await res.json().catch(() => ({}));
    const message = raw.message || (res.status === 401 ? "Invalid email or password" : "Request failed");
    if (!options.silent) showToast(message, "error");
    const err: any = new Error(message);
    err.status = res.status;
    err.errors = raw.errors;
    throw err;
  }
  return res.json();
}
