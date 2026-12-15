'use server';

import { headers } from 'next/headers';
import { DeletionApi, type DeletionAnswer } from '@/lib/account-deletion/deletion-api';
import { SiteEnvironment } from '@/lib/env';
import { requestLanguage } from '@/lib/i18n/read-language';

/** PLAY-RELEASE-PLAN §1.1 case 13: lytro.app/delete-account's three steps, each a call to the backend. */
async function api(): Promise<DeletionApi> {
  const env = SiteEnvironment.current();
  const incoming = await headers();
  const client: Record<string, string> = {};
  for (const name of ['x-forwarded-for', 'cf-connecting-ip', 'x-real-ip']) {
    const value = incoming.get(name);
    if (value) client[name] = value;
  }
  const language = await requestLanguage.read();
  return new DeletionApi(env.serverUrl, env.edgeSecret, client, language);
}

export async function sendDeletionCode(phone: string): Promise<DeletionAnswer<unknown>> {
  return (await api()).post('/account-deletion/code', { phone });
}

export async function checkDeletionCode(
  phone: string,
  code: string,
): Promise<DeletionAnswer<unknown>> {
  return (await api()).post('/account-deletion/check', { phone, code });
}

export async function confirmDeletion(ticket: string): Promise<DeletionAnswer<unknown>> {
  return (await api()).post('/account-deletion/confirm', { ticket });
}
