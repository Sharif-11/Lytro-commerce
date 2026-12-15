// PLAY-RELEASE-PLAN §1.1 case 13: lytro.app/delete-account's calls to the backend. The marketing host forwards no /api
// (docs/DEPLOYMENT.md §5), so the page's server actions call the server inside the deployment with the trusted-edge
// secret, passing the visitor's address on so the code limits count them, not the site. Never runs in a browser.

/** A step's answer: its data, or the backend's message for the visitor (already in their language). */
export type DeletionAnswer<T> = { ok: true; data: T } | { ok: false; message: string | null };

interface Envelope<T> {
  success: boolean;
  data: T;
  message?: string;
  errors?: { message?: string }[];
}

export class DeletionApi {
  constructor(
    private readonly baseUrl: string,
    private readonly edgeSecret: string | undefined,
    /** The visitor's address headers as the edge set them (X-Forwarded-For, CF-Connecting-IP). */
    private readonly clientHeaders: Record<string, string>,
    private readonly language: 'bn' | 'en' = 'bn',
  ) {}

  async post<T>(path: string, body: unknown): Promise<DeletionAnswer<T>> {
    try {
      const headers: Record<string, string> = {
        accept: 'application/json',
        'content-type': 'application/json',
        'accept-language': this.language,
      };
      if (this.edgeSecret) headers['x-lytronix-edge-secret'] = this.edgeSecret;
      Object.assign(headers, this.clientHeaders);
      const response = await fetch(`${this.baseUrl}/api/v1${path}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000),
      });
      const envelope = (await response.json()) as Envelope<T>;
      if (response.ok && envelope.success) return { ok: true, data: envelope.data };
      return { ok: false, message: envelope.errors?.[0]?.message ?? envelope.message ?? null };
    } catch {
      return { ok: false, message: null };
    }
  }
}
