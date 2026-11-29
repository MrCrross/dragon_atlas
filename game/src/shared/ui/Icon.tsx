import type { ReactNode } from 'react';

const paths: Record<string, ReactNode> = {
  trash: <path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7" />,
  upgrade: <path d="m5 10 7-7 7 7M12 3v18" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  settings: (
    <>
      <path d="m10 3-.5 2.5-1.4.8-2.4-.8-2 3.5 1.9 1.7v2.6L3.7 15l2 3.5 2.4-.8 1.4.8L10 21h4l.5-2.5 1.4-.8 2.4.8 2-3.5-1.9-1.7v-2.6L20.3 9l-2-3.5-2.4.8-1.4-.8L14 3z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  move: (
    <>
      <path d="M12 2v20M2 12h20M8.5 5.5 12 2l3.5 3.5M8.5 18.5 12 22l3.5-3.5M5.5 8.5 2 12l3.5 3.5m13-7L22 12l-3.5 3.5" />
    </>
  ),
  map: (
    <>
      <path d="m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15" />
    </>
  ),
  home: (
    <>
      <path d="m2 19 6-11 3 4 4-8 7 15zM5.5 12.5 8 14l2-2m3-4 2 2 2-2M3 22h18" />
    </>
  ),
  book: (
    <>
      <path d="M12 6C9 3 5 3 2 4v15c4-1 7-1 10 2 3-3 6-3 10-2V4c-3-1-7-1-10 2zm0 0v15M5 8h3m-3 4h3m8-4h3m-3 4h3" />
    </>
  ),
  egg: (
    <>
      <path d="M19.5 15c0 4.5-3.3 7-7.5 7s-7.5-2.5-7.5-7S8.5 2 12 2s7.5 8.5 7.5 13Z" />
      <path d="m7 13 3 1 2-3 3 2 3-2" />
    </>
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="9.3" />
      <path d="m16.5 7.5-3 6-6 3 3-6zM12 1v2m0 18v2M1 12h2m18 0h2" />
    </>
  ),
  coin: (
    <>
      <circle cx="12" cy="12" r="9" fill="#e9bd55" stroke="#977534" />
      <circle cx="12" cy="12" r="6.4" stroke="#ad873b" />
      <path d="m12 7 2.9 5-2.9 5-2.9-5z" fill="#fff1ac" stroke="#a17c32" strokeWidth="1" />
    </>
  ),
  food: (
    <>
      <path
        d="M4 21 18 7m-8 8C6 15 5 12 5 9c4 0 6 2 5 6zm4-4c-4 0-5-3-5-6 4 0 6 2 5 6zm0 0c0 4 3 5 6 5 0-4-2-6-6-5zm-4 4c0 4 3 5 6 5 0-4-2-6-6-5zm7-6c-1-4 1-6 4-7 1 4 0 6-4 7Z"
        fill="#eab86d"
        stroke="#916733"
      />
    </>
  ),
  arrowRight: (
    <>
      <path d="M4 12h15m-6-6 6 6-6 6" />
    </>
  ),
  arrowUpRight: (
    <>
      <path d="M5 19 19 5M7 5h12v12" />
    </>
  ),
  chevronLeft: (
    <>
      <path d="m15 5-7 7 7 7" />
    </>
  ),
  chevronRight: (
    <>
      <path d="m9 5 7 7-7 7" />
    </>
  ),
  check: (
    <>
      <path d="m4 12 5 5L20 6" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10" width="14" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2" />
    </>
  ),
  leaf: (
    <>
      <path d="M20 3c-6 1-11 1-14 5-3 4-2 9 1 11s9 0 11-5c1-3 1-7 2-11ZM4 21l11-13" />
    </>
  ),
  flame: (
    <>
      <path d="M13 2c1 5-3 6-2 10 2-1 4-4 4-6 5 5 7 11 2 15-3 2-9 1-11-3-3-5 1-9 3-11-1 5 2 5 2 3-1-3 0-5 2-8Z" />
    </>
  ),
  water: (
    <>
      <path d="M12 2c-2 5-8 10-8 14a8 8 0 0 0 16 0c0-4-6-9-8-14Zm-4 14c0 2 1 3 3 4" />
    </>
  ),
  spark: (
    <>
      <path d="m12 2 2.4 7.4L22 12l-7.6 2.6L12 22l-2.4-7.4L2 12l7.6-2.6Z" />
    </>
  ),
  chest: (
    <>
      <path d="M3 10c0-4 2-6 5-6h8c3 0 5 2 5 6v9H3zm0 0h18m-13-6v6m8-6v6" />
      <rect x="10" y="9" width="4" height="5" rx=".5" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6v6l4 2" />
    </>
  ),
  crystal: (
    <>
      <path d="m12 2 7 6-2 10-5 4-5-4L5 8z" fill="#a6dfd5" stroke="#457b75" />
      <path d="m12 2 3 7-3 13-3-13z" fill="#7db7b2" stroke="#457b75" />
      <path d="m5 8 4 1 6 0 4-1m-7-6-3 7" stroke="#e6fbdf" />
    </>
  ),
  pin: (
    <>
      <path d="M19 10c0 5-7 11-7 11s-7-6-7-11a7 7 0 0 1 14 0Z" />
      <circle cx="12" cy="10" r="2" />
    </>
  ),
  swords: (
    <>
      <path d="m3 3 5 1 11 13-2 2L4 8zm18 0-5 1-5 6m-3 3-5 5 3 3 5-6m3 3 5-5m-1 5 3 3M3 15l6 6" />
    </>
  ),
  heart: (
    <>
      <path d="M12 21C7 17 2 13 2 8c0-6 8-8 10-2 3-6 10-4 10 2 0 5-5 9-10 13Z" />
    </>
  ),
  speed: (
    <>
      <path d="m13 2-9 12h7l-1 8 10-13h-8z" />
    </>
  ),
  plus: (
    <>
      <path d="M12 4v16M4 12h16" />
    </>
  ),
  close: (
    <>
      <path d="m5 5 14 14M19 5 5 19" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M2 21v-3a7 7 0 0 1 14 0v3m0-16a3 3 0 0 1 0 6m2 3c3 1 4 3 4 6" />
    </>
  ),
  skipForward: (
    <>
      <path d="m4 4 12 8L4 20zM20 4v16" />
    </>
  ),
  shield: (
    <>
      <path d="m12 2 8 4v6c0 5-4 8-8 10-4-2-8-5-8-10V6z" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2" />
    </>
  ),
  flag: (
    <>
      <path d="M5 22V3c4-3 8 3 15 0l-2 5 2 4c-7 3-11-3-15 0" />
    </>
  ),
};

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg
      className="icon"
      aria-hidden="true"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name] ?? paths.spark}
    </svg>
  );
}
