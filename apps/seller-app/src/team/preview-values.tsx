import { HubContext } from '../hub/hub-context';
import { PREVIEW_HUB } from '../hub/preview-hub';
import type { RoleSummary, SeatUsage, StaffMember } from './model';
import { draftOf } from './rules';
import { RoleBody } from './screens/roles';
import { AddStaffSheet, SeatFullDialog, TeamBody } from './screens/team';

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

/** F-03…F-06 with the sketch's values (LYTRO_PREVIEW builds only; nothing talks to a server). */
export function TeamPreview(props: { id: 'F-03' | 'F-04' | 'F-05' | 'F-06' }): React.JSX.Element {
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
    case 'F-06':
      screen = (
        <Team
          over={
            <SeatFullDialog
              ask={{ kind: 'add' }}
              seats={SEATS}
              canPay
              usage={{
                suggestions: {
                  first: {
                    kind: 'addons',
                    items: [
                      {
                        addonId: 'a1',
                        key: 'seat',
                        name: 'সিট',
                        metric: 'seats',
                        quantity: 1,
                        monthly: 149,
                      },
                    ],
                    monthly: 149,
                  },
                  alternative: null,
                },
              }}
              ready
              onClose={nothing}
              onSeat={nothing}
              onPlans={nothing}
            />
          }
        />
      );
      break;
  }
  return <HubContext.Provider value={PREVIEW_HUB}>{screen}</HubContext.Provider>;
}
