import {
  StackActions,
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { Dialog, DialogText } from '../../hub/ui/dialog';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Field } from '../../hub/ui/field';
import { Btn, Icon, MenuRow, Sheet, SkeletonRows, T } from '../../hub/ui/kit';
import { EFab, Group, Lead, Page, SwitchRow } from '../../settings/kit';
import { color } from '../../ui/theme';
import type { RoleSummary } from '../model';
import {
  draftOf,
  EMPTY_ROLE,
  heldBy,
  holds,
  holdersText,
  PERMISSION_GROUPS,
  roleBody,
  roleLine,
  toggled,
  type RoleDraft,
} from '../rules';
import { TeamApi } from '../team-api';
import { tw } from '../words';

type Nav = NavigationProp<RootParams>;

/** A role's id in the route, or "new" for one being made. */
const NEW = 'new';

/**
 * F-05 and the web's team/roles (STF-07…STF-10): with no role named, the roles, each with how many hold it and what it
 * lets them do, and নতুন রোল; with one, its permissions as switches under their groups and সেভ করুন, its ⋮ renaming
 * it or deleting it (only once nobody holds it). Without staff:manage the switches are only shown.
 */
export function TeamRolesScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const roleId = useRoute<RouteProp<RootParams, 'TeamRoles'>>().params?.roleId ?? null;
  const api = useMemo(() => new TeamApi(hub.client), [hub.client]);
  const roles = useLoad(() => api.roles(), [api]);
  const manage = holds(hub.viewer, 'staff:manage');
  const { reload } = roles;
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  if (!roles.data) {
    return (
      <Page title={tw('rolesTitle')}>
        {roles.error ? (
          <LoadFailed
            title={tw('loadFailed')}
            failure={failureOf(roles.error)}
            onRetry={roles.reload}
          />
        ) : (
          <SkeletonRows rows={3} />
        )}
      </Page>
    );
  }

  if (roleId === null) {
    return (
      <RolesListBody
        roles={roles.data}
        onRole={(role) => {
          navigation.dispatch(StackActions.push('TeamRoles', { roleId: role.id }));
        }}
        onNew={
          manage
            ? () => {
                navigation.dispatch(StackActions.push('TeamRoles', { roleId: NEW }));
              }
            : null
        }
      />
    );
  }

  const role = roleId === NEW ? null : (roles.data.find((each) => each.id === roleId) ?? null);
  return (
    <RoleEditor
      key={roleId}
      role={role}
      manage={manage}
      onSave={(draft) => {
        const made = roleBody(draft);
        if ('error' in made) return Promise.resolve('name' as const);
        if (role) {
          return api.changeRole(role.id, made.body).then(() => {
            hub.toast(tw('roleSaved'));
            roles.reload();
            return 'done' as const;
          });
        }
        return api.addRole(made.body).then((added) => {
          hub.toast(tw('roleCreated', { name: added.name }));
          roles.reload();
          navigation.setParams({ roleId: added.id });
          return 'done' as const;
        });
      }}
      onDelete={(gone) =>
        api.deleteRole(gone.id).then(() => {
          hub.toast(tw('roleDeleted'));
          navigation.goBack();
        })
      }
    />
  );
}

/** The roles (the web's list): each one's name, how many hold it and what it lets them do. */
export function RolesListBody(props: {
  roles: readonly RoleSummary[];
  onRole: (role: RoleSummary) => void;
  onNew: (() => void) | null;
}): React.JSX.Element {
  return (
    <Page
      title={tw('rolesTitle')}
      fab={props.onNew ? <EFab label={tw('createRole')} onPress={props.onNew} /> : null}
    >
      {props.roles.length === 0 ? (
        <Lead>{tw('roleNone')}</Lead>
      ) : (
        props.roles.map((role) => (
          <Pressable
            key={role.id}
            accessibilityRole="button"
            onPress={() => {
              props.onRole(role);
            }}
            android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
            style={styles.role}
          >
            <View style={styles.tx}>
              <T size={15.5} weight={500} line={1.35}>
                {role.name}
              </T>
              <T size={13} color={color.onSurfaceVariant} line={1.4}>
                {[holdersText(role.holders), roleLine(role.permissions)]
                  .filter((part) => part !== '')
                  .join(' · ')}
              </T>
            </View>
            <Icon name="chev" size={20} color={color.onSurfaceVariant} />
          </Pressable>
        ))
      )}
    </Page>
  );
}

