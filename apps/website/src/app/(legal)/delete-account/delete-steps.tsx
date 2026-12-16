'use client';

import { useState, type SyntheticEvent } from 'react';
import type { Language } from '@/lib/i18n/language';
import { checkDeletionCode, confirmDeletion, sendDeletionCode } from './actions';
import { fill, type DeleteWords } from './words';

type Role = 'owner' | 'staff' | 'none';

interface Checked {
  role: Role;
  shops: { name: string; slug: string }[];
  staffCount: number;
  shopName: string | null;
  ticket: string;
}

type Step =
  | { name: 'phone' }
  | { name: 'code'; phone: string }
  | { name: 'what'; phone: string; checked: Checked }
  | { name: 'done'; checked: Checked; deletesAt: string | null };

const DELETION_DAYS = 7;

/** The phone as the backend takes it: 11 digits from 01 (a leading +880 or 880 is the same number). */
function phoneOf(typed: string): string | null {
  const digits = typed.replace(/\D/g, '');
  const local = digits.startsWith('880')
    ? `0${digits.slice(3)}`
    : digits.startsWith('1')
      ? `0${digits}`
      : digits;
  return /^01\d{9}$/.test(local) ? local : null;
}

/** lytro.app/delete-account's steps (sketch lytro-site-pages.html #delete): phone, code, what goes, done. */
export function DeleteSteps({ words, language }: { words: DeleteWords; language: Language }) {
  const [step, setStep] = useState<Step>({ name: 'phone' });
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const locale = language === 'bn' ? 'bn-BD' : 'en-GB';
  const day = (iso: string) =>
    new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'long',
      timeZone: 'Asia/Dhaka',
    }).format(new Date(iso));
  const plannedDay = () => day(new Date(Date.now() + DELETION_DAYS * 86_400_000).toISOString());
  const number = (value: number) => value.toLocaleString(locale);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  }

  function onPhone(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = new FormData(event.currentTarget).get('phone');
    const phone = phoneOf(typeof typed === 'string' ? typed : '');
    if (phone === null) {
      setProblem(words.phoneWrong);
      return;
    }
    void run(async () => {
      const answer = await sendDeletionCode(phone);
      if (!answer.ok) setProblem(answer.message ?? words.failed);
      else setStep({ name: 'code', phone });
    });
  }

  function onCode(event: SyntheticEvent<HTMLFormElement>, phone: string) {
    event.preventDefault();
    const typed = new FormData(event.currentTarget).get('code');
    const code = (typeof typed === 'string' ? typed : '').replace(/\D/g, '');
    void run(async () => {
      const answer = await checkDeletionCode(phone, code);
      if (!answer.ok) setProblem(answer.message ?? words.failed);
      else {
        setAgreed(false);
        setStep({ name: 'what', phone, checked: answer.data as Checked });
      }
    });
  }

  function onConfirm(checked: Checked) {
    void run(async () => {
      const answer = await confirmDeletion(checked.ticket);
      if (!answer.ok) setProblem(answer.message ?? words.failed);
      else
        setStep({
          name: 'done',
          checked,
          deletesAt: (answer.data as { deletesAt: string | null }).deletesAt,
        });
    });
  }

  const error = problem ? (
    <p className="del-err" role="alert">
      {problem}
    </p>
  ) : null;

  if (step.name === 'phone') {
    return (
      <form className="del-pane del-card" id="d-phone" noValidate onSubmit={onPhone}>
        <h2>{words.title}</h2>
        <p className="del-sub">{words.lead}</p>
        <div className="del-field">
          <label htmlFor="del-phone-in">{words.phone}</label>
          <div className="del-phone">
            <span className="cc">🇧🇩 +880</span>
            <input
              id="del-phone-in"
              name="phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="1XXXXXXXXX"
              maxLength={14}
            />
          </div>
        </div>
        {error}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {words.sendCode}
        </button>
        <p className="del-legal">{words.inApp}</p>
      </form>
    );
  }

  if (step.name === 'code') {
    return (
      <form
        className="del-pane del-card"
        id="d-code"
        noValidate
        onSubmit={(event) => {
          onCode(event, step.phone);
        }}
      >
        <button
          type="button"
          className="btn del-link"
          onClick={() => {
            setStep({ name: 'phone' });
          }}
        >
          ← {words.changeNumber}
        </button>
        <h2>{words.codeTitle}</h2>
        <p className="del-sub">
          {words.codeSent} <b className="num">{step.phone}</b>
        </p>
        <div className="del-field">
          <label htmlFor="del-code-in">{words.code}</label>
          <input
            id="del-code-in"
            name="code"
            className="del-otp"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
          />
        </div>
        <div className="del-resend">{words.noCode}</div>
        {error}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {words.verify}
        </button>
      </form>
    );
  }

  if (step.name === 'what') {
    const { checked } = step;
    const agree = (text: string) => (
      <label className="del-agree">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(event) => {
            setAgreed(event.target.checked);
          }}
        />
        <span>{text}</span>
      </label>
    );
    const keep = (
      <a href="/" className="btn del-link del-keep">
        {checked.role === 'staff' ? words.keepLogin : words.keep}
      </a>
    );
    if (checked.role === 'owner') {
      return (
        <div className="del-pane del-card" id="d-owner">
          <h2>{words.ownerTitle}</h2>
          <p className="del-sub">{words.ownerLead}</p>
          <div className="del-shops">
            {checked.shops.map((shop) => (
              <div key={shop.slug}>
                <span className="ic">▣</span>
                <div>
                  <b>{shop.name}</b>
                  <span>{shop.slug}.lytro.app</span>
                </div>
              </div>
            ))}
          </div>
          <div className="del-list">
            <Row
              red
              title={words.offlineTitle}
              text={
                checked.staffCount > 0
                  ? fill(words.offline, { count: number(checked.staffCount) })
                  : words.offlineNoStaff
              }
            />
            <Row red title={fill(words.goneTitle, { date: plannedDay() })} text={words.gone} />
            <Row title={words.undoTitle} text={words.undo} />
            <Row title={words.refundTitle} text={words.refund} />
            <Row title={words.keptTitle} text={words.kept} />
          </div>
          <p className="del-tip">{words.exportTip}</p>
          {agree(words.agreeOwner)}
          {error}
          <button
            type="button"
            className="btn del-danger"
            disabled={!agreed || busy}
            onClick={() => {
              onConfirm(checked);
            }}
          >
            {words.deleteAccount}
          </button>
          {keep}
        </div>
      );
    }
    const shop = checked.shopName ?? '';
    return (
      <div className="del-pane del-card" id={checked.role === 'staff' ? 'd-staff' : 'd-none'}>
        <h2>{checked.role === 'staff' ? words.staffTitle : words.noneTitle}</h2>
        {checked.role === 'staff' ? (
          <>
            <p className="del-sub">{fill(words.staffLead, { shop })}</p>
            <div className="del-list">
              <Row title={words.staffOnlyTitle} text={fill(words.staffOnly, { shop })} />
              <Row red title={words.staffNowTitle} text={words.staffNow} />
            </div>
          </>
        ) : (
          <p className="del-sub">{words.none}</p>
        )}
        {agree(checked.role === 'staff' ? words.agreeStaff : words.agreeNone)}
        {error}
        <button
          type="button"
          className="btn del-danger"
          disabled={!agreed || busy}
          onClick={() => {
            onConfirm(checked);
          }}
        >
          {checked.role === 'staff' ? words.deleteLogin : words.deleteAccount}
        </button>
        {keep}
      </div>
    );
  }

  const { checked, deletesAt } = step;
  const owner = checked.role === 'owner' && deletesAt !== null;
  const shops = checked.shops.map((shop) => shop.name).join(words.and);
  return (
    <div className="del-pane del-card" id={owner ? 'd-done' : 'd-staff-done'}>
      <div className="del-done">
        <div className={owner ? 'ok red' : 'ok'}>{owner ? '◷' : '✓'}</div>
        <h2>
          {owner
            ? words.doneTitle
            : checked.role === 'staff'
              ? words.staffDoneTitle
              : words.noneDoneTitle}
        </h2>
        <p className="del-muted">
          {owner
            ? fill(words.done, { shops, date: day(deletesAt) })
            : checked.role === 'staff'
              ? fill(words.staffDone, { shop: checked.shopName ?? '' })
              : words.noneDone}
        </p>
      </div>
      <a href="/" className="btn btn-outline">
        {words.back}
      </a>
    </div>
  );
}

function Row({ title, text, red = false }: { title: string; text: string; red?: boolean }) {
  return (
    <div>
      <span className={red ? 'ic red' : 'ic'}>{red ? '!' : '•'}</span>
      <b>{title}</b>
      <small>{text}</small>
    </div>
  );
}
