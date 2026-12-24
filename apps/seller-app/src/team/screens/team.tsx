import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { copyText } from '../../../modules/lytro-share/src';
import { failureOf, useHub, useLoad, type RootParams } from '../../hub/hub-context';
import { CheckBox, Dialog, DialogText, TextButton } from '../../hub/ui/dialog';
import { ErrorNote, LoadFailed } from '../../hub/ui/failure';
import { Field } from '../../hub/ui/field';
import { Btn, Icon, Sheet, SkeletonRows, T } from '../../hub/ui/kit';
import { EFab, Lead, LeadTile, Page } from '../../settings/kit';
import { color } from '../../ui/theme';
import type { RoleSummary, SeatUsage, StaffMember } from '../model';
import {
  EMPTY_ROLE,
  firstPassword,
  holds,
  initialOf,
  memberRow,
  PERMISSION_GROUPS,
  personLabel,
  phoneShown,
  roleBody,
  roleLine,
  rolesText,
  seatsLine,
  sortPeople,
  staffBody,
  staffChange,
  toggled,
  toggledId,
  type RoleDraft,
  type StaffForm,
} from '../rules';
import { TeamApi } from '../team-api';
import { limitGoOf, useLimitAsk } from '../../over-quota/limit-ask';
import { creditsWord, limitSheetOf, ownerOnly, trialLimitOf } from '../../over-quota/rules';
import { ow } from '../../over-quota/words';
import { tw } from '../words';

type Nav = NavigationProp<RootParams>;

/** What is open over F-03: adding someone (F-04), someone's sheet, the password made once. */
type Over =
  | { kind: 'add' }
  | { kind: 'edit'; member: StaffMember }
  | { kind: 'deactivate'; member: StaffMember }
  | { kind: 'password'; name: string; password: string };

/**
 * F-03…F-05, the web's Team (TENANT-DASHBOARD-DESIGN §7.14, STF-01…STF-05, STF-13): the seats (the owner counts as
 * one), the owner first then one row a person, রোল to the roles, and স্টাফ যোগ. Past the plan's seats the Save asks
 * with the seat's sheet (OVER-QUOTA-ORDERS-DESIGN decision 22, OQ-ST1, OQ-ST2), over the team; what was typed comes
 * back if the seller goes another way. A row opens the person's sheet for whoever may manage staff; the owner's never
 * does.
 */
