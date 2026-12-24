export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";
export const TENANT_ID = process.env.NEXT_PUBLIC_TENANT_ID ?? "demo-gym";

function reportApiError(message: string) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("api-error", { detail: message }));
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  try {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        "x-tenant-id": TENANT_ID,
        ...options.headers,
      },
    });
    if (!response.ok) {
      const error = await response.text();
      reportApiError(error || `Request failed (${response.status})`);
      throw new Error(error || `Request failed (${response.status})`);
    }
    return response.json() as Promise<T>;
  } catch (reason) {
    if (reason instanceof TypeError) {
      reportApiError("Unable to reach the server. Check your connection and try again.");
    }
    throw reason;
  }
}
