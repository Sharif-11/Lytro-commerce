import * as SecureStore from 'expo-secure-store';
import { draftOf, draftParts, type CountDraft } from './rules';

/**
 * G-39's running count: the count being made, kept on the phone in parts (SecureStore keeps short values) until it is
 * saved or dropped, one per shop. The server keeps no unsaved count; the web's new check lives only on its page.
 */
const key = (slug: string, part: number | 'n'): string =>
  `lytro.count.${slug.replace(/[^A-Za-z0-9._-]/g, '_')}.${String(part)}`;

export async function readDraft(slug: string): Promise<CountDraft | null> {
  const n = Number(await SecureStore.getItemAsync(key(slug, 'n')));
  if (!Number.isInteger(n) || n <= 0) return null;
  const parts = await Promise.all(
    Array.from({ length: n }, (_, index) => SecureStore.getItemAsync(key(slug, index))),
  );
  return draftOf(parts);
}

export async function writeDraft(slug: string, draft: CountDraft): Promise<void> {
  const parts = draftParts(draft);
  const before = Number(await SecureStore.getItemAsync(key(slug, 'n'))) || 0;
  await Promise.all(parts.map((part, index) => SecureStore.setItemAsync(key(slug, index), part)));
  await SecureStore.setItemAsync(key(slug, 'n'), String(parts.length));
  for (let index = parts.length; index < before; index += 1)
    await SecureStore.deleteItemAsync(key(slug, index));
}

export async function dropDraft(slug: string): Promise<void> {
  const before = Number(await SecureStore.getItemAsync(key(slug, 'n'))) || 0;
  await SecureStore.deleteItemAsync(key(slug, 'n'));
  for (let index = 0; index < before; index += 1)
    await SecureStore.deleteItemAsync(key(slug, index));
}
