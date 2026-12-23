/** A picture and a soft colour per category, so a list can be read at a glance. Matched by name; anything else gets a basket. */
const LOOKS: readonly { readonly match: RegExp; readonly emoji: string; readonly hue: number }[] = [
  { match: /食|飲|food/i, emoji: '🍙', hue: 45 },
  { match: /日用|daily/i, emoji: '🧴', hue: 195 },
  { match: /自動車|車|car/i, emoji: '🚗', hue: 20 },
  { match: /交通|transport/i, emoji: '🚃', hue: 150 },
  { match: /衣|美容|cloth/i, emoji: '👕', hue: 330 },
  { match: /趣味|娯楽|entertain/i, emoji: '🎮', hue: 290 },
  { match: /通信|telecom/i, emoji: '📱', hue: 240 },
  { match: /医療|健康|medical/i, emoji: '💊', hue: 10 },
  { match: /住|家賃|housing/i, emoji: '🏠', hue: 90 },
  { match: /教|学|education/i, emoji: '📚', hue: 260 },
  { match: /光熱|水道|電気|utilit/i, emoji: '💡', hue: 95 },
  { match: /交際|gift/i, emoji: '🥂', hue: 350 },
  { match: /特別/i, emoji: '🎁', hue: 0 },
  { match: /保険|insurance/i, emoji: '☂️', hue: 215 },
  { match: /税|社会保障|tax/i, emoji: '🏛️', hue: 180 },
  { match: /^transfer$/, emoji: '🔁', hue: 230 },
  { match: /収入|給与|income/i, emoji: '💰', hue: 140 },
]

// eslint-disable-next-line react-refresh/only-export-components
export function categoryLook(name: string | null | undefined): { readonly emoji: string; readonly hue: number } {
  const found = LOOKS.find((look) => look.match.test(name ?? ''))
  return found ? { emoji: found.emoji, hue: found.hue } : { emoji: '🧺', hue: 110 }
}

/** Decorative: the category's name is always written next to it. */
export function CategoryIcon({ name }: { readonly name: string | null | undefined }) {
  const { emoji, hue } = categoryLook(name)
  return <span className="cat-icon" aria-hidden="true" style={{ '--cat-hue': hue } as React.CSSProperties}>{emoji}</span>
}
