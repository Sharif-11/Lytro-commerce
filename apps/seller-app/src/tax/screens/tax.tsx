import { ApiClientError } from '@lytronix/api-client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Opt } from '../../billing/ui';
import { failureOf, useHub, type Failure } from '../../hub/hub-context';
import { Dialog, DialogText, TextButton } from '../../hub/ui/dialog';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Field } from '../../hub/ui/field';
import { Btn, Icon, Sheet, SkeletonRows, T } from '../../hub/ui/kit';
import { may } from '../../sms/rules';
import { EFab, Group, Lead, Page, SetRow, Switch, Tag } from '../../settings/kit';
import { color } from '../../ui/theme';
import type { TaxClass, TaxClasses } from '../model';
import {
  changeOf,
  classRows,
  defaultName,
  madeClass,
  newClassReady,
  rateOf,
  rateProblem,
  rateText,
} from '../rules';
import { TaxApi } from '../tax-api';
import { tw } from '../words';

type Open = { kind: 'new' } | { kind: 'edit'; each: TaxClass } | { kind: 'default' } | null;

/** A save's failure: the server's own words for a field (name, rate), else the whole failure. */
function problemsOf(error: unknown): { fields: Record<string, string>; failure: Failure | null } {
  const fields = error instanceof ApiClientError ? error.fieldProblems() : {};
  return {
    fields,
    failure: fields.name || fields.rate ? null : failureOf(error),
  };
}

/**
 * Settings › Tax (F-17; the web's settings/tax, TAX-01): what a class does in one line, the classes with their rates and
 * the default marked, and what new products start with. No classes: prices carry no tax. settings:manage changes them.
 */
export function TaxScreen(): React.JSX.Element {
  const hub = useHub();
  const api = useMemo(() => new TaxApi(hub.client), [hub.client]);
  const [taxes, setTaxes] = useState<TaxClasses | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [open, setOpen] = useState<Open>(null);
  const [inUse, setInUse] = useState<string | null>(null);
  const canManage = may(hub.viewer, 'settings:manage');
  const read = useCallback(() => {
    setError(null);
    api
      .classes()
      .then(setTaxes)
      .catch((failure: unknown) => {
        setError(failure);
      });
  }, [api]);
  useEffect(() => {
    read();
  }, [read]);
  const close = (): void => {
    setOpen(null);
  };
  return (
    <TaxBody
      taxes={taxes}
      error={error}
      onRetry={read}
      canManage={canManage}
      onOpen={(each) => {
        setOpen({ kind: 'edit', each });
      }}
      onDefault={() => {
        setOpen({ kind: 'default' });
      }}
      onAdd={() => {
        setOpen({ kind: 'new' });
      }}
      over={
        <>
          <NewClassSheet
            open={open?.kind === 'new'}
            onClose={close}
            onSave={async (name, rate, isDefault) => {
              const after = await api.create({ name: name.trim(), rate });
              setTaxes(after);
              const made = madeClass(after, name);
              if (isDefault && made) setTaxes(await api.setDefault(made.id));
              hub.toast(tw('saved', { name: name.trim() }));
              close();
            }}
          />
          {open?.kind === 'edit' ? (
            <EditClassSheet
              open
              each={open.each}
              onClose={close}
              onSave={async (change) => {
                if (change) setTaxes(await api.update(open.each.id, change));
                if (change) hub.toast(tw('saved', { name: change.name ?? open.each.name }));
                close();
              }}
              onDelete={async () => {
                try {
                  setTaxes(await api.remove(open.each.id));
                  hub.toast(tw('deleted', { name: open.each.name }));
                  close();
                } catch (failure) {
                  if (failure instanceof ApiClientError && failure.status === 409) {
                    close();
                    setInUse(open.each.name);
                    return;
                  }
                  throw failure;
                }
              }}
            />
          ) : null}
          {taxes ? (
            <DefaultSheet
              open={open?.kind === 'default'}
              taxes={taxes}
              onClose={close}
              onPick={async (id) => {
                setTaxes(await api.setDefault(id));
                close();
              }}
            />
          ) : null}
          <Dialog
            open={inUse !== null}
            onClose={() => {
              setInUse(null);
            }}
            title={tw('inUseT', { name: inUse ?? '' })}
            buttons={
              <Btn
                label={tw('ok')}
                tone="filled"
                onPress={() => {
                  setInUse(null);
                }}
              />
            }
          >
            <DialogText>{tw('inUseP')}</DialogText>
          </Dialog>
        </>
      }
    />
  );
}

