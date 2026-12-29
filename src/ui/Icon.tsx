// The 20 px drawing area leaves space for round joins at small display sizes.
const rename = 'M4 20h4L21 7l-4-4L4 16Zm10-14 4 4M12 20h9'
const paths: Record<string, string> = {
  pencil:
    'M3 21l1.5-6L16.7 2.8a1.8 1.8 0 0 1 2.5 0l2 2a1.8 1.8 0 0 1 0 2.5L9 19.5 3 21Zm1.5-6L9 19.5M14 5.5l4.5 4.5',
  ink: 'M3 21l3-12 8-4 5 5-4 8-12 3Zm0 0 6.5-6.5M14 5l2.5-2.5 5 5L19 10M13 13a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  brush: 'M9 13C12 8 19 2 21 3s-5 10-9 13Zm0 0c-7 0-3 6-7 7 6 2 10 0 10-4M12 9l4 4',
  airbrush:
    'M8 12l3-3h9l2 2-2 2h-9l-3-1ZM14 9V6m-2 0h4m2 7-2 7h-4l1-7M3 7h.1M5.5 11h.1M2 13h.1M5 16h.1',
  watercolor:
    'M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13ZM5.3 14c3.5-5 8 4 13.3-1M9 17q1 2 3 2',
  marker: 'M4 18v-4L15 3a2 2 0 0 1 3 0l3 3a2 2 0 0 1 0 3L10 20H6Zm0 0-2 3h5M9 9l6 6M5 13l6 6',
  eraser:
    'M9 21 2.8 14.8a2 2 0 0 1 0-2.8l9.1-9.1a2 2 0 0 1 2.8 0l6.4 6.4a2 2 0 0 1 0 2.8L12.2 21H9Zm-2.5-13 9.3 9.3M12 21h9',
  bucket:
    'M3 12 12 3l8 8-9 9a2 2 0 0 1-3 0l-5-5a2 2 0 0 1 0-3ZM4 12h15M6 2l6 7m9 6c-1 2-2 3-2 4a2 2 0 0 0 4 0c0-1-1-2-2-4Z',
  picker: 'M3 21l1-5 9-9 4 4-9 9-5 1ZM11 5l8 8m-5.5-5.5L18 3a2.1 2.1 0 1 1 3 3l-4.5 4.5M7 13h7',
  select: 'M3 7V4h3m4 0h4m4 0h3v3m0 4v2m0 4v3h-3m-4 0h-4m-4 0H3v-3m0-4v-2',
  lasso:
    'M7 17C4 16 2 14 2 11 2 6 7 3 13 3c5 0 9 3 9 7 0 5-6 8-11 8m0-1a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm-.5 2c1 3 4 3 6 2',
  wand: 'M3 18 14 7l3 3L6 21H3v-3Zm8-8 3 3M6 2v5M3.5 4.5h5M19 2v4m-2-2h4m-2 11v5m-2.5-2.5h5',
  move: 'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3',
  bezier:
    'M2 17h4v4H2Zm16-14h4v4h-4ZM6 19C18 19 6 5 18 5M4 17V7m16 0v10M2 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0Zm16 14a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z',
  line: 'M5.5 18.5 18.5 5.5M2 20a2 2 0 1 0 4 0 2 2 0 1 0-4 0ZM18 4a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z',
  rectangle: 'M3 5h18v14H3Z',
  ellipse: 'M2 12a10 8 0 1 0 20 0 10 8 0 1 0-20 0Z',
  nodes: 'M2 16h4v4H2ZM10 4h4v4h-4Zm8 11h4v4h-4ZM5 16l6-8m2 0 6 7M5 6h5m4 0h5',
  undo: 'M9 4 3 10l6 6M3 10h11a7 7 0 0 1 7 7v2',
  redo: 'M15 4l6 6-6 6m6-6H10a7 7 0 0 0-7 7v2',
  zoomIn: 'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0Zm12 5 6 6M7 10h6m-3-3v6',
  zoomOut: 'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0Zm12 5 6 6M7 10h6',
  fit: 'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5m4-8h10v8H7Z',
  rotateLeft: 'M3 3v6h6M3 9a9.5 9.5 0 0 1 18 4.5M5 16l6-6 6 6-6 6Z',
  rotateRight: 'M21 3v6h-6m6 0A9.5 9.5 0 0 0 3 13.5M7 16l6-6 6 6-6 6Z',
  flipX: 'M12 2v3m0 5v4m0 5v3M8 5 2 18h6ZM16 5l6 13h-6Z',
  flipY: 'M2 12h3m5 0h4m5 0h3M5 8l13-6v6ZM5 16l13 6v-6Z',
  grid: 'M3 3h18v18H3Zm6 0v18m6-18v18M3 9h18M3 15h18',
  sun: 'M7.5 12a4.5 4.5 0 1 0 9 0 4.5 4.5 0 1 0-9 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  moon: 'M20.5 15A9 9 0 0 1 9 3.5a9 9 0 1 0 11.5 11.5Z',
  eye: 'M2 12Q6 5 12 5t10 7q-4 7-10 7T2 12ZM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0Z',
  hidden:
    'M3 3l18 18M9 5.5Q17 3 22 12q-1 2-3 3.5M5 8.5Q3 10 2 12q5 9 13 6.5M9 10a3.5 3.5 0 0 0 5 5',
  lock: 'M5 10h14v11H5Zm3 0V7a4 4 0 0 1 8 0v3m-4 5v2',
  unlock: 'M5 10h14v11H5Zm3 0V7a4 4 0 0 1 8 0m-4 8v2',
  raster: 'M3 3h5v5H3Zm0 8h5v5H3Zm8-8h5v5h-5Zm0 8h5v5h-5Zm7 6h3v4h-3Zm1-14h2v5h-2ZM3 19h5v2H3Z',
  vector: 'M3 3h5v5H3Zm13 13h5v5h-5ZM5.5 8v5a5.5 5.5 0 0 0 5.5 5.5h5M8 5.5h9m0 0-3-3m3 3-3 3',
  group: 'M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 10h18',
  copy: 'M8 8h13v13H8ZM4 16H3V3h13v1',
  remove: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
  reorder: 'M7 20V4L3 8m4-4 4 4m6-4v16l4-4m-4 4-4-4',
  up: 'M12 21V4m-7 7 7-7 7 7',
  down: 'M12 3v17m-7-7 7 7 7-7',
  inside: 'M4 4v9a3 3 0 0 0 3 3h13m-5-5 5 5-5 5',
  out: 'M20 20v-9a3 3 0 0 0-3-3H4m5-5L4 8l5 5',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  collapse: 'M5 15l7-7 7 7',
  expand: 'M5 9l7 7 7-7',
  settings:
    'M3 6h9m5 0h4M3 12h3m5 0h10M3 18h10m5 0h3M12 6a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0ZM6 12a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0Zm7 6a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0Z',
  color:
    'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0Zm6 0a4 4 0 1 0 8 0 4 4 0 1 0-8 0Zm4-10v6M3.3 17l5.2-3m7 0 5.2 3',
  layers: 'M2 7.5 12 2l10 5.5L12 13Zm0 4.5 10 5.5L22 12M2 16.5 12 22l10-5.5',
  history: 'M3 4v6h6m-6 0a9 9 0 1 1 1 7M12 7v6h5',
  navigator: 'M2.5 12a9.5 9.5 0 1 0 19 0 9.5 9.5 0 1 0-19 0ZM17 7l-3 7-7 3 3-7Z',
  swap: 'M3 8h17l-4-4m5 12H4l4 4',
  close: 'M5 5l14 14M5 19 19 5',
  save: 'M4 3h12l5 5v13H3V3Zm4 0v6h7V3M7 21v-7h10v7',
  importImage:
    'M14 4H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-7M2 17l5-5 4 4 4-5 7 7M7 8h.1M19 2v6m-3-3h6',
  open: 'M3 19V5h7l3 3h6v3M3 19l4-8h15l-4 9H3Z',
  file: 'M5 2h9l5 5v15H5Zm9 0v6h5m-7 4v6m-3-3h6',
  renameProject: rename,
  name: rename,
  check: 'M4 12l5 5L20 6',
  chevron: 'M9 5l7 7-7 7',
  palette: 'M12 2a10 10 0 0 0 0 20c4 0 0-6 4-6h2c6 0 5-14-6-14ZM7 10h.4M11 6.5h.4m5 2h.4M6.5 15h.4',
  transform:
    'M3 3h4v4H3Zm14 0h4v4h-4ZM3 17h4v4H3Zm14 0h4v4h-4ZM7 5h10M7 19h10M5 7v10M19 7v10M9 15l6-6m-4 0h4v4',
  cursor: 'M4 2l16 10-7 2-3 7Z',
  pressure: 'M3 20V4m0 16h18M6 16c10 0 4-11 14-11m-9 6h3v3h-3Z',
  hand: 'M7 12V5.5a1.75 1.75 0 0 1 3.5 0V11 3.8a1.75 1.75 0 1 1 3.5 0V11 5a1.75 1.75 0 0 1 3.5 0v7-4a1.75 1.75 0 0 1 3.5 0v7a7 7 0 0 1-7 7h-2c-3 0-5-3-9-9a1.8 1.8 0 0 1 2.5-2.5L7 12Z',
}

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  if (!Object.hasOwn(paths, name)) return null
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}
