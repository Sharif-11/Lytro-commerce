import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AddonOffer } from '../billing/model';
import { failureOf, useHub } from '../hub/hub-context';
import type { LimitSheet, OverLimitYes } from './model';
import { OverQuotaApi } from './over-quota-api';
import {
  addonLine,
  balanceAfterShort,
  limitSheetOf,
  ownerOnly,
  ownerOnlyOf,
  ownerOnlyView,
  sheetViewOf,
  trialLimitOf,
  trialSheetOf,
} from './rules';
import { LimitSheetModal, OwnerOnlySheet, TrialLimitSheet } from './ui';

/** Where a limit's sheet sends the seller: the plans, the wallet's top-up, the add-ons. */
export interface LimitGo {
  plans: () => void;
  topUp: () => void;
  addons: () => void;
}

/** The three places, from a navigator (a screen's, or the shop's container from outside one). */
export function limitGoOf(navigation: { navigate: (...args: never[]) => void }): LimitGo {
  const go = navigation.navigate as unknown as (name: string, params?: object) => void;
  return {
    plans: () => {
      go('Plans');
    },
    topUp: () => {
      go('Tabs', { screen: 'money', params: { topUp: true, at: Date.now() } });
    },
    addons: () => {
      go('Addons');
    },
  };
}

export interface LimitAskOptions {
  /** OQ-P4: a product being changed (the storage line alone, "… দিয়ে সেভ করুন"). */
  edit?: boolean;
  /** Who-may-pay's sheet when staff without billing are refused: what was being added. */
  owner?: LimitSheet['kind'];
  /** The plan's products, for OQ-P3's title when it is known. */
  products?: number | null;
}

export interface LimitAsk {
  /**
   * Runs a save; past a plan's limit, the limit's sheet asks, and its credits button runs it again with the seller's
   * yes (the credits it showed). Resolves with what the save answered, or null when the seller went another way (the
   * sheet closed, upgrade, top up, the add-ons); any other refusal rejects as before.
   */
  run: <T>(
    save: (yes?: OverLimitYes) => Promise<T>,
    options?: LimitAskOptions,
  ) => Promise<T | null>;
  /** The sheets, drawn where the screen draws its own. */
  element: React.JSX.Element;
}

type Asking =
  | { kind: 'sheet'; sheet: LimitSheet; edit: boolean }
  | { kind: 'owner'; title: string; sub: string }
  | { kind: 'trial'; title: string; sub: string | null };

/** The add-ons a sheet may offer (OQ-P5, OQ-S4), as their lines; none when the shop can't buy them. */
function addonLinesOf(offers: readonly AddonOffer[]): {
  products: string | null;
  storage: string | null;
} {
  const line = (key: 'products' | 'storage_mb'): string | null => {
    const offer = offers.find(
      (each) =>
        each.addon.kind === 'limit' &&
        each.addon.limitKey === key &&
        each.addon.unitSize !== null &&
        each.blockedBy !== 'AddonNotAvailable',
    );
    if (!offer || offer.addon.unitSize === null) return null;
    return addonLine(
      key === 'products' ? 'products' : 'storage',
      offer.addon.unitSize,
      offer.addon.price,
    );
  };
  return { products: line('products'), storage: line('storage_mb') };
}

/**
 * OVER-QUOTA-ORDERS-DESIGN §3a, OQ-P1…OQ-P9, OQ-S4, decision 22: every way of adding past a plan's limit reaches the
 * same sheet -- the product form, the camera's, a duplicate, a combo, a staff member, an upload outside a product. The
 * save is never refused for the limit alone: the sheet shows the final credits, and its button sends the same save
 * with the seller's yes. 409 (the charge grew) shows the new figures; short at the charge, the top-up leads.
 */
