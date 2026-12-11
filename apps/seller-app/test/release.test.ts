import { describe, expect, it } from 'vitest';
import { newestAppUrl, PLAY_PAGE } from '../src/lib/app-download';

const BASE = 'https://download.lytro.app/seller';
const SHA = 'a'.repeat(64);

function answering(status: number, body: unknown) {
  const asked: string[] = [];
  const fetcher = (url: string) => {
    asked.push(url);
    return Promise.resolve({ ok: status === 200, json: () => Promise.resolve(body) });
  };
  return { asked, fetcher };
}

describe("the Update screen's link (SA-16, SA-33)", () => {
  it('opens the newest APK that latest.json beside it names', async () => {
    const host = answering(200, {
      version: '1.0.1',
      file: 'lytro-1.0.1.apk',
      sha256: SHA,
      bytes: 1000,
    });
    expect(await newestAppUrl(`${BASE}/`, host.fetcher)).toBe(`${BASE}/lytro-1.0.1.apk`);
    expect(host.asked).toEqual([`${BASE}/latest.json`]);
  });

  it('keeps the file on the downloads host, whatever the JSON holds', async () => {
    const host = answering(200, {
      version: '1.0.1',
      file: 'https://elsewhere.example/x.apk',
      sha256: SHA,
      bytes: 1,
    });
    expect(await newestAppUrl(BASE, host.fetcher)).toBe(PLAY_PAGE);
  });

  it("opens Play's page when latest.json is missing or can't be read", async () => {
    expect(await newestAppUrl(BASE, answering(404, null).fetcher)).toBe(PLAY_PAGE);
    expect(await newestAppUrl(BASE, () => Promise.reject(new Error('offline')))).toBe(PLAY_PAGE);
  });
});

describe("the release's permissions (the owner's fixes, item 20)", () => {
  it('blocks "draw over other apps", biometrics and reading shared storage, and asks only for notifications', async () => {
    const { default: config, BLOCKED_PERMISSIONS } = await import('../app.config');
    const blocked = config.android?.blockedPermissions ?? [];
    for (const permission of [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
      'android.permission.READ_EXTERNAL_STORAGE',
    ]) {
      expect(blocked).toContain(permission);
    }
    expect(blocked).toEqual([...BLOCKED_PERMISSIONS]);
    expect(config.android?.permissions).toEqual(['POST_NOTIFICATIONS']);
  });
});
