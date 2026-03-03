export const API_BASE_URL = "/api";

let accessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getToken() {
  return accessToken;
}

export function showToast(message: string, type: "success" | "error") {
  if (typeof window !== "undefined" && (window as any).pushToast) {
    (window as any).pushToast(message, type);
  }
}

async function performRefresh(): Promise<string | null> {
  if (typeof window !== "undefined" && window.location.pathname === "/login") {
    refreshPromise = null;
    return null;
  }

  try {
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
    });
    if (!res.ok) throw new Error("Refresh failed");
    const data = await res.json();
    accessToken = data.accessToken;
    return data.accessToken;
  } catch (err) {
    accessToken = null;
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("ggipl:session-expired"));
    }
    return null;
  } finally {
    refreshPromise = null;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { silent?: boolean; skipAutoRefresh?: boolean } = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set("Content-Type", "application/json");

  let token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const fetchOptions: RequestInit = {
    ...options,
    headers,
    credentials: "include",
  };

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, fetchOptions);
  } catch (err) {
    const msg = "API unreachable. Ensure the backend is running.";
    if (!options.silent) showToast(msg, "error");
    throw new Error(msg);
  }

  // Handle 401 Unauthorized - Attempt Refresh
  if (res.status === 401 && !path.includes("/auth/refresh") && !path.includes("/auth/login")) {
    if (!refreshPromise) {
      refreshPromise = performRefresh();
    }

    const newToken = await refreshPromise;
    if (newToken) {
      // Retry original request
      const retryHeaders = new Headers(options.headers || {});
      retryHeaders.set("Content-Type", "application/json");
      retryHeaders.set("Authorization", `Bearer ${newToken}`);

      const retryRes = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        headers: retryHeaders,
        credentials: "include",
      });

      if (retryRes.ok) {
        const retryData = await retryRes.json();
        const method = String(options.method || "GET").toUpperCase();
        const isMutation = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
        if (isMutation && !options.skipAutoRefresh && typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("ggipl:data-mutated"));
        }
        return retryData as T;
      }
      res = retryRes; // If still failing, fall through to error handling
    } else {
      throw new Error("Unauthorized");
    }
  }

  if (!res.ok) {
    const raw = await res.json().catch(() => ({}));

    // Extract clean user-friendly error message
    let message = "Request failed";

    if (res.status === 401) {
      message = "Invalid email or password";
    } else if (raw.message && typeof raw.message === "string") {
      message = raw.message;
    } else if (res.status === 400) {
      message = "Invalid input. Please check your data and try again.";
    } else if (res.status === 403) {
      message = "You don't have permission to perform this action.";
    } else if (res.status === 404) {
      message = "Resource not found.";
    } else if (res.status === 409) {
      message = "This record already exists.";
    } else if (res.status >= 500) {
      message = "Server error. Please try again later.";
    }

    if (!options.silent) {
      showToast(message, "error");
    }

    const err: any = new Error(message);
    err.status = res.status;
    err.rawMessage = raw.message;
    if (Array.isArray(raw.errors)) {
      err.errors = raw.errors;
    }
    err.raw = raw;
    throw err;
  }

  const data = await res.json();
  const method = String(options.method || "GET").toUpperCase();
  const isMutation = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
  if (isMutation && !options.skipAutoRefresh && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("ggipl:data-mutated"));
  }
  return data;
}
