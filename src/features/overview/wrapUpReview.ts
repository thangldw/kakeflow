import type { CategoryLine, MonthReview } from './monthReview'

/** Ready to be told: the month is over, every usual statement is in and there is a normal to compare with. */
export const canWrapUp = (review: MonthReview) => review.complete && review.missingSources.length === 0 && review.usualJpy !== null && review.verdict !== null && review.categories.length > 0

/** The category that moved the month most in the direction it went. */
export function mainReason(review: MonthReview): CategoryLine | null {
  const gap = (line: CategoryLine) => line.amountJpy - (line.usualJpy ?? 0)
  const sorted = review.categories.filter((line) => !line.unsorted)
  const picked = review.verdict === 'NORMAL' ? sorted[0] : [...sorted].sort((left, right) => review.verdict === 'MORE' ? gap(right) - gap(left) : gap(left) - gap(right))[0]
  if (!picked) return null
  return review.verdict === 'NORMAL' || (review.verdict === 'MORE' ? gap(picked) > 0 : gap(picked) < 0) ? picked : null
}
