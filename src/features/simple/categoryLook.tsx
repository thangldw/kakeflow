import { ArrowLeftRight, BookOpen, Car, Coins, Gamepad2, Gift, HeartPulse, House, Landmark, Lightbulb, PartyPopper, Shapes, Shirt, ShoppingBasket, Smartphone, TrainFront, Umbrella, User, Utensils, type LucideIcon } from 'lucide-react'

/** Deep tones that carry a white picture with at least 5:1 contrast; the set is shared with the Macinity app. */
export type TileTone = 'blue' | 'sky' | 'mustard' | 'rose' | 'green' | 'teal' | 'violet' | 'slate'

/** A picture and a colour per category, so a list can be read at a glance. Matched by name; anything else gets neutral shapes. */
const LOOKS: readonly { readonly match: RegExp; readonly icon: LucideIcon; readonly tone: TileTone }[] = [
  { match: /食|飲|food/i, icon: Utensils, tone: 'mustard' },
  { match: /日用|daily/i, icon: ShoppingBasket, tone: 'teal' },
  { match: /自動車|車|car/i, icon: Car, tone: 'rose' },
  { match: /交通|transport/i, icon: TrainFront, tone: 'green' },
  { match: /衣|美容|cloth/i, icon: Shirt, tone: 'violet' },
  { match: /趣味|娯楽|entertain/i, icon: Gamepad2, tone: 'violet' },
  { match: /通信|telecom/i, icon: Smartphone, tone: 'sky' },
  { match: /医療|健康|medical/i, icon: HeartPulse, tone: 'rose' },
  { match: /住|家賃|housing/i, icon: House, tone: 'blue' },
  { match: /教|学|education/i, icon: BookOpen, tone: 'sky' },
  { match: /光熱|水道|電気|utilit/i, icon: Lightbulb, tone: 'mustard' },
  { match: /交際/i, icon: PartyPopper, tone: 'rose' },
  { match: /特別|gift/i, icon: Gift, tone: 'violet' },
  { match: /保険|insurance/i, icon: Umbrella, tone: 'blue' },
  { match: /税|社会保障|tax/i, icon: Landmark, tone: 'slate' },
  { match: /^transfer$/, icon: ArrowLeftRight, tone: 'slate' },
  { match: /収入|給与|income/i, icon: Coins, tone: 'green' },
]

/** A white picture on a deep rounded square. Decorative: the name is always written next to it. */
export function IconTile({ icon: Icon, tone }: { readonly icon: LucideIcon; readonly tone: TileTone }) {
  return <span className={`cat-icon tone-${tone}`} aria-hidden="true"><Icon strokeWidth={2.2} /></span>
}

export function CategoryIcon({ name }: { readonly name: string | null | undefined }) {
  const look = LOOKS.find((item) => item.match.test(name ?? ''))
  return <IconTile icon={look?.icon ?? Shapes} tone={look?.tone ?? 'slate'} />
}

/** One person of the household, or everybody. */
export function PersonIcon({ everybody = false }: { readonly everybody?: boolean }) {
  return <IconTile icon={everybody ? House : User} tone={everybody ? 'blue' : 'teal'} />
}
