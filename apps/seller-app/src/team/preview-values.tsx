import { HubContext } from '../hub/hub-context';
import { PREVIEW_HUB } from '../hub/preview-hub';
import type { RoleSummary, SeatUsage, StaffMember } from './model';
import { draftOf } from './rules';
import { RoleBody } from './screens/roles';
import { AddStaffSheet, TeamBody } from './screens/team';
import { sheetViewOf, trialSheetOf } from '../over-quota/rules';
import { LimitSheetModal, TrialLimitSheet } from '../over-quota/ui';

const nothing = (): void => undefined;
const never = (): Promise<never> => new Promise<never>(() => undefined);

/** The sketch's roles (F-03…F-05): ম্যানেজার, and প্যাকার with its one holder. */
const ROLES: RoleSummary[] = [
  {
    id: 'r1',
    name: 'ম্যানেজার',
    permissions: ['orders:read', 'orders:manage', 'products:read', 'products:manage'],
    holders: 1,
  },
  {
    id: 'r2',
    name: 'প্যাকার',
    permissions: ['orders:read', 'orders:manage', 'products:read', 'inventory:read'],
    holders: 1,
  },
];

/** F-03's three people: the owner and two staff. */
const MEMBERS: StaffMember[] = [
  member('s1', 'রুমানা আক্তার', '+8801711234567', true, []),
  member('s2', 'নাসির উদ্দিন', '+8801812345678', false, ['r1']),
  member('s3', 'শিমু আক্তার', '+8801912345678', false, ['r2']),
];

function member(
  id: string,
  name: string,
  phone: string,
  isOwner: boolean,
  roleIds: string[],
): StaffMember {
  return {
    id,
    name,
    phone,
    isOwner,
    active: true,
    createdAt: '2026-11-01T04:00:00.000Z',
    mustSetPassword: false,
    roleIds,
  };
}

/** Three of three seats, the owner's among them. */
const SEATS: SeatUsage = { used: 3, total: 3 };

function Team(props: { over?: React.ReactNode }): React.JSX.Element {
  return (
    <TeamBody
      members={MEMBERS}
      seats={SEATS}
      roles={ROLES}
      onMember={nothing}
      onRoles={nothing}
      onAdd={nothing}
      over={props.over}
    />
  );
}

/** F-03…F-05, OQ-ST1 and OQ-ST2 with the sketch's values (LYTRO_PREVIEW builds only; nothing talks to a server). */
export function TeamPreview(props: {
  id: 'F-03' | 'F-04' | 'F-05' | 'OQ-ST1' | 'OQ-ST2' | 'OQ-ST3';
}): React.JSX.Element {
  const packer = ROLES[1] as RoleSummary;
  let screen: React.JSX.Element;
  switch (props.id) {
    case 'F-03':
      screen = <Team />;
      break;
    case 'F-04':
      screen = (
        <Team
          over={
            <AddStaffSheet
              open
              roles={ROLES}
              onClose={nothing}
              onAdd={never}
              onMakeRole={never}
              preset={{
                name: 'শিমু আক্তার',
                phone: '01912345678',
                password: 'meghPack42',
                roleIds: ['r2'],
              }}
            />
          }
        />
      );
      break;
    case 'F-05':
      screen = (
        <RoleBody
          role={packer}
          draft={draftOf(packer)}
          manage
          busy={false}
          error={null}
          nameError={null}
          onDraft={nothing}
          onSave={nothing}
          onMenu={nothing}
        />
      );
      break;
    // OVER-QUOTA-ORDERS-DESIGN decision 22 (OQ-ST1, OQ-ST2): past the plan's seats, the seat's sheet over the team (it
    // replaced F-06's seat-full dialog): 4,900 credits, with 6,350 to spend, or 4,350 (550 short, the top-up leads).
    case 'OQ-ST1':
    case 'OQ-ST2':
      screen = (
        <Team
          over={
            <LimitSheetModal
              open
              view={sheetViewOf({
                kind: 'seat',
                total: 4900,
                balance: props.id === 'OQ-ST1' ? 6350 : 4350,
              })}
              busy={false}
              failure={null}
              addons={{ products: null, storage: null }}
              onUse={nothing}
              onUpgrade={nothing}
              onTopUp={nothing}
              onAddons={nothing}
              onClose={nothing}
            />
          }
        />
      );
      break;
    // OQ-ST3 (the owner, 2026-12-25): a trial's seats full: a plan only, over the team.
    case 'OQ-ST3':
      screen = (
        <Team
          over={
            <TrialLimitSheet
              open
              {...trialSheetOf({ kind: 'seat', count: 1 })}
              onPlan={nothing}
              onClose={nothing}
            />
          }
        />
      );
      break;
  }
  return <HubContext.Provider value={PREVIEW_HUB}>{screen}</HubContext.Provider>;
}
