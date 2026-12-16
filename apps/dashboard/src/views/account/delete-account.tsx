import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { useErrorText } from '@/hooks/use-error-text';
import { tenantSession } from '@/session/tenant-session';

// PLAY-RELEASE-PLAN §1.1 case 17: the web dashboard's Account › delete, the same server routes and rules as the app's
// DL-01 to DL-11, with the app's words. Not sketched for the web: a card at the foot of the Account page and one dialog
// (the owner's note to keep it minimal, 2026-12-15). Bangla only, as the app's DL screens are.

interface DeletionView {
  role: 'owner' | 'staff' | 'none';
  deletesAt: string | null;
  shops: { name: string; slug: string }[];
  staffCount: number;
  to: string | null;
}

const MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

/** "22 ডিসেম্বর", in Dhaka. */
function day(iso: string): string {
  const dhaka = new Date(new Date(iso).getTime() + 6 * 3_600_000);
  return `${String(dhaka.getUTCDate())} ${MONTHS[dhaka.getUTCMonth()] ?? ''}`;
}

/** The card and its dialog: explain, send the code, type it, done (the session has ended: back to sign-in). */
export function DeleteAccountCard({ staff }: { staff: boolean }): React.JSX.Element {
  const navigate = useNavigate();
  const errorText = useErrorText();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'explain' | 'code' | 'done'>('explain');
  const [agreed, setAgreed] = useState(false);
  const [code, setCode] = useState('');
  const [done, setDone] = useState<{ deletesAt: string | null } | null>(null);
  const view = useQuery({
    queryKey: ['me', 'deletion'],
    queryFn: () => tenantSession.client.get<DeletionView>('/me/deletion'),
    enabled: open,
  });
  const send = useMutation({
    mutationFn: () => tenantSession.client.post<{ to: string }>('/me/deletion/code'),
    onSuccess: () => {
      setStep('code');
    },
  });
  const confirm = useMutation({
    mutationFn: () =>
      tenantSession.client.post<{ deletesAt: string | null }>('/me/deletion', { code }),
    onSuccess: (answer) => {
      setDone(answer);
      setStep('done');
    },
  });
  const data = view.data;
  const role = staff ? 'staff' : (data?.role ?? 'owner');
  const leave = (): void => {
    tenantSession.clear();
    void navigate({ to: '/sign-in', search: { mode: 'password' } });
  };
  const explain =
    role === 'staff' ? (
      <>
        <p>
          শুধু আপনার স্টাফ লগইন মুছবে, এখনই, সব ডিভাইস থেকে। শপ যেমন আছে তেমন থাকবে; আপনার করা
          অর্ডার আর কাজের হিসাব শপেই থাকবে।
        </p>
        <p className="mt-2">আবার কাজ করতে হলে মালিককে নতুন করে যোগ করতে বলুন।</p>
      </>
    ) : role === 'none' ? (
      <p>এই অ্যাকাউন্টে কোনো শপ নেই। ডিলিট করলে এখনই মুছে যাবে, সব ডিভাইস থেকে।</p>
    ) : (
      <>
        <p>অ্যাকাউন্টের সাথে আপনার এই শপগুলোও মুছে যাবে:</p>
        <ul className="mt-1 mb-2 list-disc pl-5">
          {(data?.shops ?? []).map((shop) => (
            <li key={shop.slug}>
              {shop.name} <span className="text-fg-muted">({shop.slug}.lytro.app)</span>
            </li>
          ))}
        </ul>
        <p>
          শপ এখনই অফলাইন হবে; কাস্টমার অর্ডার দিতে পারবেন না
          {data && data.staffCount > 0
            ? `, আপনার ${String(data.staffCount)} জন স্টাফও আর লগইন করতে পারবেন না`
            : ''}
          ।
        </p>
        <p className="mt-2">
          7 দিন পর প্রোডাক্ট, ছবি, অর্ডার, কাস্টমার, সেটিংস, সব মুছে যাবে; তারপর আর ফেরত আনা যাবে
          না। এর মধ্যে আবার লগইন করে "ডিলিট বাতিল করুন" চাপলেই সব আগের মতো।
        </p>
        <p className="mt-2">
          বাকি ক্রেডিট আর প্ল্যানের দিন ফেরত হবে না। লিট্রোকে করা পেমেন্টের ইনভয়েস আর রেকর্ড আইন
          মেনে রাখতে হয়।
        </p>
        <p className="mt-2 text-fg-muted">
          আগে মেনু › সেটিংস › ডেটা এক্সপোর্ট থেকে অর্ডার আর কাস্টমারের তালিকা নামিয়ে নিন।
        </p>
      </>
    );
  const failure = send.error ?? confirm.error ?? view.error;
  return (
    <Card flush>
      <div className="flex items-center justify-between gap-3 px-4 py-4">
        <div>
          <h3 className="text-[15px] font-semibold text-danger">
            {staff ? 'আমার লগইন ডিলিট করুন' : 'অ্যাকাউন্ট ডিলিট করুন'}
          </h3>
          <p className="text-[13px] text-fg-muted">
            {staff
              ? 'শুধু আপনার লগইন মুছবে; শপ যেমন আছে থাকবে'
              : 'আপনার শপ আর অ্যাকাউন্ট মুছে যাবে'}
          </p>
        </div>
        <Button
          tone="danger"
          size="xs"
          onClick={() => {
            setOpen(true);
            setStep('explain');
            setAgreed(false);
            setCode('');
          }}
        >
          ডিলিট
        </Button>
      </div>
      <Dialog
        open={open}
        title={
          step === 'done'
            ? done?.deletesAt
              ? 'ডিলিট শুরু হয়েছে'
              : role === 'staff'
                ? 'আপনার লগইন মুছে গেছে'
                : 'অ্যাকাউন্ট মুছে গেছে'
            : role === 'staff'
              ? 'লগইন ডিলিট'
              : 'অ্যাকাউন্ট ডিলিট'
        }
        onClose={() => {
          if (step === 'done') leave();
          else setOpen(false);
        }}
        actions={
          step === 'explain' ? (
            <Button
              tone="danger"
              disabled={!agreed || send.isPending || data?.to == null}
              onClick={() => {
                send.mutate();
              }}
            >
              {`${data?.to ?? ''}-এ কোড পাঠান`}
            </Button>
          ) : step === 'code' ? (
            <Button
              tone="danger"
              disabled={code.length < 6 || confirm.isPending}
              onClick={() => {
                confirm.mutate();
              }}
            >
              {role === 'staff' ? 'লগইন ডিলিট করুন' : 'অ্যাকাউন্ট ডিলিট করুন'}
            </Button>
          ) : (
            <Button onClick={leave}>ঠিক আছে</Button>
          )
        }
      >
        {step === 'explain' ? (
          <div className="text-[14px] leading-6">
            {explain}
            <label className="mt-3 flex items-start gap-2">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(event) => {
                  setAgreed(event.target.checked);
                }}
              />
              <span>
                {role === 'owner' ? 'বুঝেছি, 7 দিন পর সব মুছে যাবে।' : 'বুঝেছি, এখনই মুছে যাবে।'}
              </span>
            </label>
          </div>
        ) : step === 'code' ? (
          <div className="text-[14px] leading-6">
            <p>{`${data?.to ?? ''} নম্বরে 6 সংখ্যার একটি কোড পাঠানো হয়েছে।`}</p>
            <input
              className="mt-3 w-full rounded-[10px] border border-line-strong px-3 py-2 text-center text-[20px] tracking-[0.4em]"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              aria-label="কোড"
              value={code}
              onChange={(event) => {
                setCode(event.target.value.replace(/\D/g, ''));
              }}
            />
          </div>
        ) : (
          <p className="text-[14px] leading-6">
            {done?.deletesAt
              ? `${(data?.shops ?? []).map((shop) => shop.name).join(' আর ')} এখন অফলাইন। ${day(done.deletesAt)} সব মুছে যাবে। মত বদলালে এর আগে এই নম্বরে লগইন করে বাতিল করুন।`
              : 'এই লগইন দিয়ে আর ঢোকা যাবে না।'}
          </p>
        )}
        {failure && step !== 'done' ? (
          <span className="mt-2 block text-danger">{errorText(failure)}</span>
        ) : null}
      </Dialog>
    </Card>
  );
}
