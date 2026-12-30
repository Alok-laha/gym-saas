export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "https://gym-saas-backend.cloud.run";

function reportApiError(message: string) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("api-error", { detail: message }));
  }
}

export async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  try {
    const request = () => fetch(`${API_URL}${path}`, {
      ...options,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
    });
    let response = await request();
    const publicAuthEndpoint = ["/auth/register", "/auth/login", "/auth/verify-otp", "/auth/refresh", "/auth/logout"].includes(path);
    if (response.status === 401 && !publicAuthEndpoint) {
      const refreshed = await fetch(`${API_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });
      if (refreshed.ok) response = await request();
      else if (typeof window !== "undefined") window.dispatchEvent(new Event("auth-expired"));
    }
    return response;
  } catch (reason) {
    if (reason instanceof TypeError) {
      reportApiError("Unable to reach the server. Check your connection and try again.");
    }
    throw reason;
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await apiFetch(path, options);
  if (!response.ok) {
    const error = await response.text();
    let message = error || `Request failed (${response.status})`;
    try {
      const parsed = JSON.parse(error) as { message?: string | string[] };
      message = Array.isArray(parsed.message) ? parsed.message.join(", ") : parsed.message ?? message;
    } catch {
      message = error || `Request failed (${response.status})`;
    }
    if (!path.startsWith("/auth/")) reportApiError(message);
    throw new Error(message);
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
