import { House, User, type LucideIcon } from 'lucide-react'
import { CATEGORY_ART } from './categoryArt'

/** Deep tones that carry a white picture with at least 5:1 contrast; the set is shared with the Macinity app. */
export type TileTone = 'blue' | 'sky' | 'mustard' | 'rose' | 'green' | 'teal' | 'violet' | 'slate'

/** A small drawing per category, so a list can be read at a glance. Matched by name; anything else gets a paw print. */
const LOOKS: readonly { readonly match: RegExp; readonly art: keyof typeof CATEGORY_ART }[] = [
  { match: /食|飲|food/i, art: 'food' },
  { match: /日用|daily/i, art: 'daily' },
  { match: /自動車|車|car/i, art: 'car' },
  { match: /交通|transport/i, art: 'transport' },
  { match: /衣|美容|cloth/i, art: 'clothes' },
  { match: /趣味|娯楽|entertain/i, art: 'fun' },
  { match: /通信|telecom/i, art: 'phone' },
  { match: /医療|健康|medical/i, art: 'health' },
  { match: /住|家賃|housing/i, art: 'home' },
  { match: /教|学|education/i, art: 'study' },
  { match: /光熱|水道|電気|utilit/i, art: 'power' },
  { match: /交際/i, art: 'party' },
  { match: /特別|gift/i, art: 'gift' },
  { match: /保険|insurance/i, art: 'umbrella' },
  { match: /税|社会保障|tax/i, art: 'tax' },
  { match: /^transfer$/i, art: 'move' },
  { match: /収入|給与|income/i, art: 'income' },
]

/** A white picture on a deep rounded square. Decorative: the name is always written next to it. */
export function IconTile({ icon: Icon, tone }: { readonly icon: LucideIcon; readonly tone: TileTone }) {
  return <span className={`cat-icon tone-${tone}`} aria-hidden="true"><Icon strokeWidth={2.2} /></span>
}

export function CategoryIcon({ name }: { readonly name: string | null | undefined }) {
  const { tile, art } = CATEGORY_ART[LOOKS.find((item) => item.match.test(name ?? ''))?.art ?? 'other']
  return <span className="cat-icon cat-icon--art" style={{ background: tile }} aria-hidden="true"><svg viewBox="0 0 40 40">{art}</svg></span>
}

/** One person of the household, or everybody. */
export function PersonIcon({ everybody = false }: { readonly everybody?: boolean }) {
  return <IconTile icon={everybody ? House : User} tone={everybody ? 'blue' : 'teal'} />
}
