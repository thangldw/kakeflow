/** What a typed search means: the month to open, the amounts to keep, and the words left to look for. */
export interface LedgerSearch {
  readonly text: string
  readonly month: string | null
  readonly min: number | null
  readonly max: number | null
}

const AMOUNT = String.raw`[¥￥]?\s*(\d[\d,.]*)\s*(?:円|yen|yên)?`
const AMOUNT_BEFORE = new RegExp(String.raw`(?<![\p{L}\d])(trên|hơn|từ|dưới|over|above|from|under|below)\s+${AMOUNT}(?![\d\p{L}])`, 'iu')
const AMOUNT_AFTER = new RegExp(String.raw`${AMOUNT}\s*(以上|超|以下|未満|trở lên|trở xuống|over|under)`, 'iu')
/** Which end of the range a word sets, and whether the amount itself still counts. */
const BOUNDS: Readonly<Record<string, readonly ['min' | 'max', number]>> = {
  '以上': ['min', 0], 'từ': ['min', 0], 'from': ['min', 0], 'trở lên': ['min', 0],
  '超': ['min', 1], 'trên': ['min', 1], 'hơn': ['min', 1], 'over': ['min', 1], 'above': ['min', 1],
  '以下': ['max', 0], 'trở xuống': ['max', 0],
  '未満': ['max', -1], 'dưới': ['max', -1], 'under': ['max', -1], 'below': ['max', -1],
}
const LAST_MONTH = /先月|前月|tháng trước|last month/iu
const THIS_MONTH = /今月|tháng này|this month/iu
const NAMED_MONTH = /(?:(20\d{2})年)?(?<!\d)(1[0-2]|0?[1-9])月|tháng (1[0-2]|0?[1-9])(?!\d)(?:\s*(?:\/|năm )\s*(20\d{2}))?/iu

function shift(month: string, delta: number): string {
  const date = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + delta, 1))
  return date.toISOString().slice(0, 7)
}

export function parseLedgerSearch(raw: string, currentMonth: string): LedgerSearch {
  let text = raw.normalize('NFKC')
  let month: string | null = null
  let min: number | null = null
  let max: number | null = null

  for (const pattern of [AMOUNT_AFTER, AMOUNT_BEFORE]) {
    const match = pattern.exec(text)
    if (!match) continue
    const [word, digits] = pattern === AMOUNT_BEFORE ? [match[1], match[2]] : [match[2], match[1]]
    const [end, step] = BOUNDS[word.toLowerCase()]
    const value = Number(digits.replace(/[,.]/g, '')) + step
    if (end === 'min') min = value; else max = value
    text = text.replace(match[0], ' ')
  }

  const named = NAMED_MONTH.exec(text)
  if (LAST_MONTH.test(text)) { month = shift(currentMonth, -1); text = text.replace(LAST_MONTH, ' ') }
  else if (THIS_MONTH.test(text)) { month = currentMonth; text = text.replace(THIS_MONTH, ' ') }
  else if (named) {
    const number = (named[2] ?? named[3]).padStart(2, '0')
    const year = named[1] ?? named[4]
    const thisYear = `${currentMonth.slice(0, 4)}-${number}`
    // A month that has not come yet means last year's; the app cannot open a future month.
    const wanted = year ? `${year}-${number}` : thisYear > currentMonth ? shift(thisYear, -12) : thisYear
    if (wanted <= currentMonth) { month = wanted; text = text.replace(named[0], ' ') }
  }

  if (month) text = text.replace(/^\s*の|の\s*$/gu, ' ')
  return { text: text.replace(/\s+/g, ' ').trim(), month, min, max }
}

/** The ledger stores category names in Japanese; a name typed as the screen shows it finds the stored one. */
export function storedSearchText(text: string, accounts: readonly { readonly name: string }[], shownName: (name: string) => string): string {
  const key = (value: string) => value.normalize('NFKC').trim().toLocaleLowerCase()
  const wanted = key(text)
  return wanted ? accounts.find((account) => key(shownName(account.name)) === wanted)?.name ?? text : text
}
