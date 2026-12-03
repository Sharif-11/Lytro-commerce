'use client';

import { useEffect, useState } from 'react';

// FC-15: the confirmation code Meta shows the person, read in the browser so the page itself never reads its query
// (the edge keeps pages whatever their query, test/edge-guards).
export function DeletionCode({ label }: { label: string }): React.JSX.Element | null {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    const given = new URLSearchParams(window.location.search).get('code');
    setCode(given && /^[a-f0-9]{8,64}$/.test(given) ? given : null);
  }, []);
  if (!code) return null;
  return (
    <p>
      {label}: <code>{code}</code>
    </p>
  );
}
