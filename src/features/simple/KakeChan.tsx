import { useState } from 'react'
import { localize } from '../../i18n'
import type { RemainingToSpend } from './homeMath'
import { KAKE_CHAN_TIPS, kakeChanLine, kakeChanMood, type KakeChanMood } from './kakeChanMood'

/** Her face alone, also used on empty pages. */
export function KakeChanFace({ mood }: { readonly mood: KakeChanMood }) {
  return (
    <svg className="kake-chan-face" viewBox="0 0 64 56" aria-hidden="true">
      <rect x="27" y="3" width="10" height="3" rx="1.5" fill="#c98aa0" />
      <path d="M14 14 L10 4 L22 10Z" fill="#f4a7bd" />
      <path d="M50 14 L54 4 L42 10Z" fill="#f4a7bd" />
      <ellipse cx="32" cy="30" rx="24" ry="20" fill="#f8bccd" />
      <ellipse cx="32" cy="34" rx="9" ry="6.5" fill="#f19bb3" />
      <circle cx="29" cy="34" r="1.6" fill="#b5566f" />
      <circle cx="35" cy="34" r="1.6" fill="#b5566f" />
      {mood === 'happy'
        ? <><path d="M19 24 Q22 20 25 24" stroke="#4a2a33" strokeWidth="2.2" fill="none" strokeLinecap="round" /><path d="M39 24 Q42 20 45 24" stroke="#4a2a33" strokeWidth="2.2" fill="none" strokeLinecap="round" /></>
        : <><circle cx="22" cy="24" r="2.6" fill="#4a2a33" /><circle cx="42" cy="24" r="2.6" fill="#4a2a33" /><circle cx="22.8" cy="23.2" r=".8" fill="#fff" /><circle cx="42.8" cy="23.2" r=".8" fill="#fff" /></>}
      {mood === 'worried' && <><path d="M17 18 L25 20" stroke="#4a2a33" strokeWidth="1.8" strokeLinecap="round" /><path d="M47 18 L39 20" stroke="#4a2a33" strokeWidth="1.8" strokeLinecap="round" /><path d="M50 22 Q52 27 50 29 Q48 27 50 22Z" fill="#7fc3ff" /></>}
      <circle cx="15" cy="32" r="3.2" fill="#ff8fab" opacity=".55" />
      <circle cx="49" cy="32" r="3.2" fill="#ff8fab" opacity=".55" />
      <rect x="18" y="47" width="6" height="7" rx="2.5" fill="#f4a7bd" />
      <rect x="40" y="47" width="6" height="7" rx="2.5" fill="#f4a7bd" />
    </svg>
  )
}

/** "Kake-chan", a small piggy bank who comments on the month. Decorative: the figures below carry the information. */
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
