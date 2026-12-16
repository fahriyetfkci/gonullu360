// STK başkanı panelinde kullanılan çizgi (outline) ikonlar.
// Harici bir ikon kütüphanesi eklememek için SVG yolları burada tutulur.
const PATHS = {
  home: 'M5 12H3l9-9 9 9h-2 M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7 M9 21v-6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v6',
  users: 'M5 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2 M16 3.13a4 4 0 0 1 0 7.75 M21 21v-2a4 4 0 0 0-3-3.85',
  map: 'M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3V7 M9 4v13 M15 7v13',
  calendar: 'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7z M16 3v4 M8 3v4 M4 11h16',
  form: 'M14 3v4a1 1 0 0 0 1 1h4 M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z M9 9h1 M9 13h6 M9 17h6',
  clipboard: 'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2 M11 3h2a2 2 0 0 1 0 4h-2a2 2 0 0 1 0-4z M9 12h6 M9 16h6',
  send: 'M10 14L21 3 M21 3l-6.5 18a.55.55 0 0 1-1 0L10 14 3 10.5a.55.55 0 0 1 0-1L21 3',
  key: 'M15 9h.01 M16.56 3.84l3.6 3.6a2.88 2.88 0 0 1 0 4.07l-2.64 2.64a2.88 2.88 0 0 1-4.07 0l-.3-.3-6.56 6.56a2 2 0 0 1-1.41.59H4a1 1 0 0 1-1-1v-1.17a2 2 0 0 1 .59-1.42L4 17h2v-2h2v-2l2.14-2.14-.3-.3a2.88 2.88 0 0 1 0-4.07l2.64-2.64a2.88 2.88 0 0 1 4.07 0z',
  shield: 'M12 3a12 12 0 0 0 8.5 3A12 12 0 0 1 12 21 12 12 0 0 1 3.5 6 12 12 0 0 0 12 3',
  settings: 'M12 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M4 6h8 M16 6h4 M6 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M4 12h2 M10 12h10 M15 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M4 18h11 M19 18h1',
  logout: 'M14 8V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2v-2 M9 12h12l-3-3 M18 15l3-3',
  search: 'M3 10a7 7 0 1 0 14 0a7 7 0 1 0-14 0 M21 21l-6-6',
  moon: 'M12 3h.39a7.5 7.5 0 0 0 7.92 12.45A9 9 0 1 1 12 3z',
  sun: 'M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M3 12h1 M12 3v1 M20 12h1 M12 20v1 M5.6 5.6l.7.7 M18.4 5.6l-.7.7 M17.7 17.7l.7.7 M6.3 17.7l-.7.7',
  bell: 'M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3H4a4 4 0 0 0 2-3v-3a7 7 0 0 1 4-6 M9 17v1a3 3 0 0 0 6 0v-1',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
  x: 'M18 6L6 18 M6 6l12 12',
  pin: 'M9 11a3 3 0 1 0 6 0a3 3 0 0 0-6 0 M17.66 16.66l-4.25 4.24a2 2 0 0 1-2.82 0l-4.25-4.24a8 8 0 1 1 11.32 0z',
  activity: 'M3 12h4l3 8 4-16 3 8h4',
  building: 'M3 21h18 M9 8h1 M9 12h1 M9 16h1 M14 8h1 M14 12h1 M14 16h1 M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16',
  chevronRight: 'M9 6l6 6-6 6',
  chevronLeft: 'M15 6l-6 6 6 6',
  download: 'M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2 M7 11l5 5 5-5 M12 4v12',
  upload: 'M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2 M7 9l5-5 5 5 M12 4v12',
  info: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0 M12 9h.01 M11 12h1v4h1',
};

export default function StkIcon({ name, size = 20, className, strokeWidth = 1.8 }) {
  const d = PATHS[name];
  if (!d) return null;
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={d} />
    </svg>
  );
}