export function TeamScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const api = useMemo(() => new TeamApi(hub.client), [hub.client]);
  const staff = useLoad(() => api.staff(), [api]);
  const roles = useLoad(() => api.roles(), [api]);
  const [over, setOver] = useState<Over | null>(null);
  const manage = holds(hub.viewer, 'staff:manage');
  // Decision 22: a staff member past the plan's seats, for 4,900 credits (the seat's sheet), the form kept meanwhile.
  // Going to the plans, the top-up or the add-ons leaves the form closed (kept for the next স্টাফ যোগ).
  const asked = useRef<'sheet' | 'owner' | 'away' | null>(null);
  const go = limitGoOf(navigation);
  const limits = useLimitAsk({
    plans: () => {
      asked.current = 'away';
      go.plans();
    },
    topUp: () => {
      asked.current = 'away';
      go.topUp();
    },
    addons: () => {
      asked.current = 'away';
      go.addons();
    },
  });
  const [kept, setKept] = useState<StaffForm | null>(null);
  /** A seat's refusal closes what asked (the sheet asks over the team), and says which sheet it was. */
  const seatAsk = <T,>(work: Promise<T>, onAsk: () => void): Promise<T> =>
    work.catch((error: unknown) => {
      const sheet = limitSheetOf(error);
      // OQ-ST3: a trial's seats are full: its sheet (প্ল্যান নিন) asks over the team, as the seat's does.
      const trial = trialLimitOf(error)?.kind === 'seat';
      if (sheet?.kind === 'seat' || trial || ownerOnly(error)) {
        asked.current = sheet || trial ? 'sheet' : 'owner';
        onAsk();
      }
      throw error;
    });

  // Back from the roles, their names and holders may have changed.
  const { reload: reloadStaff } = staff;
  const { reload: reloadRoles } = roles;
  useFocusEffect(
    useCallback(() => {
      reloadStaff();
      reloadRoles();
    }, [reloadStaff, reloadRoles]),
  );

  const list = staff.data;
  const roleList = roles.data ?? [];
  const close = (): void => {
    setOver(null);
  };
  const done = (text: string): void => {
    setOver(null);
    hub.toast(text);
    staff.reload();
    roles.reload();
  };

  if (!list) {
    return (
      <Page title={tw('title')}>
        {staff.error ? (
          <LoadFailed
            title={tw('loadFailed')}
            failure={failureOf(staff.error)}
            onRetry={staff.reload}
          />
        ) : (
          <SkeletonRows rows={3} />
        )}
      </Page>
    );
  }

  const makeRole = (draft: RoleDraft): Promise<RoleSummary> => {
    const made = roleBody(draft);
    if ('error' in made) return Promise.reject(new Error('name'));
    return api.addRole(made.body).then((role) => {
      roles.reload();
      return role;
    });
  };

  return (
    <TeamBody
      members={list.staff}
      seats={list.seats}
      roles={roleList}
      onMember={
        manage
          ? (member) => {
              setOver({ kind: 'edit', member });
            }
          : null
      }
      onRoles={() => {
        navigation.navigate('TeamRoles');
      }}
      onAdd={
        manage
          ? () => {
              setOver({ kind: 'add' });
            }
          : null
      }
      over={
        <>
          <AddStaffSheet
            open={over?.kind === 'add'}
            roles={roleList}
            keep={kept}
            onClose={() => {
              setKept(null);
              close();
            }}
            onAdd={(form) => {
              const made = staffBody(form);
              if ('error' in made) return Promise.resolve('phone' as const);
              let paid = 0;
              asked.current = null;
              return limits
                .run(
                  (yes) => {
                    paid = yes?.credits ?? 0;
                    return seatAsk(
                      api.addStaff(yes ? { ...made.body, overLimit: yes } : made.body),
                      () => {
                        setKept(form);
                        setOver(null);
                      },
                    );
                  },
                  { owner: 'seat' },
                )
                .then((member) => {
                  if (member === null) {
                    // The seller went another way: the form comes back as typed (not over the owner's answer).
                    if (asked.current === 'sheet') setOver({ kind: 'add' });
                    return 'done' as const;
                  }
                  setKept(null);
                  done(
                    paid > 0
                      ? ow('stAdded', { name: personLabel(member), credits: creditsWord(paid) })
                      : tw('staffAdded', { name: personLabel(member) }),
                  );
                  return 'done' as const;
                });
            }}
            onMakeRole={makeRole}
          />
          <EditStaffSheet
            member={over?.kind === 'edit' ? over.member : null}
            roles={roleList}
            onClose={close}
            onSave={(member, name, roleIds) =>
              api.changeStaff(member.id, staffChange(name, roleIds)).then(() => {
                done(tw('saved'));
              })
            }
            onReset={(member) => {
              const password = firstPassword.suggest();
              return api.resetPassword(member.id, password).then(() => {
                setOver({ kind: 'password', name: personLabel(member), password });
              });
            }}
            onDeactivate={(member) => {
              setOver({ kind: 'deactivate', member });
            }}
            onReactivate={(member) => {
              const name = personLabel(member);
              // Decision 22: reactivating past the plan's seats is charged like adding someone (the same sheet).
              return limits
                .run(
                  (yes) =>
                    seatAsk(
                      api.changeStaff(member.id, {
                        active: true,
                        ...(yes ? { overLimit: yes } : {}),
                      }),
                      () => {
                        setOver(null);
                      },
                    ),
                  { owner: 'seat' },
                )
                .then((changed) => {
                  if (changed !== null) done(tw('stReactivated', { name }));
                });
            }}
            onMakeRole={makeRole}
          />
          <DeactivateDialog
            member={over?.kind === 'deactivate' ? over.member : null}
            onClose={close}
            onDeactivate={(member) =>
              api.changeStaff(member.id, { active: false }).then(() => {
                done(tw('stDeactivated', { name: personLabel(member) }));
              })
            }
          />
          <PasswordSheet shown={over?.kind === 'password' ? over : null} onClose={close} />
          {limits.element}
        </>
      }
    />
  );
}

