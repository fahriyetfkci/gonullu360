import { useEffect, useState } from 'react';
import { getPlatformAccess } from './platformApi';

// Giriş yapan yönetici platform yöneticisi (süper admin) mi?
// Sonuç: 'loading' | true | false. Sunucuya ulaşılamazsa normal STK paneli açılır.
// Kontrol bitene kadar 'loading' döner; böylece STK paneli bir anlığına bile görünmez.
export function usePlatformAccess(enabled) {
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    getPlatformAccess()
      .then(data => { if (active) setResult(Boolean(data?.isSuperAdmin)); })
      .catch(() => { if (active) setResult(false); });
    return () => { active = false; setResult(null); };
  }, [enabled]);

  if (!enabled) return false;
  return result === null ? 'loading' : result;
}
