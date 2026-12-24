import type { ReactNode } from 'react'

/** Little things with a face, one per category, in the flat style of the app's cat. Drawn on a 40 × 40 pastel tile. */
const INK = '#33264a'

export function face(y: number) {
  const x = 20
  return <>
    <circle cx={x - 4.2} cy={y} r="1.5" fill={INK} /><circle cx={x + 4.2} cy={y} r="1.5" fill={INK} />
    <path d={`M${x - 1.9} ${y + 1.6}Q${x} ${y + 3.8} ${x + 1.9} ${y + 1.6}`} stroke={INK} strokeWidth="1.3" strokeLinecap="round" fill="none" />
    <circle cx={x - 7} cy={y + 2.2} r="1.5" fill="#ff8fa3" opacity=".65" /><circle cx={x + 7} cy={y + 2.2} r="1.5" fill="#ff8fa3" opacity=".65" />
  </>
}

export interface CategoryArt { readonly tile: string; readonly art: ReactNode }

export const CATEGORY_ART = {
  food: { tile: '#ffe0b8', art: <><path d="M20 6.500C23 6.5 25 8.5 27 12L33.5 24C35.5 28.5 33 33 28.5 33H11.500C7 33 4.5 28.5 6.5 24L13 12C15 8.5 17 6.5 20 6.500Z" fill="#fff" /><path d="M14.5 26.500H25.500V33H14.500Z" fill="#3d4a63" />{face(18.5)}</> },
  daily: { tile: '#c9f1e5', art: <><path d="M12.5 18C12.5 6.5 27.5 6.5 27.5 18" stroke="#1f8a75" strokeWidth="2.6" fill="none" /><path d="M8 16.500H32A1.5 1.5 0 0 1 33.5 18.300L31.3 30A3.5 3.5 0 0 1 27.9 33H12.100A3.5 3.5 0 0 1 8.7 30L6.5 18.300A1.5 1.5 0 0 1 8 16.500Z" fill="#4cc9ad" />{face(23.5)}</> },
  car: { tile: '#ffd5d5', art: <><rect x="9" y="27" width="6" height="6" rx="2" fill="#4a4660" /><rect x="25" y="27" width="6" height="6" rx="2" fill="#4a4660" /><path d="M10.5 18L13.3 10.700A3.5 3.5 0 0 1 16.6 8.500H23.400A3.5 3.5 0 0 1 26.7 10.700L29.5 18Z" fill="#f2656a" /><path d="M14 17L15.7 12.300A1.5 1.5 0 0 1 17.1 11.300H22.900A1.5 1.5 0 0 1 24.3 12.300L26 17Z" fill="#e6f4ff" /><rect x="6.5" y="16.5" width="27" height="13.5" rx="5.5" fill="#f2656a" />{face(21.5)}</> },
  transport: { tile: '#d2f0c9', art: <><path d="M13 34L15.5 29M27 34L24.5 29" stroke="#4a4660" strokeWidth="2.2" strokeLinecap="round" /><rect x="9" y="6" width="22" height="25" rx="7.5" fill="#5bb974" /><rect x="12.5" y="10" width="15" height="7.5" rx="3" fill="#e9f8ff" />{face(22)}</> },
  clothes: { tile: '#ead9ff', art: <><path d="M14.5 7.500C16 11 24 11 25.5 7.500L34 12.5 31 20 27.5 18.500V31.500A1.5 1.5 0 0 1 26 33H14A1.5 1.5 0 0 1 12.5 31.500V18.500L9 20 6 12.500Z" fill="#a77be8" stroke="#a77be8" strokeWidth="1.5" strokeLinejoin="round" />{face(20.5)}</> },
  fun: { tile: '#dcdcff', art: <><path d="M13 11.500H27C33 11.5 35 18 35 24.5 35 30 30 31.5 27.5 27.500L26 25.500H14L12.5 27.500C10 31.5 5 30 5 24.5 5 18 7 11.5 13 11.500Z" fill="#7d83f0" /><path d="M20 6V12" stroke="#7d83f0" strokeWidth="2.2" strokeLinecap="round" /><circle cx="20" cy="6" r="2" fill="#ffb938" />{face(17.5)}</> },
  phone: { tile: '#cfe8ff', art: <><rect x="10.5" y="5" width="19" height="30" rx="5" fill="#3f86d9" /><rect x="12.5" y="8.5" width="15" height="21" rx="2.5" fill="#f3faff" /><circle cx="20" cy="32.3" r="1.3" fill="#cfe8ff" />{face(17.5)}</> },
  health: { tile: '#ffdbe4', art: <><path d="M20 33.500C9 26 5 21 5 15.500A7.7 7.7 0 0 1 20 12 7.7 7.7 0 0 1 35 15.500C35 21 31 26 20 33.500Z" fill="#ff7d95" />{face(18.5)}</> },
  home: { tile: '#d6e2ff', art: <><path d="M9.5 17H30.500V31A2.5 2.5 0 0 1 28 33.500H12A2.5 2.5 0 0 1 9.5 31Z" fill="#fff" /><path d="M18 7.300A3 3 0 0 1 22 7.300L34 17.500A1.8 1.8 0 0 1 32.8 20.700H7.200A1.8 1.8 0 0 1 6 17.500Z" fill="#4c69e0" />{face(25.5)}</> },
  study: { tile: '#ffedb8', art: <><path d="M12 6H28A3 3 0 0 1 31 9V33H12A3.5 3.5 0 0 1 8.5 29.500V9.500A3.5 3.5 0 0 1 12 6Z" fill="#f29a3f" /><path d="M12.5 28H31V31.500H12.500A1.7 1.7 0 0 1 12.5 28Z" fill="#fff" /><path d="M25 6H28.500V13.500L26.750 12 25 13.500Z" fill="#e2504b" />{face(18.5)}</> },
  power: { tile: '#d9ecf7', art: <><rect x="15" y="26" width="10" height="8.5" rx="3" fill="#7f8aa6" /><path d="M20 5A11.5 11.5 0 0 1 27 25.600C26 26.5 25.5 27.3 25.5 28.500H14.500C14.5 27.3 14 26.5 13 25.600A11.5 11.5 0 0 1 20 5Z" fill="#ffcf45" />{face(16.5)}</> },
  party: { tile: '#ffd9ee', art: <><path d="M9.5 21H30.500L28.3 32A2.5 2.5 0 0 1 25.9 34H14.100A2.5 2.5 0 0 1 11.7 32Z" fill="#c98a5b" /><path d="M20 9C25 9 27 12 27.5 14.5 31.5 14.5 33 17 32.5 19.5 32 21.5 30.5 22.5 28.5 22.500H11.500C9.5 22.5 8 21.5 7.5 19.5 7 17 8.5 14.5 12.5 14.5 13 12 15 9 20 9Z" fill="#fff" /><circle cx="20" cy="7.5" r="2.8" fill="#ef4f62" />{face(16.5)}</> },
  gift: { tile: '#ffdccb', art: <><path d="M20 12C14 4 9.5 7.5 12 12ZM20 12C26 4 30.5 7.5 28 12Z" fill="#ffc53d" stroke="#ffc53d" strokeWidth="1.5" strokeLinejoin="round" /><rect x="8.5" y="16" width="23" height="17.5" rx="3" fill="#ff7a59" /><rect x="6.5" y="11.5" width="27" height="6" rx="2.2" fill="#ffc53d" />{face(24)}</> },
  umbrella: { tile: '#cdeaf5', art: <><path d="M20 20V31A3.2 3.2 0 0 0 26.4 31" stroke="#4a4660" strokeWidth="2.4" strokeLinecap="round" fill="none" /><path d="M20 6C29 6 35 13 35 22.5 32.5 20.5 29.5 20.5 27.5 22.5 25.5 20.5 22.5 20.5 20 22.5 17.5 20.5 14.5 20.5 12.5 22.5 10.5 20.5 7.5 20.5 5 22.5 5 13 11 6 20 6Z" fill="#3fa9cf" />{face(14)}</> },
  tax: { tile: '#dfe4ef', art: <><path d="M11.5 5.500H24L31 12.500V32A2.5 2.5 0 0 1 28.5 34.500H11.500A2.5 2.5 0 0 1 9 32V8A2.5 2.5 0 0 1 11.5 5.500Z" fill="#fff" /><path d="M24 5.500V10.500A2 2 0 0 0 26 12.500H31Z" fill="#b8c3d9" /><path d="M13 28.500H20" stroke="#b8c3d9" strokeWidth="2" strokeLinecap="round" /><circle cx="26" cy="28.5" r="3" fill="none" stroke="#e2504b" strokeWidth="1.7" />{face(18.5)}</> },
  move: { tile: '#dfe4ef', art: <><path d="M8 14.500H30M25 9L30.5 14.5 25 20" stroke="#4c69e0" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" fill="none" /><path d="M32 26H10M15 20.500L9.5 26 15 31.5" stroke="#ff9a5c" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" fill="none" /></> },
  income: { tile: '#d3f3d6', art: <><circle cx="20" cy="20" r="14" fill="#ffc53d" /><circle cx="20" cy="20" r="11" fill="#ffd970" />{face(19)}</> },
  /** Not sorted yet: a paw print. */
  other: { tile: '#e3e5f2', art: <><path d="M20 19C25.5 19 30 24 30 28.5 30 32 27 33 24.5 32.2 21.5 31.3 18.5 31.3 15.5 32.2 13 33 10 32 10 28.5 10 24 14.5 19 20 19Z" fill="#8d94b8" /><ellipse cx="9.5" cy="18.5" rx="3" ry="4" fill="#8d94b8" transform="rotate(-20 9.5 18.5)" /><ellipse cx="15.8" cy="11.5" rx="3.2" ry="4.4" fill="#8d94b8" transform="rotate(-6 15.8 11.5)" /><ellipse cx="24.2" cy="11.5" rx="3.2" ry="4.4" fill="#8d94b8" transform="rotate(6 24.2 11.5)" /><ellipse cx="30.5" cy="18.5" rx="3" ry="4" fill="#8d94b8" transform="rotate(20 30.5 18.5)" /></> },
} as const satisfies Record<string, CategoryArt>
