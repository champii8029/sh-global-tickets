const BASE_URL = (process.env.EXPO_PUBLIC_BACKEND_URL || "").replace(/\/$/, "");

class Api {
  token: string | null = null;
  setToken(t: string | null) {
    this.token = t;
  }
  async req<T = any>(path: string, opts: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(opts.headers as Record<string, string> | undefined),
    };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    const res = await fetch(`${BASE_URL}/api${path}`, { ...opts, headers });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const j = await res.json();
        detail = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail);
      } catch {
        /* ignore */
      }
      throw new Error(detail);
    }
    if (res.status === 204) return null as T;
    return (await res.json()) as T;
  }
  get<T = any>(p: string) {
    return this.req<T>(p);
  }
  post<T = any>(p: string, body: any) {
    return this.req<T>(p, { method: "POST", body: JSON.stringify(body) });
  }
  put<T = any>(p: string, body: any) {
    return this.req<T>(p, { method: "PUT", body: JSON.stringify(body) });
  }
  del<T = any>(p: string) {
    return this.req<T>(p, { method: "DELETE" });
  }
}

export const api = new Api();