export function useLimitAsk(go: LimitGo): LimitAsk {
  const hub = useHub();
  const [asking, setAsking] = useState<Asking | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [addons, setAddons] = useState<{ products: string | null; storage: string | null }>({
    products: null,
    storage: null,
  });
  // OQ-S4: the storage sheet's ask-once switch, as the shop has it.
  const [askOnce, setAskOnce] = useState<boolean | null>(null);
  const overQuota = useMemo(() => new OverQuotaApi(hub.client), [hub.client]);
  const pending = useRef<{
    save: (yes?: OverLimitYes) => Promise<unknown>;
    done: (value: unknown) => void;
  } | null>(null);

  const finish = useCallback((value: unknown) => {
    const was = pending.current;
    pending.current = null;
    setAsking(null);
    setFailure(null);
    was?.done(value);
  }, []);

  // A screen that leaves with a sheet still asking answers its save with nothing.
  useEffect(
    () => () => {
      pending.current?.done(null);
      pending.current = null;
    },
    [],
  );

  const run = useCallback(
    <T,>(save: (yes?: OverLimitYes) => Promise<T>, options: LimitAskOptions = {}) =>
      save().catch((error: unknown): Promise<T | null> | null => {
        // OQ-P5, OQ-S4, OQ-ST3: a trial takes a plan (staff too): its sheet asks until it closes or goes to the plans.
        const trial = trialLimitOf(error);
        if (trial) {
          return new Promise<T | null>((resolve) => {
            pending.current?.done(null);
            pending.current = { save, done: resolve as (value: unknown) => void };
            setFailure(null);
            setAsking({ kind: 'trial', ...trialSheetOf(trial) });
          });
        }
        const sheet = limitSheetOf(error);
        if (sheet) {
          return new Promise<T | null>((resolve) => {
            pending.current?.done(null);
            pending.current = { save, done: resolve as (value: unknown) => void };
            setFailure(null);
            setAsking({ kind: 'sheet', sheet, edit: options.edit === true });
            if (sheet.kind !== 'seat')
              void hub.billing
                .addons()
                .then((offers) => {
                  setAddons(addonLinesOf(offers));
                })
                .catch(() => undefined);
            if (sheet.kind === 'storage')
              void overQuota
                .summary()
                .then((view) => {
                  setAskOnce(view.autoPayStorage);
                })
                .catch(() => undefined);
          });
        }
        if (ownerOnly(error) && options.owner) {
          // The refusal names its limit (`details.limit`) and, for a product, the plan's products (OQ-P3's "10টা");
          // a server that names none falls back to what was being added.
          const named = ownerOnlyOf(error);
          setAsking({
            kind: 'owner',
            ...ownerOnlyView(
              named?.kind ?? options.owner,
              named?.products ?? options.products ?? null,
            ),
          });
          return null;
        }
        throw error;
      }),
    [hub.billing, overQuota],
  );

  const use = (): void => {
    const was = pending.current;
    if (!was || asking?.kind !== 'sheet') return;
    const now = asking;
    setBusy(true);
    setFailure(null);
    was
      .save({ credits: now.sheet.total })
      .then((value) => {
        finish(value);
      })
      .catch((error: unknown) => {
        const next = limitSheetOf(error);
        if (next) {
          setAsking({ ...now, sheet: next });
          return;
        }
        const left = balanceAfterShort(error);
        if (left !== null) {
          setAsking({ ...now, sheet: { ...now.sheet, balance: left } });
          return;
        }
        setFailure(failureOf(error).text);
      })
      .finally(() => {
        setBusy(false);
      });
  };
  const away = (to: () => void): void => {
    finish(null);
    to();
  };

  const element = (
    <>
      <LimitSheetModal
        open={asking?.kind === 'sheet'}
        view={asking?.kind === 'sheet' ? sheetViewOf(asking.sheet, asking.edit) : null}
        busy={busy}
        failure={failure}
        addons={addons}
        askOnce={
          askOnce === null
            ? null
            : {
                on: askOnce,
                onChange: (on) => {
                  setAskOnce(on);
                  void overQuota
                    .settings({ autoPayStorage: on })
                    .then((view) => {
                      setAskOnce(view.autoPayStorage);
                    })
                    .catch((error: unknown) => {
                      setAskOnce(!on);
                      setFailure(failureOf(error).text);
                    });
                },
              }
        }
        onUse={use}
        onUpgrade={() => {
          away(go.plans);
        }}
        onTopUp={() => {
          away(go.topUp);
        }}
        onAddons={() => {
          away(go.addons);
        }}
        onClose={() => {
          finish(null);
        }}
      />
      <TrialLimitSheet
        open={asking?.kind === 'trial'}
        title={asking?.kind === 'trial' ? asking.title : ''}
        sub={asking?.kind === 'trial' ? asking.sub : null}
        onPlan={() => {
          away(go.plans);
        }}
        onClose={() => {
          finish(null);
        }}
      />
      <OwnerOnlySheet
        open={asking?.kind === 'owner'}
        title={asking?.kind === 'owner' ? asking.title : ''}
        sub={asking?.kind === 'owner' ? asking.sub : ''}
        onClose={() => {
          setAsking(null);
        }}
      />
    </>
  );
  return { run, element };
}

/** What closes the sheets each screen has open over an upload (useCloseOnLeave). */
const leaving = new Set<() => void>();

/**
 * A screen whose sheets upload pictures (a category's, a swatch's, a size chart): its sheets close when the storage
 * sheet sends the seller to the plans, the top-up or the add-ons, so none stays over the next screen.
 */
export function useCloseOnLeave(close: () => void): void {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    const each = (): void => {
      latest.current();
    };
    leaving.add(each);
    return () => {
      leaving.delete(each);
    };
  }, []);
}

/** The storage's asker for uploads outside a product (OQ-S4), set by the shop's host while it is up. */
type StorageAsker = <T>(save: (yes?: OverLimitYes) => Promise<T>) => Promise<T | null>;
let storageAsker: StorageAsker | null = null;

/** The host's asker, or none (the preview, a test): the upload is then refused as before. */
export function askStorage(): StorageAsker | null {
  return storageAsker;
}

/**
 * OQ-S1, OQ-S4: one host for every upload outside a product (a category's picture, a swatch, a size chart, the logo),
 * drawn once over the shop's screens: past the plan's storage the upload asks here, whatever screen started it.
 */
export function StorageAskHost(props: { go: LimitGo }): React.JSX.Element {
  // A sheet a screen has open over the upload (a category's, a swatch's) closes before the way leaves for another screen.
  const leave =
    (to: () => void): (() => void) =>
    () => {
      for (const close of leaving) close();
      to();
    };
  const ask = useLimitAsk({
    plans: leave(props.go.plans),
    topUp: leave(props.go.topUp),
    addons: leave(props.go.addons),
  });
  const { run } = ask;
  useEffect(() => {
    storageAsker = (save) => run(save, { owner: 'storage' });
    return () => {
      storageAsker = null;
    };
  }, [run]);
  return ask.element;
}
