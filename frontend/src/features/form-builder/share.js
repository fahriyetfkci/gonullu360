import { useEffect, useState } from "react";

export const formHref = (clientFormId) => `#form/${encodeURIComponent(clientFormId)}`;
export const formUrl = (clientFormId) => `${window.location.origin}/${formHref(clientFormId)}`;

/** Bağlantıyı panoya kopyalar ve kısa süre hangi formun kopyalandığını bildirir. */
export function useCopyLink() {
  const [copiedId, setCopiedId] = useState(null);
  useEffect(() => {
    if (!copiedId) return undefined;
    const timer = setTimeout(() => setCopiedId(null), 2500);
    return () => clearTimeout(timer);
  }, [copiedId]);
  async function copy(clientFormId) {
    try { await navigator.clipboard.writeText(formUrl(clientFormId)); setCopiedId(clientFormId); }
    catch { window.prompt("Bağlantıyı kopyalayın:", formUrl(clientFormId)); }
  }
  return { copiedId, copy };
}