/** One role being changed, or a new one: what the editor shows and does. */
function RoleEditor(props: {
  role: RoleSummary | null;
  manage: boolean;
  onSave: (draft: RoleDraft) => Promise<'name' | 'done'>;
  onDelete: (role: RoleSummary) => Promise<void>;
}): React.JSX.Element {
  const { role } = props;
  const [draft, setDraft] = useState<RoleDraft>(() => (role ? draftOf(role) : EMPTY_ROLE));
  const [nameError, setNameError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [open, setOpen] = useState<'menu' | 'rename' | 'delete' | 'held' | null>(null);
  const [held, setHeld] = useState(0);

  // A role saved elsewhere (or just made) starts the draft again.
  useEffect(() => {
    if (role) setDraft(draftOf(role));
  }, [role]);

  const save = (): void => {
    setBusy(true);
    setError(null);
    props
      .onSave(draft)
      .then((answer) => {
        setNameError(answer === 'name' ? tw('roleNameNeeded') : null);
        if (answer === 'name' && role) setOpen('rename');
      })
      .catch((failure: unknown) => {
        setError(failure);
      })
      .finally(() => {
        setBusy(false);
      });
  };

  return (
    <RoleBody
      role={role}
      draft={draft}
      manage={props.manage}
      busy={busy}
      error={error}
      nameError={nameError}
      onDraft={(next) => {
        setDraft(next);
        setNameError(null);
      }}
      onSave={save}
      onMenu={
        role && props.manage
          ? () => {
              setOpen('menu');
            }
          : null
      }
      over={
        role ? (
          <>
            <Sheet
              open={open === 'menu'}
              onClose={() => {
                setOpen(null);
              }}
            >
              <MenuRow
                icon="edit"
                label={tw('rename')}
                onPress={() => {
                  setOpen('rename');
                }}
              />
              <MenuRow
                icon="delete"
                red
                label={tw('roleDelete')}
                sub={role.holders > 0 ? holdersText(role.holders) : undefined}
                onPress={() => {
                  if (role.holders > 0) {
                    setHeld(role.holders);
                    setOpen('held');
                  } else setOpen('delete');
                }}
              />
            </Sheet>
            <Sheet
              open={open === 'rename'}
              onClose={() => {
                setOpen(null);
              }}
              title={tw('rename')}
            >
              <Field
                label={tw('roleName')}
                value={draft.name}
                placeholder={tw('roleNamePh')}
                max={60}
                labelBg={color.surfaceLowest}
                onChange={(name) => {
                  setDraft({ ...draft, name });
                  setNameError(null);
                }}
                {...(nameError ? { error: nameError } : {})}
              />
              <View style={styles.footBtn}>
                <Btn
                  label={tw('rolesDone')}
                  onPress={() => {
                    if (draft.name.trim() === '') {
                      setNameError(tw('roleNameNeeded'));
                      return;
                    }
                    setOpen(null);
                  }}
                  style={styles.wide}
                />
              </View>
            </Sheet>
            <DeleteRoleDialog
              open={open === 'delete'}
              role={role}
              onClose={() => {
                setOpen(null);
              }}
              onDelete={() =>
                props.onDelete(role).catch((failure: unknown) => {
                  const count = heldBy(failure, role.holders);
                  if (count === null) throw failure;
                  setHeld(count);
                  setOpen('held');
                })
              }
            />
            <Dialog
              open={open === 'held'}
              onClose={() => {
                setOpen(null);
              }}
              title={tw('roleDelTitle', { role: role.name })}
              buttons={
                <Btn
                  tone="filled"
                  label={tw('done')}
                  onPress={() => {
                    setOpen(null);
                  }}
                />
              }
            >
              <DialogText>
                {held === 1
                  ? tw('roleDelUsedOne', { count: held })
                  : tw('roleDelUsed', { count: held })}
              </DialogText>
            </Dialog>
          </>
        ) : null
      }
    />
  );
}

/**
 * F-05 itself: "রোল: প্যাকার", how many hold it, then each permission's switch under its group (the web's words), and
 * সেভ করুন at the foot; a new role names itself in a field first and is made with রোল তৈরি করুন.
 */
export function RoleBody(props: {
  role: RoleSummary | null;
  draft: RoleDraft;
  manage: boolean;
  busy: boolean;
  error: unknown;
  nameError: string | null;
  onDraft: (draft: RoleDraft) => void;
  onSave: () => void;
  onMenu: (() => void) | null;
  over?: React.ReactNode;
}): React.JSX.Element {
  const { role, draft } = props;
  const name = draft.name.trim() === '' ? (role?.name ?? '') : draft.name.trim();
  return (
    <Page
      title={role ? tw('roleTitle', { name }) : tw('roleNewTitle')}
      {...(props.onMenu
        ? { actions: [{ icon: 'more' as const, label: tw('more'), onPress: props.onMenu }] }
        : {})}
      foot={
        props.manage ? (
          <Btn
            label={role ? tw('save') : tw('roleCreateBtn')}
            busy={props.busy}
            onPress={props.onSave}
            style={styles.grow}
          />
        ) : undefined
      }
      over={props.over}
    >
      {role ? (
        <Lead size={13}>{tw('roleLead', { n: role.holders })}</Lead>
      ) : (
        <View style={styles.nameField}>
          <Field
            label={tw('roleName')}
            value={draft.name}
            placeholder={tw('roleNamePh')}
            max={60}
            labelBg={color.surface}
            onChange={(next) => {
              props.onDraft({ ...draft, name: next });
            }}
            {...(props.nameError ? { error: props.nameError } : {})}
          />
        </View>
      )}
      {PERMISSION_GROUPS.map((group) => (
        <View key={group.title}>
          <Group title={tw(group.title)} />
          {group.rows.map((row) => (
            <SwitchRow
              key={row.permission}
              title={tw(row.label)}
              {...(row.note ? { sub: tw(row.note) } : {})}
              on={draft.permissions.includes(row.permission)}
              disabled={!props.manage}
              onChange={() => {
                props.onDraft(toggled(draft, row.permission));
              }}
            />
          ))}
        </View>
      ))}
      <ErrorNote failure={props.error ? failureOf(props.error) : null} />
    </Page>
  );
}

/** The web's delete question: asked first, only for a role nobody holds. */
function DeleteRoleDialog(props: {
  open: boolean;
  role: RoleSummary;
  onClose: () => void;
  onDelete: () => Promise<void>;
}): React.JSX.Element {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title={tw('roleDelTitle', { role: props.role.name })}
      buttons={
        <>
          <Btn
            tone="danger"
            label={tw('roleDelete')}
            busy={busy}
            onPress={() => {
              setBusy(true);
              setError(null);
              props
                .onDelete()
                .catch((failure: unknown) => {
                  setError(failure);
                })
                .finally(() => {
                  setBusy(false);
                });
            }}
          />
          <Btn tone="text" label={tw('keep')} onPress={props.onClose} />
        </>
      }
    >
      <DialogText>{tw('roleDelLead')}</DialogText>
      <ErrorNote failure={error ? failureOf(error) : null} />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  tx: { flex: 1, minWidth: 0 },
  role: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  grow: { flex: 1 },
  footBtn: { paddingHorizontal: 16 },
  wide: { alignSelf: 'stretch' },
  nameField: { paddingTop: 8 },
});
