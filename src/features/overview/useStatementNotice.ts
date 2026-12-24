import { useEffect, useRef } from 'react'
import { localize, localizeName } from '../../i18n'
import type { AccountDto, TransactionRowDto } from '../../platform/types'
import { shiftMonth, tokyoDate } from '../simple/homeMath'
import { HISTORY_MONTHS } from './monthReview'
import { claimNotice, dueStatements, type DueStatement } from './statements'

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000

/** Lives in the shell: looks a few times a day, whatever page is open, and speaks up at most twice a month. */
export function useStatementNotice({ householdId, accounts, loadRows, notify }: { readonly householdId: string | null; readonly accounts: readonly AccountDto[]; readonly loadRows: (fromDate: string, toDate: string) => Promise<readonly TransactionRowDto[]>; readonly notify: (title: string, body: string) => Promise<void> }): void {
  const latest = useRef({ accounts, loadRows, notify })
  latest.current = { accounts, loadRows, notify }
  const ready = accounts.length > 0
  useEffect(() => {
    if (!householdId || !ready) return
    const look = async () => {
      const today = tokyoDate()
      try {
        const now = latest.current
        const due = dueStatements(await now.loadRows(`${shiftMonth(today.slice(0, 7), -1 - HISTORY_MONTHS)}-01`, today), now.accounts, today)
        if (claimNotice(householdId, due, today)) await now.notify(localize("明細がもう出ているはずです"), noticeText(due))
      } catch { /* the home page shows the same thing */ }
    }
    void look()
    const timer = globalThis.setInterval(() => void look(), CHECK_EVERY_MS)
    return () => globalThis.clearInterval(timer)
  }, [householdId, ready])
}

export const noticeText = (due: readonly DueStatement[]) => `${due.map((item) => localizeName(item.name)).join(', ')} · ${Number(due[0].month.slice(5))}/${due[0].month.slice(0, 4)}. ${localize("ダウンロードして「データを追加」に置くだけです。")}`