/** F-03 itself: the seats' line, one row a person, রোল, and স্টাফ যোগ for whoever may add. */
export function TeamBody(props: {
  members: readonly StaffMember[];
  seats: SeatUsage;
  roles: readonly RoleSummary[];
  onMember: ((member: StaffMember) => void) | null;
  onRoles: () => void;
  onAdd: (() => void) | null;
  over?: React.ReactNode;
}): React.JSX.Element {
  return (
    <Page
      title={tw('title')}
      fab={props.onAdd ? <EFab label={tw('addStaff')} icon="add" onPress={props.onAdd} /> : null}
      over={props.over}
    >
      <Lead>{seatsLine(props.seats)}</Lead>
      {sortPeople(props.members).map((member) => (
        <MemberRow
          key={member.id}
          member={member}
          roles={props.roles}
          onPress={
            props.onMember && !member.isOwner
              ? () => {
                  props.onMember?.(member);
                }
              : null
          }
        />
      ))}
      <View style={styles.buttons}>
        <Btn small tone="outline" label={tw('roles')} onPress={props.onRoles} />
      </View>
    </Page>
  );
}

/** The sketch's team row (F-03's `m()`): the initial, the name, the phone, and the role's tag. */
function MemberRow(props: {
  member: StaffMember;
  roles: readonly RoleSummary[];
  onPress: (() => void) | null;
}): React.JSX.Element {
  const row = memberRow(props.member, props.roles);
  const on = props.member.active;
  const body = (
    <>
      <LeadTile bg={on ? '#d3f2ee' : color.surfaceContainer}>
        <T size={14} weight={700} color={on ? '#043b36' : color.onSurfaceVariant}>
          {initialOf(row.title)}
        </T>
      </LeadTile>
      <View style={styles.tx}>
        <T size={15.5} weight={500} line={1.35} lines={1}>
          {row.title}
        </T>
        {row.sub !== '' ? (
          <T size={13} color={color.onSurfaceVariant} line={1.4} lines={1}>
            {row.sub}
          </T>
        ) : null}
      </View>
      <View
        style={[styles.tag, { backgroundColor: row.owner ? color.secondaryContainer : '#e8efed' }]}
      >
        <T
          size={12}
          weight={600}
          color={row.owner ? color.onSecondaryContainer : color.onSurfaceVariant}
          line={1.2}
          lines={1}
        >
          {`${row.tag} `}
        </T>
      </View>
    </>
  );
  return props.onPress ? (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={styles.member}
    >
      {body}
    </Pressable>
  ) : (
    <View style={styles.member}>{body}</View>
  );
}

/** F-04's roles box (the sketch's `.li` on surface-low): "রোল", what is picked, and the chevron down. */
function RolesBox(props: { value: string; onPress: () => void }): React.JSX.Element {
  return (
    <Pressable accessibilityRole="button" onPress={props.onPress} style={styles.pick}>
      <View style={styles.tx}>
        <T size={12} color={color.onSurfaceVariant}>
          {tw('rolesPick')}
        </T>
        <T size={15.5} weight={500} line={1.35} lines={1}>
          {props.value}
        </T>
      </View>
      <Icon name="expand" size={20} color={color.onSurfaceVariant} />
    </Pressable>
  );
}

/** A first password in its field: shown once, tapped to copy (the web's field with Copy). */
function PasswordField(props: {
  password: string;
  label: string;
  focusLook?: boolean;
}): React.JSX.Element {
  const hub = useHub();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={tw('copy')}
      onPress={() => {
        if (copyText(props.password)) hub.toast(tw('copied'));
      }}
    >
      <View pointerEvents="none">
        <Field
          label={props.label}
          value={props.password}
          readOnly
          labelBg={color.surfaceLowest}
          {...(props.focusLook ? { focusLook: true } : {})}
        />
      </View>
    </Pressable>
  );
}

