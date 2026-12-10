/** GET /listener/devices' phone (the web's ListenerPhone, LSN-02, LSN-20). */
export interface ListenerPhone {
  id: string;
  name: string;
  model: string | null;
  appVersion: string | null;
  pairedAt: string;
  lastSeenAt: string | null;
  /** Seen within the offline window, 30 minutes (LSN-03). */
  online: boolean;
  status: 'active' | 'revoked';
  revokedAt: string | null;
  revokeReason: 'owner' | 'operator' | 'flags' | 'installation_blocked' | 'device' | null;
  flags: number;
  uploadsToday: number;
}

/** GET /listener/devices: the phones, how many are paired, and the plan's limit (null for none). */
export interface ListenerPhones {
  devices: ListenerPhone[];
  active: number;
  limit: number | null;
}

/** POST /listener/pairing-codes: shown once, open 10 minutes (LSN-01). */
export interface PairingCode {
  code: string;
  expiresAt: string;
}

/** GET /listener/app (§7.44): the app's current release, or null when there's nothing to download now. */
export interface ListenerApp {
  release: { version: string; url: string; bytes: number } | null;
}
