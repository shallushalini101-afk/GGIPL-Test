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

    // Extract clean user-friendly error message
    let message = "Request failed";

    if (res.status === 401) {
      message = "Invalid email or password";
    } else if (raw.message && typeof raw.message === "string") {
      // If backend provides a clean message, use it
      message = raw.message;
    } else if (res.status === 400) {
      message = "Invalid input. Please check your data and try again.";
    } else if (res.status === 403) {
      message = "You don't have permission to perform this action.";
    } else if (res.status === 404) {
      message = "Resource not found.";
    } else if (res.status === 409) {
      message = "This record already exists or conflicts with existing data.";
    } else if (res.status >= 500) {
      message = "Server error. Please try again later.";
    }

    // Only show toast for user-facing errors
    if (!options.silent) {
      showToast(message, "error");
    }

    // Create error object with details for programmatic handling
    const err: any = new Error(message);
    err.status = res.status;
    err.errors = raw.errors; // Keep validation errors for form handling
    err.rawMessage = raw.message; // Keep raw message for debugging
    throw err;
  }
  return res.json();
}