/** The sheet's steps: the person, the roles to tick, and a new role made there (the web's Create and choose). */
type Step = 'person' | 'roles' | 'role';

/**
 * The roles step: each role with what it lets someone do, ticked or not; নতুন রোল makes one there. ঠিক আছে goes back
 * to the person.
 */
function RolesStep(props: {
  roles: readonly RoleSummary[];
  roleIds: readonly string[];
  onToggle: (id: string) => void;
  onNew: () => void;
  onDone: () => void;
}): React.JSX.Element {
  return (
    <View>
      {props.roles.length === 0 ? (
        <T size={13.5} color={color.onSurfaceVariant} line={1.5} style={styles.padded}>
          {tw('roleNoneSheet')}
        </T>
      ) : (
        props.roles.map((role) => {
          const on = props.roleIds.includes(role.id);
          return (
            <Pressable
              key={role.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => {
                props.onToggle(role.id);
              }}
              style={styles.check}
            >
              <CheckBox on={on} />
              <View style={styles.tx}>
                <T size={15} weight={500} line={1.35}>
                  {role.name}
                </T>
                {role.permissions.length > 0 ? (
                  <T size={13} color={color.onSurfaceVariant} line={1.4}>
                    {roleLine(role.permissions)}
                  </T>
                ) : null}
              </View>
            </Pressable>
          );
        })
      )}
      <TextButton
        label={tw('createRole')}
        icon="add"
        onPress={props.onNew}
        style={styles.newRole}
      />
      <View style={styles.footBtn}>
        <Btn label={tw('rolesDone')} onPress={props.onDone} style={styles.wide} />
      </View>
    </View>
  );
}

