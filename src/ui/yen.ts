/**
 * Parses text typed into a yen field: full-width digits, commas, spaces and the
 * ¥/円 marks are accepted, as is a leading + or (when allowed) -; anything that is
 * not a whole number returns null. An empty field means 0.
 */
export function parseYenText(text: string, allowNegative = false): number | null {
  const normalized = text.normalize('NFKC').replace(/[,\s¥￥円]/g, '')
  if (normalized === '') return 0
  const match = normalized.match(/^([+-]?)(\d{1,15})$/)
  if (!match || (match[1] === '-' && !allowNegative)) return null
  const value = Number(match[2])
  return match[1] === '-' ? -value : value
}

export function formatYenText(value: number): string {
  return value.toLocaleString('ja-JP')
}

/**
 * Evaluates a typed amount that may be a small sum: "1200+800", "3000÷3", "500×2-100".
 * × and ÷ bind tighter than + and -; the result is rounded to whole yen. Returns null for anything that is not
 * a plain expression of whole numbers or that does not end up as a non-negative whole-yen amount.
 */
export function evaluateYenExpression(text: string): number | null {
  const normalized = text.normalize('NFKC').replace(/[,\s¥円]/g, '').replace(/[xX*]/g, '×').replace(/\//g, '÷').replace(/[−ー]/g, '-')
  if (!/[+\-×÷]/.test(normalized.replace(/^-/, ''))) return parseYenText(normalized)
  if (!/^\d{1,15}([+\-×÷]\d{1,15})+$/.test(normalized)) return null
  const tokens = normalized.match(/\d+|[+\-×÷]/g) ?? []
  const terms: number[] = [Number(tokens[0])]
  const signs: number[] = [1]
  for (let index = 1; index < tokens.length; index += 2) {
    const op = tokens[index]
    const value = Number(tokens[index + 1])
    if (op === '+' || op === '-') { terms.push(value); signs.push(op === '+' ? 1 : -1); continue }
    if (op === '×') terms[terms.length - 1] *= value
    else { if (value === 0) return null; terms[terms.length - 1] /= value }
  }
  const total = terms.reduce((sum, term, i) => sum + term * signs[i], 0)
  if (!Number.isFinite(total) || total < 0 || total > Number.MAX_SAFE_INTEGER) return null
  return Math.round(total)
}
