import { Landmark } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { localize, localizeName } from '../../i18n'
import type { AccountDto, PlatformClient, TransactionRowDto } from '../../platform/types'
import { ownMoneyKey } from '../add-data/ownMoney'
import { rakutenLoan } from '../import/bankMovements'
import { rememberImportAccount } from '../import/rememberedImportAccounts'
import { IconTile } from '../simple/categoryLook'
import { tokyoDate } from '../simple/homeMath'
import { loadAllRows } from '../tidy/tidyMerchants'
import { BorrowedReturnLine, type HoldingsClient } from './BorrowedReturnLine'
import { ensureLoan, linesOutsideLoan, loanFigures, moveToLoan, settleOwed, type LoanClient } from './loans'
import '../add-data/addData.css'
import './loans.css'

const yen = (value: number) => `${value < 0 ? '−' : ''}¥${Math.abs(value).toLocaleString('ja-JP')}`

/** The debt to Rakuten Bank: offered when bank lines name it, then kept right with one number from the lender's page. */
export function LoanCard({ householdId, client, securities, revision, onChanged }: { readonly householdId: string; readonly client: LoanClient & Pick<PlatformClient, 'queryTransactions'>; readonly securities: HoldingsClient; readonly revision: number; readonly onChanged: () => void }) {
  const [books, setBooks] = useState<{ readonly rows: readonly TransactionRowDto[]; readonly accounts: readonly AccountDto[] } | null>(null)
  const [owed, setOwed] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const load = useCallback(async () => {
    const [rows, accounts] = await Promise.all([loadAllRows(client.queryTransactions, householdId), client.listAccounts(householdId)])
    return { rows, accounts }
  }, [client, householdId])
  useEffect(() => {
    let active = true
    load().then((next) => { if (active) setBooks(next) }, () => { if (active) setBooks(null) })
    return () => { active = false }
  }, [load, revision])

  const run = async (work: () => Promise<string>) => {
    setBusy(true); setNotice('')
    try { setNotice(await work()); onChanged() } catch { setNotice(localize("変更できませんでした。もう一度お試しください。")) }
    // Part of the work may be done even when the rest failed.
    try { setBooks(await load()) } catch { /* the old figures stay */ }
    setBusy(false)
  }
  if (!books) return null
  const loan = rakutenLoan(books.accounts)
  const lines = linesOutsideLoan(books.rows, books.accounts)
  if (!loan && lines.length === 0) return null

  const convert = () => run(async () => {
    const account = await ensureLoan(client, householdId)
    rememberImportAccount(householdId, ownMoneyKey(localize("楽天銀行")), account.id)
    const { moved, skipped } = await moveToLoan(client, householdId, account, lines, books.accounts)
    return `${localize("ローンに移した取引")}: ${moved}${skipped > 0 ? ` · ${localize("移せなかった取引")}: ${skipped}` : ''}`
  })
  const amount = /^[\d,.\s¥]+$/.test(owed) ? Number(owed.replace(/[^\d]/g, '')) : NaN
  const ready = owed.trim() !== '' && Number.isSafeInteger(amount) && amount <= 1_000_000_000
  const save = (event: FormEvent) => {
    event.preventDefault()
    if (!loan || !ready || busy) return
    void run(async () => {
      // The figures on screen may be older than the ledger.
      const { rows } = await load()
      const result = await settleOwed(client, householdId, loan.id, rows, amount, tokyoDate())
      setOwed('')
      return result === 'COST' ? localize("前回からの差額を利息として記録しました。") : result === 'OPENING' ? localize("借入残高を合わせました。") : localize("帳簿の残高と同じです。")
    })
  }
  const figures = loan && loanFigures(books.rows, loan.id, tokyoDate())
  const inJpy = lines.reduce((sum, row) => sum + (books.accounts.find((account) => account.id === row.debitAccountId)?.accountSubtype === 'BANK' ? row.amountJpy : 0), 0)
  const outJpy = lines.reduce((sum, row) => sum + row.amountJpy, 0) - inJpy

  return <section className="panel loan-card" aria-label={localize("ローン")}><ul className="add-data-files">
    {loan && figures && <li className="add-data-line">
      <IconTile icon={Landmark} tone="rose" />
      <div><strong>{localizeName(loan.name)} · {localize("残り")} {yen(figures.owedJpy)}</strong>
        <small>{localize("今年")}: {[`${localize("借入")} ${yen(figures.borrowedJpy)}`, `${localize("返済")} ${yen(figures.repaidJpy)}`, `${localize("支払った利息")} ${yen(figures.costJpy)}`].join(' · ')}</small></div>
      <form className="add-data-choices" onSubmit={save}>
        <small>{localize("ローンのページにある今の残高を入れてください。2回目からは差額を利息として記録します。")}</small>
        <input className="add-data-amount" inputMode="numeric" aria-label={localize("今の借入残高")} placeholder="¥" value={owed} onChange={(event) => setOwed(event.target.value)} />
        <button type="submit" className="secondary-btn" disabled={!ready || busy}>{localize("残高を合わせる")}</button>
      </form>
    </li>}
    {loan && <BorrowedReturnLine householdId={householdId} loan={loan.id} rows={books.rows} accounts={books.accounts} securities={securities} revision={revision} />}
    {lines.length > 0 && <li className="add-data-line">
      <IconTile icon={Landmark} tone="mustard" />
      <div><strong>{localize("楽天銀行とのやり取りはローンですか？")}</strong>
        <small>{lines.length.toLocaleString('ja-JP')}{localize("件")} · {localize("入金")} {yen(inJpy)} · {localize("出金")} {yen(outJpy)}</small></div>
      <span className="add-data-choices"><button type="button" className="secondary-btn" disabled={busy} onClick={() => void convert()}>{localize("ローンの借入と返済")}</button></span>
    </li>}
    </ul>
    {notice && <p className="add-data-note" role="status">{notice}</p>}
  </section>
}