/** F-17's page from its values: the lead, the classes, what new products start with, and ক্লাস যোগ করুন. */
export function TaxBody(props: {
  taxes: TaxClasses | null;
  error: unknown;
  onRetry: () => void;
  canManage: boolean;
  onOpen: (each: TaxClass) => void;
  onDefault: () => void;
  onAdd: () => void;
  over?: React.ReactNode;
}): React.JSX.Element {
  const { taxes } = props;
  return (
    <Page
      title={tw('title')}
      over={props.over}
      {...(props.canManage && taxes
        ? { fab: <EFab label={tw('add')} onPress={props.onAdd} /> }
        : {})}
    >
      {taxes === null ? (
        props.error ? (
          <LoadFailed
            title={tw('loadFailed')}
            failure={failureOf(props.error)}
            onRetry={props.onRetry}
          />
        ) : (
          <SkeletonRows rows={3} />
        )
      ) : taxes.classes.length === 0 ? (
        <Lead>{tw('empty')}</Lead>
      ) : (
        <>
          <Lead>{tw('lead')}</Lead>
          <Group title={tw('classes')} />
          {classRows(taxes).map((row) => (
            <SetRow
              key={row.id}
              icon="receipt"
              title={row.name}
              sub={row.sub}
              {...(props.canManage
                ? {
                    onPress: () => {
                      props.onOpen(row.each);
                    },
                  }
                : {})}
              right={
                <View style={styles.right}>
                  {row.isDefault ? (
                    <Tag label={tw('defaultTag')} bg="#dde8ff" fg="#0b3a7a" />
                  ) : null}
                  {props.canManage ? (
                    <Icon name="chev" size={20} color={color.onSurfaceVariant} />
                  ) : null}
                </View>
              }
            />
          ))}
          <Group title={tw('defaultT')} />
          <Pressable
            accessibilityRole="button"
            disabled={!props.canManage}
            onPress={props.onDefault}
            style={styles.picker}
          >
            <View style={{ flex: 1 }}>
              <T size={15.5} weight={500} line={1.35}>
                {defaultName(taxes)}
              </T>
            </View>
            {props.canManage ? (
              <Icon name="expand" size={20} color={color.onSurfaceVariant} />
            ) : null}
          </Pressable>
        </>
      )}
    </Page>
  );
}

/** A new class (the web's `sh-tax31-new`): its name, its rate, and whether new products start with it. */
export function NewClassSheet(props: {
  open: boolean;
  onClose: () => void;
  onSave: (name: string, rate: number, isDefault: boolean) => Promise<void>;
}): React.JSX.Element {
  const [name, setName] = useState('');
  const [rate, setRate] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{
    fields: Record<string, string>;
    failure: Failure | null;
  }>({
    fields: {},
    failure: null,
  });
  useEffect(() => {
    if (props.open) {
      setName('');
      setRate('');
      setIsDefault(false);
      setProblem({ fields: {}, failure: null });
    }
  }, [props.open]);
  const typedProblem = rateProblem(rate) ?? problem.fields.rate;
  return (
    <Sheet open={props.open} onClose={props.onClose} title={tw('newT')}>
      <Field
        label={tw('name')}
        value={name}
        placeholder={tw('namePh')}
        onChange={setName}
        {...(problem.fields.name ? { error: problem.fields.name } : {})}
      />
      <Field
        label={tw('rate')}
        value={rate}
        keyboard="decimal-pad"
        placeholder="15"
        onChange={setRate}
        help={tw('rateHelp')}
        {...(typedProblem ? { error: typedProblem } : {})}
      />
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: isDefault }}
        onPress={() => {
          setIsDefault(!isDefault);
        }}
        style={styles.switchRow}
      >
        <Switch on={isDefault} onChange={setIsDefault} label={tw('makeDefault')} />
        <T size={15} weight={500} style={{ flex: 1 }}>
          {tw('makeDefault')}
        </T>
      </Pressable>
      <ErrorNote failure={problem.failure} />
      <View style={styles.pad}>
        <Btn
          label={tw('save')}
          busy={busy}
          disabled={!newClassReady(name, rate)}
          onPress={() => {
            const value = rateOf(rate);
            if (value === null) return;
            setBusy(true);
            setProblem({ fields: {}, failure: null });
            props
              .onSave(name, value, isDefault)
              .catch((error: unknown) => {
                setProblem(problemsOf(error));
              })
              .finally(() => {
                setBusy(false);
              });
          }}
        />
      </View>
    </Sheet>
  );
}

