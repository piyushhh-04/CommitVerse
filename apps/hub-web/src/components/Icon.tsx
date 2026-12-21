const paths = {
  arrow: "M4 12h16m-7-7 7 7-7 7",
  external: "M6 18 18 6H7m11 0v11",
  down: "m6 9 6 6 6-6",
  branch:
    "M6 8v8m0 0c0-6 12 0 12-8M9 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0m12 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0M9 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  tag: "M3 4a1 1 0 0 1 1-1h8l9 9-9 9-9-9ZM9 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0",
  terminal: "m4 6 6 6-6 6m9 0h7",
  code: "m7 7-5 5 5 5m10-10 5 5-5 5M14 3l-4 18",
  team: "M15 20v-1a6 5 0 0 0-12 0v1M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0m3-4a4 4 0 0 1 0 8m1 3a6 5 0 0 1 5 5v1",
  repo: "M5 18V5q0-2 2-2h12v18H7a2.5 2.5 0 0 1 0-5h12M9 7v5",
  user: "M20 21a8 6 0 0 0-16 0M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  mail: "M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM3 7l9 6 9-6",
  lock: "M7 10V7a5 5 0 0 1 10 0v3M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2Zm6 5v2",
  at: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0m0-4v6c0 4 6 2 6-2a10 10 0 1 0-5 8.66",
  eye: "M2 12q10-16 20 0-10 16-20 0Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  hide: "M3 3l18 18M8 8q-3 0-6 4 6 10 14 6M11 6q6-2 11 6l-3 4",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  logout: "M10 3H5q-2 0-2 2v14q0 2 2 2h5m-1-9h12l-5-5m5 5-5 5",
  plus: "M12 4v16M4 12h16",
  close: "M5 5l14 14M5 19 19 5",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6",
  copy: "M9 9h12v12H9zM15 6V3H3v12h3",
  check: "M4 12l5 5L20 6",
};
export type IconName = keyof typeof paths;
export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      className="cv-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
