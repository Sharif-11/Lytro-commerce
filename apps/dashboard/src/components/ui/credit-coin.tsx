/**
 * The credit icon, option B (docs/CREDIT-ICON.md; the owner 2026-12-12, "use two coin icon as credit"): two coins as an
 * outline in the current text colour, the same as docs/brand/lytro-credit-coins.svg. It goes before a credit NUMBER,
 * never in place of the word in a sentence. Hidden from screen readers, whose words name the credits.
 */
export function CreditCoin({
  size,
  className,
}: {
  /** Its width and height in px, as the sketch's `ciIcon(kind, px)`. */
  size: number;
  className?: string;
}): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={`inline-block flex-none ${className ?? ''}`}
    >
      <circle cx="8" cy="8" r="6" />
      <path d="M18.09 10.37A6 6 0 1 1 10.34 18" />
      <path d="M7 6h1v4" />
      <path d="m16.71 13.88.7.71-2.82 2.82" />
    </svg>
  );
}

/**
 * A credit number as the sketch draws it where the coin stands for the word (history lines, buy buttons): its sign, the
 * coin, the figure; the word stays for screen readers and for the page's text ("−2,000 ক্রেডিট").
 */
export function CreditFigure({
  text,
  size,
  coinClassName,
}: {
  /** `credits()` or `signedCredits()`'s words: "−2,000 ক্রেডিট", "9,900 credits". */
  text: string;
  size: number;
  coinClassName?: string;
}): React.JSX.Element {
  const found = /^([+−-]?)([0-9][0-9,.]*)(\s.*)?$/.exec(text);
  if (!found) return <>{text}</>;
  const [, sign = '', figure = '', word = ''] = found;
  return (
    <span className="inline-flex items-center whitespace-nowrap">
      {sign}
      <CreditCoin size={size} className={coinClassName} />
      {figure}
      {word ? <span className="sr-only">{word}</span> : null}
    </span>
  );
}

/**
 * A buy button's words with the coin (sketch `ci-buy-b`): "কিনুন ·", 8 px, then [coin 18] 5 px "9,900"; `words` is the
 * button's own line without its amount ("কিনুন · "), `amount` its credits ("9,900 ক্রেডিট").
 */
export function buyLabel(words: string, amount: string): React.JSX.Element {
  return (
    <>
      {words.trim()}
      <CreditFigure text={amount} size={18} coinClassName="mr-[5px]" />
    </>
  );
}
