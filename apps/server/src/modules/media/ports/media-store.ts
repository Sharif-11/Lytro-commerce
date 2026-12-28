import type { Transaction } from '@lytronix/db';
import type { MediaKind, MediaPurpose, PlanLimits } from '@lytronix/validators';
import type {
  MediaObjectRecord,
  MediaOutcome,
  MediaReconciliation,
  MediaRecord,
  MediaUsedBy,
  MediaUses,
  NewMedia,
  NewMediaObject,
} from '../types/media';

/** MED-03, MED-04, STO-01, TEN-16: a shop's media rows, their stored files, where they are attached, and its logo. */
export interface MediaStore {
  run<T>(work: (tx: Transaction) => Promise<T>): Promise<T>;
  insertMedia(tx: Transaction, tenantId: string, row: NewMedia): Promise<MediaRecord>;
  findMedia(tx: Transaction, tenantId: string, id: string): Promise<MediaRecord | null>;
  lockMedia(tx: Transaction, tenantId: string, id: string): Promise<MediaRecord | null>;
  markProcessing(tx: Transaction, tenantId: string, id: string): Promise<boolean>;
  finish(tx: Transaction, tenantId: string, id: string, outcome: MediaOutcome): Promise<void>;
  insertObjects(tx: Transaction, tenantId: string, rows: NewMediaObject[]): Promise<void>;
  listObjects(tx: Transaction, tenantId: string, mediaIds: string[]): Promise<MediaObjectRecord[]>;
  storedBytes(tx: Transaction, tenantId: string): Promise<number>;
  /** STO-03: one writer at a time weighs the shop's storage against its limit. */
  lockStorage(tx: Transaction, tenantId: string): Promise<void>;
  /** PLN-11: the shop's plan snapshot and its overrides, for its storage limit. */
  /** PLN-11, PLN-13: what the shop's storage is judged by: its snapshot, overrides and active add-ons. */
  planLimits(
    tx: Transaction,
    tenantId: string,
  ): Promise<{
    snapshot: PlanLimits | null;
    overrides: { limitKey: string; value: unknown }[];
    addons: { limitKey: string; units: number }[];
    /** OQ-S4: the shop pays for uploads past its storage without being asked. */
    autoPayStorage: boolean;
    /** §3a: the shop is on its trial, which is offered a plan past its storage, never credits. */
    trial: boolean;
  }>;
  /** OQ-D9: the ready media, the most stored bytes first. */
  biggest(tx: Transaction, tenantId: string, limit: number): Promise<MediaRecord[]>;
  listReady(
    tx: Transaction,
    tenantId: string,
    filter: { kind: MediaKind | null; offset: number; limit: number },
  ): Promise<{ rows: MediaRecord[]; total: number }>;
  usesOf(tx: Transaction, tenantId: string, id: string): Promise<MediaUses>;
  /** OQ-D9: what the item shows on, by name; null for none. */
  usedByOf(tx: Transaction, tenantId: string, id: string): Promise<MediaUsedBy | null>;
  /** Deletes the item; the keys of its stored files, for the deletion job. */
  deleteMedia(tx: Transaction, tenantId: string, id: string): Promise<string[]>;
  targetExists(
    tx: Transaction,
    tenantId: string,
    target: { kind: 'product' | 'category' | 'option'; id: string },
  ): Promise<boolean>;
  shopLogo(tx: Transaction, tenantId: string): Promise<string | null>;
  /** TEN-16: sets the logo; a media id that is not a ready image of the shop's is refused as MediaNotAttachable. */
  setShopLogo(tx: Transaction, tenantId: string, mediaId: string | null): Promise<void>;
  /** SB-5: the shop's icon -- its own, else the one its brand identity held before 0143 -- or null for none. */
  shopIcon(tx: Transaction, tenantId: string): Promise<string | null>;
  /**
   * SB-5: sets the icon, and a saved brand identity's with it, so every surface shows one icon; a media id that is not
   * a ready image of the shop's is refused as MediaNotAttachable.
   */
  setShopIcon(tx: Transaction, tenantId: string, mediaId: string | null): Promise<void>;
  deleteAllForTenant(tx: Transaction, tenantId: string): Promise<void>;

  /** MED-04: every shop not yet deleted, for the nightly run. */
  listShopIds(): Promise<string[]>;
  /** MED-04: uploads started before this time and never finished; their rows go. How many. */
  deleteAbandoned(tx: Transaction, tenantId: string, before: Date): Promise<number>;
  /** MED-04: items started before this time and still processing are refused for this reason; which ones. */
  failStuck(
    tx: Transaction,
    tenantId: string,
    before: Date,
    failure: string,
  ): Promise<{ id: string; kind: MediaKind; purpose: MediaPurpose }[]>;
  /** MED-04: every file the shop's rows record. */
  listRecordedFiles(tx: Transaction, tenantId: string): Promise<{ key: string; bytes: number }[]>;
  insertReconciliation(tx: Transaction, row: MediaReconciliation): Promise<void>;
}
