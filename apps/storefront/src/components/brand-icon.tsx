'use client';

import { useId } from 'react';

// The official marks (Simple Icons, CC0): WhatsApp's speech-bubble phone and Messenger's bolt bubble, as their owners
// draw them, so a shopper knows them at a glance.
const WHATSAPP =
  'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z';
const MESSENGER =
  'M.001 11.639C.001 4.949 5.241 0 12.001 0S24 4.95 24 11.639c0 6.689-5.24 11.638-12 11.638-1.21 0-2.38-.16-3.47-.46a.96.96 0 00-.64.05l-2.39 1.05a.96.96 0 01-1.35-.85l-.07-2.14a.97.97 0 00-.32-.68A11.39 11.389 0 01.002 11.64zm8.32-2.19l-3.52 5.6c-.35.53.32 1.139.82.75l3.79-2.87c.26-.2.6-.2.87 0l2.8 2.1c.84.63 2.04.4 2.6-.48l3.52-5.6c.35-.53-.32-1.13-.82-.75l-3.79 2.87c-.25.2-.6.2-.86 0l-2.8-2.1a1.8 1.8 0 00-2.61.48z';

/** WhatsApp's own green. */
export const WHATSAPP_GREEN = '#25D366';

/**
 * Small-fixes batch 4 (the owner, 2026-12-02: "BOTH ICON MUST LOOK LIKE REAL ICON"): the WhatsApp and Messenger marks,
 * one definition for every place the storefront shows them -- the floating buttons, the buttons by the order form, the
 * footer and menu, the empty pages. WhatsApp is its green, or white on a green button (`onBrand`); Messenger always
 * wears its own blue-to-pink gradient, under an id of its own so many on one page never clash. `className` is the
 * place's icon class, which sizes it (`i` in the shop, `sb-i` in a theme's parts).
 */
export function BrandIcon({
  name,
  onBrand = false,
  className = 'i',
}: {
  name: 'whatsapp' | 'messenger';
  onBrand?: boolean;
  className?: string;
}) {
  const gradient = `ms${useId().replace(/[^A-Za-z0-9_-]/g, '')}`;
  if (name === 'whatsapp') {
    return (
      <svg className={`${className} brand`} viewBox="0 0 24 24" aria-hidden="true">
        <path fill={onBrand ? '#fff' : WHATSAPP_GREEN} d={WHATSAPP} />
      </svg>
    );
  }
  return (
    <svg className={`${className} brand`} viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <radialGradient id={gradient} cx="19%" cy="99%" r="109%">
          <stop offset="0" stopColor="#0099FF" />
          <stop offset=".61" stopColor="#A033FF" />
          <stop offset=".93" stopColor="#FF5280" />
          <stop offset="1" stopColor="#FF7061" />
        </radialGradient>
      </defs>
      <path fill={`url(#${gradient})`} d={MESSENGER} />
    </svg>
  );
}
