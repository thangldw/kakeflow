import { CATEGORY_ART, face, type CategoryArt } from '../simple/categoryArt'

/** Drawings for Settings, in the same style as the category ones. */
export const SETTINGS_ART = {
  fixed: { tile: '#ead9ff', art: <><path d="M12 6L7 11M28 6L33 11" stroke="#a77be8" strokeWidth="4" strokeLinecap="round" /><circle cx="20" cy="21.5" r="13" fill="#a77be8" /><circle cx="20" cy="21.5" r="10.2" fill="#fff" />{face(20.5)}</> },
  budgets: { tile: '#ffdbe4', art: <><circle cx="20" cy="20" r="14.5" fill="#ff7d95" /><circle cx="20" cy="20" r="11" fill="#fff" /><path d="M20 20L33 7M29.5 6.5V10.5H33.5" stroke="#4c69e0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />{face(20.5)}</> },
  assets: { tile: '#d2f0c9', art: <><path d="M20 21V11" stroke="#3c9a56" strokeWidth="2.6" strokeLinecap="round" /><path d="M20 13C20 7.5 15.5 5 10 5.5 10 10.5 14 13.5 20 13ZM20 11C20 6.5 24 4.5 29.5 5 29.5 9.5 26 12 20 11Z" fill="#5bb974" /><path d="M9.5 19H30.5L28.4 32A2.5 2.5 0 0 1 25.9 34H14.1A2.5 2.5 0 0 1 11.6 32Z" fill="#f29a3f" />{face(24.5)}</> },
  reports: { tile: '#cfe8ff', art: <><rect x="7" y="8.5" width="26" height="25" rx="5" fill="#fff" /><path d="M7 15.5V13.5A5 5 0 0 1 12 8.5H28A5 5 0 0 1 33 13.5V15.5Z" fill="#f2656a" /><path d="M14 6V11M26 6V11" stroke="#4a4660" strokeWidth="2.4" strokeLinecap="round" />{face(23)}</> },
  accounts: { tile: '#d6e2ff', art: <><path d="M9 14L27 7A2 2 0 0 1 29.5 9V14Z" fill="#ffc53d" /><rect x="6" y="12.5" width="28" height="21" rx="5" fill="#4c69e0" /><circle cx="30.5" cy="23" r="2" fill="#ffc53d" /><g transform="translate(-2 0)"><rect x="10" y="16.5" width="20" height="13" rx="6" fill="#eaf0ff" />{face(21.5)}</g></> },
  backup: { tile: '#c9f1e5', art: <><path d="M20 5L32 9.5V18.5C32 26.5 27 32 20 35 13 32 8 26.5 8 18.5V9.5Z" fill="#4cc9ad" />{face(18.5)}</> },
  documents: CATEGORY_ART.tax,
  services: { tile: '#ffedb8', art: <><path d="M12.5 31.5A7.5 7.5 0 0 1 11.5 16.6 9.5 9.5 0 0 1 29.5 15.5 8 8 0 0 1 28 31.5Z" fill="#fff" />{face(22.5)}</> },
  updates: { tile: '#ffdccb', art: <><path d="M20 4C26 8.5 28 15 27 25.5H13C12 15 14 8.5 20 4Z" fill="#fff" /><path d="M13 19L7.5 26.5 13.5 27ZM27 19L32.5 26.5 26.5 27Z" fill="#ff7a59" /><path d="M16.5 27.5H23.5L20 36Z" fill="#ffc53d" />{face(16.5)}</> },
  LIGHT: { tile: '#ffedb8', art: <><path d="M20 3V7M20 33V37M3 20H7M33 20H37M8 8L10.8 10.8M29.2 29.2L32 32M32 8L29.2 10.8M10.8 29.2L8 32" stroke="#f5a524" strokeWidth="2.8" strokeLinecap="round" /><circle cx="20" cy="20" r="10.5" fill="#ffc53d" />{face(19)}</> },
  DARK: { tile: '#3b4270', art: <><path d="M25 5.5A15 15 0 1 0 34.5 25 12.5 12.5 0 0 1 25 5.5Z" fill="#ffe08a" /><circle cx="31" cy="10" r="1.6" fill="#fff" /><circle cx="35" cy="17" r="1.1" fill="#fff" /><g transform="translate(-4 4)">{face(20)}</g></> },
  SYSTEM: { tile: '#d9ecf7', art: <><path d="M20 28V34M14 34.5H26" stroke="#7f8aa6" strokeWidth="2.8" strokeLinecap="round" /><rect x="5" y="7" width="30" height="21.5" rx="4" fill="#4a4660" /><path d="M7.5 9.5H20V26H7.5Z" fill="#fff6d9" /><path d="M20 9.5H32.5V26H20Z" fill="#a9b6ee" />{face(16.5)}</> },
  simple: { tile: '#ffe0b8', art: <><rect x="6" y="6.5" width="28" height="27" rx="6" fill="#fff" /><rect x="10" y="26" width="20" height="4" rx="2" fill="#4c69e0" />{face(15.5)}</> },
  full: { tile: '#dcdcff', art: <><rect x="5" y="6.5" width="30" height="27" rx="6" fill="#fff" /><rect x="8" y="9.5" width="6" height="21" rx="2.5" fill="#7d83f0" /><rect x="17" y="24" width="4" height="6" rx="1.5" fill="#4cc9ad" /><rect x="22.5" y="20" width="4" height="10" rx="1.5" fill="#ffc53d" /><rect x="28" y="16" width="4" height="14" rx="1.5" fill="#ff7d95" /><rect x="17" y="10.5" width="15" height="3" rx="1.5" fill="#d5ddeb" /></> },
} as const satisfies Record<string, CategoryArt>

export type SettingsArt = keyof typeof SETTINGS_ART