/** A new role made inside the sheet: its name and what it allows, then তৈরি করে বেছে নিন. */
function NewRoleStep(props: {
  onMake: (draft: RoleDraft) => Promise<RoleSummary>;
  onMade: (role: RoleSummary) => void;
}): React.JSX.Element {
  const [draft, setDraft] = useState<RoleDraft>(EMPTY_ROLE);
  const [nameError, setNameError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const make = (): void => {
    if (draft.name.trim() === '') {
      setNameError(tw('roleNameNeeded'));
      return;
    }
    setBusy(true);
    setError(null);
    props
      .onMake(draft)
      .then(props.onMade)
      .catch((failure: unknown) => {
        setError(failure);
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <View>
      <Field
        label={tw('roleName')}
        value={draft.name}
        placeholder={tw('roleNamePh')}
        max={60}
        onChange={(name) => {
          setDraft({ ...draft, name });
          setNameError(null);
        }}
        {...(nameError ? { error: nameError } : {})}
      />
      <PermissionChecks
        draft={draft}
        onToggle={(permission) => {
          setDraft(toggled(draft, permission));
        }}
      />
      <ErrorNote failure={error ? failureOf(error) : null} />
      <View style={styles.footBtn}>
        <Btn label={tw('roleCreatePick')} busy={busy} onPress={make} style={styles.wide} />
      </View>
    </View>
  );
}

/** The permissions as tick rows (inside a sheet, where switches would crowd), under their groups. */
function PermissionChecks(props: {
  draft: RoleDraft;
  onToggle: (permission: string) => void;
}): React.JSX.Element {
  return (
    <View>
      {PERMISSION_GROUPS.map((group) => (
        <View key={group.title}>
          <T size={13} weight={700} color={color.onSurfaceVariant} style={styles.group}>
            {tw(group.title)}
          </T>
          {group.rows.map((row) => {
            const on = props.draft.permissions.includes(row.permission);
            return (
              <Pressable
                key={row.permission}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                onPress={() => {
                  props.onToggle(row.permission);
                }}
                style={styles.check}
              >
                <CheckBox on={on} />
                <View style={styles.tx}>
                  <T size={14.5} line={1.4}>
                    {tw(row.label)}
                  </T>
                  {row.note ? (
                    <T size={12.5} color={color.onSurfaceVariant}>
                      {tw(row.note)}
                    </T>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/**
 * F-04, Add staff (STF-01): the name if wanted, the phone, the roles, and a first password the web's way to read out
 * (tapped, it is copied). A new role is a step of the sheet; made, it comes back ticked with what was typed kept.
 */
export function AddStaffSheet(props: {
  open: boolean;
  roles: readonly RoleSummary[];
  onClose: () => void;
  /** Adds them; 'phone' when the phone isn't one, 'done' when the sheet is finished with. */
  onAdd: (form: StaffForm) => Promise<'phone' | 'done'>;
  onMakeRole: (draft: RoleDraft) => Promise<RoleSummary>;
  /** The preview's values, drawn with the password field focused as the sketch draws it. */
  preset?: StaffForm;
  /** What was typed before the seat's sheet asked (decision 22): it comes back as it was. */
  keep?: StaffForm | null;
}): React.JSX.Element {
  const { open, preset, keep } = props;
  const [form, setForm] = useState<StaffForm>(
    () => preset ?? { phone: '', name: '', password: '', roleIds: [] },
  );
  const [step, setStep] = useState<Step>('person');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [made, setMade] = useState<RoleSummary[]>([]);

  // Each opening starts afresh with a new first password, unless the seat's sheet kept what was typed.
  useEffect(() => {
    if (!open || preset) return;
    setForm(keep ?? { phone: '', name: '', password: firstPassword.suggest(), roleIds: [] });
    setStep('person');
    setPhoneError(null);
    setError(null);
  }, [open, preset]);

  const roles = [
    ...props.roles,
    ...made.filter((role) => !props.roles.some((r) => r.id === role.id)),
  ];
  const add = (): void => {
    setBusy(true);
    setError(null);
    props
      .onAdd(form)
      .then((answer) => {
        setPhoneError(answer === 'phone' ? tw('phoneInvalid') : null);
      })
      .catch((failure: unknown) => {
        setError(failure);
      })
      .finally(() => {
        setBusy(false);
      });
  };

  const title =
    step === 'roles' ? tw('rolesPick') : step === 'role' ? tw('roleNewTitle') : tw('staffTitle');
  return (
    <Sheet
      open={open}
      onClose={props.onClose}
      title={title}
      {...(step === 'person' ? { sub: tw('addLead') } : {})}
      scroll={step !== 'person'}
    >
      {step === 'roles' ? (
        <RolesStep
          roles={roles}
          roleIds={form.roleIds}
          onToggle={(id) => {
            setForm({ ...form, roleIds: toggledId(form.roleIds, id) });
          }}
          onNew={() => {
            setStep('role');
          }}
          onDone={() => {
            setStep('person');
          }}
        />
      ) : step === 'role' ? (
        <NewRoleStep
          onMake={props.onMakeRole}
          onMade={(role) => {
            setMade((was) => [...was, role]);
            setForm({ ...form, roleIds: [...form.roleIds, role.id] });
            setStep('person');
          }}
        />
      ) : (
        <View>
          <Field
            label={tw('nameOpt')}
            value={form.name}
            placeholder={tw('namePh')}
            max={60}
            onChange={(name) => {
              setForm({ ...form, name });
            }}
          />
          <Field
            label={tw('phone')}
            value={form.phone}
            placeholder="01XXXXXXXXX"
            keyboard="phone-pad"
            max={20}
            onChange={(phone) => {
              setForm({ ...form, phone: phone.replace(/[^\d\s+-]/g, '') });
              setPhoneError(null);
            }}
            {...(phoneError ? { error: phoneError } : {})}
          />
          <RolesBox
            value={rolesText(form.roleIds, roles)}
            onPress={() => {
              setStep('roles');
            }}
          />
          <PasswordField
            password={form.password}
            label={tw('firstPw')}
            {...(preset ? { focusLook: true } : {})}
          />
          <ErrorNote failure={error ? failureOf(error) : null} />
          <View style={styles.footBtn}>
            <Btn label={tw('addStaff')} busy={busy} onPress={add} style={styles.wide} />
          </View>
        </View>
      )}
    </Sheet>
  );
}

/**
 * Someone's sheet (STF-03, the web's sh-staff-edit): the name, the phone that can't change, the roles; then a new
 * password and ইনঅ্যাক্টিভ করুন -- or, for someone inactive, আবার অ্যাক্টিভ করুন, which needs a free seat.
 */
export function EditStaffSheet(props: {
  member: StaffMember | null;
  roles: readonly RoleSummary[];
  onClose: () => void;
  onSave: (member: StaffMember, name: string, roleIds: string[]) => Promise<void>;
  onReset: (member: StaffMember) => Promise<void>;
  onDeactivate: (member: StaffMember) => void;
  onReactivate: (member: StaffMember) => Promise<void>;
  onMakeRole: (draft: RoleDraft) => Promise<RoleSummary>;
}): React.JSX.Element {
  const { member } = props;
  const [name, setName] = useState('');
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [step, setStep] = useState<Step>('person');
  const [busy, setBusy] = useState<'save' | 'reset' | 'active' | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [made, setMade] = useState<RoleSummary[]>([]);

  useEffect(() => {
    if (!member) return;
    setName(member.name ?? '');
    setRoleIds(member.roleIds);
    setStep('person');
    setError(null);
  }, [member]);

  const roles = [
    ...props.roles,
    ...made.filter((role) => !props.roles.some((r) => r.id === role.id)),
  ];
  const run = (which: 'save' | 'reset' | 'active', work: () => Promise<void>): void => {
    setBusy(which);
    setError(null);
    work()
      .catch((failure: unknown) => {
        setError(failure);
      })
      .finally(() => {
        setBusy(null);
      });
  };

  const title =
    step === 'roles' ? tw('rolesPick') : step === 'role' ? tw('roleNewTitle') : tw('stEditTitle');
  return (
    <Sheet open={member !== null} onClose={props.onClose} title={title} scroll>
      {!member ? null : step === 'roles' ? (
        <RolesStep
          roles={roles}
          roleIds={roleIds}
          onToggle={(id) => {
            setRoleIds(toggledId(roleIds, id));
          }}
          onNew={() => {
            setStep('role');
          }}
          onDone={() => {
            setStep('person');
          }}
        />
      ) : step === 'role' ? (
        <NewRoleStep
          onMake={props.onMakeRole}
          onMade={(role) => {
            setMade((was) => [...was, role]);
            setRoleIds([...roleIds, role.id]);
            setStep('person');
          }}
        />
      ) : (
        <View>
          <Field
            label={tw('nameOpt')}
            value={name}
            placeholder={tw('namePh')}
            max={60}
            onChange={setName}
          />
          <Field
            label={tw('phone')}
            value={phoneShown(member.phone)}
            readOnly
            help={tw('stPhoneFixed')}
          />
          <RolesBox
            value={rolesText(roleIds, roles)}
            onPress={() => {
              setStep('roles');
            }}
          />
          <SheetRow
            icon="vpn-key"
            title={tw('stPwBtn')}
            sub={member.mustSetPassword ? tw('noPassword') : tw('stPwSub')}
            busy={busy === 'reset'}
            onPress={() => {
              run('reset', () => props.onReset(member));
            }}
          />
          {member.active ? (
            <SheetRow
              icon="remove-circle-outline"
              red
              title={tw('stDeactivate')}
              sub={tw('nobodyDeleted')}
              onPress={() => {
                props.onDeactivate(member);
              }}
            />
          ) : (
            <SheetRow
              icon="check"
              title={tw('stReactivate')}
              sub={tw('stReactivateSub')}
              busy={busy === 'active'}
              onPress={() => {
                run('active', () => props.onReactivate(member));
              }}
            />
          )}
          <ErrorNote failure={error ? failureOf(error) : null} />
          <View style={styles.footBtn}>
            <Btn
              label={tw('stSaveBtn')}
              busy={busy === 'save'}
              onPress={() => {
                run('save', () => props.onSave(member, name, roleIds));
              }}
              style={styles.wide}
            />
          </View>
        </View>
      )}
    </Sheet>
  );
}

/** A row of a sheet's own list (the web's SheetRow): its icon tile, name, line and chevron; red to deactivate. */
function SheetRow(props: {
  icon: string;
  title: string;
  sub: string;
  red?: boolean;
  busy?: boolean;
  onPress: () => void;
}): React.JSX.Element {
  const tint = props.red ? color.error : color.onSurfaceVariant;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: props.busy === true }}
      disabled={props.busy}
      onPress={props.onPress}
      android_ripple={{ color: 'rgba(22,29,28,0.08)' }}
      style={[styles.sheetRow, props.busy ? { opacity: 0.6 } : null]}
    >
      <View
        style={[styles.sheetIcon, { backgroundColor: props.red ? '#ffdad6' : color.surfaceLow }]}
      >
        <Icon name={props.icon} size={20} color={tint} />
      </View>
      <View style={styles.tx}>
        <T size={15.5} weight={500} line={1.35} color={props.red ? color.error : color.onSurface}>
          {props.title}
        </T>
        <T size={13} color={color.onSurfaceVariant} line={1.4}>
          {props.sub}
        </T>
      </View>
      <Icon name="chev" size={20} color={tint} />
    </Pressable>
  );
}

/** The web's sh-staff-deactivate: asked first, the sheet put away; রাখুন leaves both closed. */
function DeactivateDialog(props: {
  member: StaffMember | null;
  onClose: () => void;
  onDeactivate: (member: StaffMember) => Promise<void>;
}): React.JSX.Element {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const { member } = props;
  return (
    <Dialog
      open={member !== null}
      onClose={props.onClose}
      title={tw('stDeactTitle', { name: member ? personLabel(member) : '' })}
      buttons={
        <>
          <Btn
            tone="danger"
            label={tw('stDeactivate')}
            busy={busy}
            onPress={() => {
              if (!member) return;
              setBusy(true);
              setError(null);
              props
                .onDeactivate(member)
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
      <DialogText>{tw('stDeactCons')}</DialogText>
      <ErrorNote failure={error ? failureOf(error) : null} />
    </Dialog>
  );
}

/** STF-13 (the web's sh-staff-password): the new first password, shown once, to read out or send. */
export function PasswordSheet(props: {
  shown: { name: string; password: string } | null;
  onClose: () => void;
}): React.JSX.Element {
  const hub = useHub();
  const { shown } = props;
  return (
    <Sheet
      open={shown !== null}
      onClose={props.onClose}
      title={tw('stPwTitle')}
      sub={tw('stPwLead', { name: shown?.name ?? '' })}
    >
      <PasswordField password={shown?.password ?? ''} label={tw('firstPw')} />
      <View style={styles.copyRow}>
        <Btn
          small
          tone="tonal"
          icon="copy"
          label={tw('copy')}
          onPress={() => {
            if (shown && copyText(shown.password)) hub.toast(tw('copied'));
          }}
        />
      </View>
      <T size={13.5} color={color.onSurfaceVariant} line={1.5} style={styles.padded}>
        {tw('stPwNote')}
      </T>
      <View style={styles.footBtn}>
        <Btn label={tw('stPwDone')} onPress={props.onClose} style={styles.wide} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  tx: { flex: 1, minWidth: 0 },
  member: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  tag: {
    flexShrink: 1,
    maxWidth: 150,
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    justifyContent: 'center',
  },
  buttons: { flexDirection: 'row', gap: 8, paddingVertical: 8, paddingHorizontal: 16 },
  pick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: 16,
    marginBottom: 12,
    paddingVertical: 8,
    paddingHorizontal: 14,
    minHeight: 56,
    borderRadius: 12,
    backgroundColor: color.surfaceLow,
  },
  footBtn: { paddingHorizontal: 16 },
  wide: { alignSelf: 'stretch' },
  padded: { paddingHorizontal: 20, paddingBottom: 12 },
  check: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  group: { paddingTop: 10, paddingHorizontal: 20, paddingBottom: 2 },
  newRole: { marginHorizontal: 10, marginBottom: 8 },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  sheetIcon: {
    width: 40,
    height: 40,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyRow: { flexDirection: 'row', paddingHorizontal: 16, marginTop: -4, marginBottom: 12 },
});
