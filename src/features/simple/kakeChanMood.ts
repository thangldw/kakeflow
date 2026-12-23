import type { RemainingToSpend } from './homeMath'

export type KakeChanMood = 'happy' | 'calm' | 'worried'

/** The mascot's mood from this month's figures: over budget worries her, more than half left makes her happy. */
export function kakeChanMood(remaining: RemainingToSpend): KakeChanMood {
  // No budget and no recorded income: nothing to compare the spending with, so nothing to worry about.
  if (remaining.basis === 'INCOME_MINUS_EXPENSE' && remaining.remainingJpy === -remaining.spentJpy) return 'calm'
  if (remaining.overByJpy > 0 || remaining.remainingJpy < 0) return 'worried'
  if (remaining.basis === 'BUDGET' && remaining.usedRatio <= 0.5) return 'happy'
  if (remaining.basis === 'INCOME_MINUS_EXPENSE' && remaining.remainingJpy > 0) return 'happy'
  return 'calm'
}

// Japanese source strings; localize() looks each up in the en/vi catalogs.
const LINES: Record<KakeChanMood, readonly string[]> = {
  happy: ['今月はいいペースです！', 'その調子、カケちゃんもごきげんです', 'ゆとりがありますね。目標に回すのもおすすめです'],
  calm: ['あと少し、ていねいに使っていきましょう', '大きな出費の前に、残りを確認しましょう', '月末まで一緒にがんばりましょう'],
  worried: ['少し使いすぎかも。他のカテゴリーから補えます', 'だいじょうぶ、来月また立て直せます', '予算を見直すと楽になるかもしれません'],
}

/** One line per mood, rotating by the day of the month so it changes daily but not on every render. */
export function kakeChanLine(mood: KakeChanMood, today: string): string {
  const day = Number(today.slice(8, 10)) || 1
  const lines = LINES[mood]
  return lines[day % lines.length]
}

// Habit tips Kake-chan gives when tapped: general money habits, no figures or product advice.
export const KAKE_CHAN_TIPS: readonly string[] = [
  'レシートはその日のうちに記録すると、月末が楽になります',
  '固定費は月に一度だけ見直すと、効果が大きいです',
  '買う前に「本当に今必要？」と一晩おいてみましょう',
  'カテゴリーの予算は、少なめに始めて後で調整するのがコツです',
  '小さな目標を一つ達成すると、次の目標も続きやすくなります',
  'サブスクリプションは、使っていないものから解約しましょう',
  'ボーナスや臨時収入は、まず一部を目標に回しましょう',
  '週に一度、残りの金額を見るだけでも使いすぎを防げます',
]
