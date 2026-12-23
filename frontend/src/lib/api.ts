export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";
export const TENANT_ID = process.env.NEXT_PUBLIC_TENANT_ID ?? "demo-gym";

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "x-tenant-id": TENANT_ID,
      ...options.headers,
    },
  });
  if (!response.ok) {
    throw new Error(await response.text());
  }
  return response.json() as Promise<T>;
}
