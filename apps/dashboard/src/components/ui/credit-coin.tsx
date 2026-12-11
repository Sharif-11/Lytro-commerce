/**
 * The credit icon, option A (docs/CREDIT-ICON.md; the owner chose it 2026-12-11, "use the coin icon please"): an amber
 * coin (accent-500, accent-700 rim) carrying the Lytro mark in brand-900, the same as docs/brand/lytro-credit-coin.svg.
 * It goes before a credit NUMBER, never in place of the word in a sentence. Full colour on any background; hidden from
 * screen readers, whose words name the credits.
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
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className={`inline-block flex-none ${className ?? ''}`}
    >
      <circle cx="32" cy="32" r="29" fill="#F2A516" stroke="#9A6004" strokeWidth="4" />
      <circle
        cx="32"
        cy="32"
        r="21.5"
        fill="none"
        stroke="#9A6004"
        strokeOpacity=".28"
        strokeWidth="2"
      />
      <path
        d="M15 15V49H31L49 29"
        transform="translate(32 33) scale(.56) translate(-32 -32)"
        fill="none"
        stroke="#063B38"
        strokeWidth="10"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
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
 * A buy button's words with the coin (sketch `ci-buy-a`): "কিনুন ·", 8 px, then [coin 18] 5 px "9,900"; `words` is the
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