/**
 * A class (the web's `sh-tax31-edit`): its name or rate; ডিলিট asks first (the polish) and is refused while products use
 * it.
 */
export function EditClassSheet(props: {
  open: boolean;
  each: TaxClass;
  onClose: () => void;
  onSave: (change: { name?: string; rate?: number } | null) => Promise<void>;
  onDelete: () => Promise<void>;
}): React.JSX.Element {
  const [name, setName] = useState(props.each.name);
  const [rate, setRate] = useState(rateText(props.each.rate));
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<{
    fields: Record<string, string>;
    failure: Failure | null;
  }>({
    fields: {},
    failure: null,
  });
  const ready = name.trim() !== '' && rateOf(rate) !== null;
  const run = (which: 'save' | 'delete', job: () => Promise<void>): void => {
    setBusy(which);
    setProblem({ fields: {}, failure: null });
    job()
      .catch((error: unknown) => {
        setProblem(problemsOf(error));
      })
      .finally(() => {
        setBusy(null);
      });
  };
  const rateSaid = rateOf(rate) === null ? tw('rateHelp') : problem.fields.rate;
  return (
    <Sheet open={props.open} onClose={props.onClose} title={props.each.name}>
      <Field
        label={tw('name')}
        value={name}
        onChange={setName}
        {...(problem.fields.name ? { error: problem.fields.name } : {})}
      />
      <Field
        label={tw('rate')}
        value={rate}
        keyboard="decimal-pad"
        onChange={setRate}
        help={tw('rateChange')}
        {...(rateSaid ? { error: rateSaid } : {})}
      />
      <TextButton
        label={tw('delete')}
        onPress={() => {
          setAsking(true);
        }}
        style={{ marginLeft: 6, marginBottom: 6 }}
      />
      <Dialog
        open={asking}
        onClose={() => {
          setAsking(false);
        }}
        title={tw('deleteT', { name: props.each.name })}
        buttons={
          <>
            <Btn
              tone="danger"
              label={tw('deleteBtn')}
              busy={busy === 'delete'}
              onPress={() => {
                setAsking(false);
                run('delete', props.onDelete);
              }}
            />
            <Btn
              tone="text"
              label={tw('cancel')}
              onPress={() => {
                setAsking(false);
              }}
            />
          </>
        }
      >
        <DialogText>{tw('deleteP')}</DialogText>
      </Dialog>
      <ErrorNote failure={problem.failure} />
      <View style={styles.pad}>
        <Btn
          label={tw('save')}
          busy={busy === 'save'}
          disabled={!ready || busy !== null}
          onPress={() => {
            run('save', () => props.onSave(changeOf(props.each, name, rate)));
          }}
        />
      </View>
    </Sheet>
  );
}

/** What new products start with: each class, or no tax (the web's select). */
export function DefaultSheet(props: {
  open: boolean;
  taxes: TaxClasses;
  onClose: () => void;
  onPick: (id: string | null) => Promise<void>;
}): React.JSX.Element {
  const [failure, setFailure] = useState<Failure | null>(null);
  const pick = (id: string | null): void => {
    setFailure(null);
    props.onPick(id).catch((error: unknown) => {
      setFailure(failureOf(error));
    });
  };
  return (
    <Sheet open={props.open} onClose={props.onClose} title={tw('defaultT')}>
      {props.taxes.classes.map((each) => (
        <Opt
          key={each.id}
          on={each.id === props.taxes.defaultId}
          title={each.name}
          sub={`${rateText(each.rate)}%`}
          onPress={() => {
            pick(each.id);
          }}
        />
      ))}
      <Opt
        on={props.taxes.defaultId === null}
        title={tw('none')}
        onPress={() => {
          pick(null);
        }}
      />
      <ErrorNote failure={failure} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  picker: {
    marginHorizontal: 16,
    marginTop: 4,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 48,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 44,
    paddingHorizontal: 20,
    marginBottom: 8,
  },
});
