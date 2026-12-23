import { useState } from 'react'
import { localize } from '../../i18n'
import type { RemainingToSpend } from './homeMath'
import { KAKE_CHAN_TIPS, kakeChanLine, kakeChanMood, type KakeChanMood } from './kakeChanMood'

const INK = '#33264a'

/** Her face alone, also used on empty pages. The cat of the app's logo, with a soft outline so she shows on white. */
export function KakeChanFace({ mood }: { readonly mood: KakeChanMood }) {
  return (
    <svg className="kake-chan-face" viewBox="0 0 64 56" aria-hidden="true">
      <g fill="#fff" stroke="#b9c6e6" strokeWidth="1.6" strokeLinejoin="round">
        <path d="M8.5 25C7 12 8.5 3.5 12 3S22 8 25.5 11.500ZM55.5 25C57 12 55.5 3.5 52 3S42 8 38.5 11.500Z" />
        <path d="M32 9.500C49 9.5 60 18 60 30.500S49 49.5 32 49.5 4 43 4 30.5 15 9.5 32 9.500Z" />
      </g>
      {mood === 'happy'
        ? <path d="M15.5 31.500Q19.5 25.5 23.5 31.500M40.5 31.500Q44.5 25.5 48.5 31.5" stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        : <><ellipse cx="19.5" cy="30" rx="4" ry="4.7" fill={INK} /><ellipse cx="44.5" cy="30" rx="4" ry="4.7" fill={INK} /><circle cx="21" cy="28" r="1.6" fill="#fff" /><circle cx="46" cy="28" r="1.6" fill="#fff" /><circle cx="18.2" cy="32" r=".8" fill="#fff" /><circle cx="43.2" cy="32" r=".8" fill="#fff" /></>}
      <ellipse cx="12.5" cy="37" rx="4" ry="2.5" fill="#ffb3c0" /><ellipse cx="51.5" cy="37" rx="4" ry="2.5" fill="#ffb3c0" />
      <path d="M30 33.500H34L32 35.800Z" fill="#ff7f93" stroke="#ff7f93" strokeWidth="1.2" strokeLinejoin="round" />
      {mood === 'worried'
        ? <><path d="M28.5 41Q32 37.8 35.5 41" stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" /><path d="M14 22.500L22 20M50 22.500L42 20" stroke={INK} strokeWidth="1.9" strokeLinecap="round" /><path d="M55 14Q58.5 19.5 55 21.5 51.5 19.5 55 14Z" fill="#6bb8f5" /></>
        : mood === 'happy'
          ? <path d="M27 37.800Q32 45 37 37.800Z" fill="#e2504b" stroke={INK} strokeWidth="1.7" strokeLinejoin="round" />
          : <path d="M27.5 37.500C28.5 40 31 40 32 37.8 33 40 35.5 40 36.5 37.5" stroke={INK} strokeWidth="1.7" fill="none" strokeLinecap="round" />}
      <path d="M17 47.500Q32 53.5 47 47.5" stroke="#e2453c" strokeWidth="3.6" fill="none" strokeLinecap="round" />
      <circle cx="32" cy="50.8" r="4.3" fill="#ffc53d" stroke="#e59c1f" strokeWidth="1.2" />
    </svg>
  )
}

/** "Kake-chan", the cat who comments on the month. Decorative: the figures below carry the information. */
export function KakeChan({ remaining, today }: { readonly remaining: RemainingToSpend; readonly today: string }) {
  const mood = kakeChanMood(remaining)
  // tapping her cycles through habit tips; the first line of the day comes back after the last tip
  const [tip, setTip] = useState<number | null>(null)
  const nextTip = () => setTip((current) => current === null ? 0 : current + 1 >= KAKE_CHAN_TIPS.length ? null : current + 1)
  return <div className={`kake-chan kake-chan-${mood}${tip !== null ? ' kake-chan-tip' : ''}`} role="note" aria-label={localize('カケちゃん')}>
    <button type="button" className="kake-chan-button" onClick={nextTip} aria-label={localize('カケちゃんのひとことヒント')}>
    <KakeChanFace mood={mood} key={tip ?? 'day'} />
    </button>
    <p className="kake-chan-bubble" aria-live="polite">{tip !== null && <span className="kake-chan-tip-label">{localize('ヒント')}</span>}{localize(tip !== null ? KAKE_CHAN_TIPS[tip] : kakeChanLine(mood, today))}</p>
  </div>
}
