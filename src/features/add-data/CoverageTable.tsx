import { Check, CircleDashed, Clock3, X, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { localize, localizeName } from '../../i18n'
import type { AccountCoverageDto, AccountDto, PlatformClient } from '../../platform/types'
import { statementSite } from '../overview/statements'
import { tokyoDate } from '../simple/homeMath'
import { coverageRows, missingCount, type CoverageStatus } from './coverage'

const LOOK: Readonly<Record<Exclude<CoverageStatus, 'NONE'>, { readonly icon: LucideIcon; readonly label: string }>> = {
  FULL: { icon: Check, label: 'そろっています' },
  PARTIAL: { icon: CircleDashed, label: '途中まで' },
  MISSING: { icon: X, label: '明細がありません' },
  LATER: { icon: Clock3, label: 'まだ出ていません' },
}
const monthText = (month: string) => `${Number(month.slice(5))}/${month.slice(0, 4)}`
const dayText = (date: string) => `${Number(date.slice(8, 10))}/${Number(date.slice(5, 7))}`

export interface CoverageTableProps {
  readonly householdId: string
  readonly client: Pick<PlatformClient, 'queryStatementCoverage'>
  readonly accounts: readonly AccountDto[]
  readonly revision: number
  readonly openSite: (url: string) => Promise<void>
  readonly onChooseFile: () => void
}

/** Every account against every month: where a statement is still missing. */
export function CoverageTable({ householdId, client, accounts, revision, openSite, onChooseFile }: CoverageTableProps) {
  const [loaded, setLoaded] = useState<{ readonly householdId: string; readonly items: readonly AccountCoverageDto[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [picked, setPicked] = useState<{ readonly accountId: string; readonly month: string } | null>(null)
  const [problem, setProblem] = useState('')
  useEffect(() => {
    let active = true
    client.queryStatementCoverage(householdId).then((items) => { if (active) { setLoaded({ householdId, items }); setFailed(false) } }, () => { if (active) setFailed(true) })
    return () => { active = false }
  }, [client, householdId, revision])
  const today = tokyoDate()
  const rows = useMemo(() => loaded?.householdId === householdId ? coverageRows(loaded.items, accounts, today) : [], [accounts, householdId, loaded, today])

  if (failed) return <p className="add-data-note" role="status">{localize("この表を読み込めませんでした。")}</p>
  if (rows.length === 0) return null
  const missing = missingCount(rows)
  const row = rows.find((item) => item.account.id === picked?.accountId)
  const chosen = row?.cells.find((item) => item.month === picked?.month)
  const site = row && statementSite(row.account)
  return <section className="simple-card add-data-coverage" aria-label={localize("どの月の明細がそろっているか")}>
    <h2>{localize("どの月の明細がそろっているか")}</h2>
    <p className="add-data-note">{missing === 0 ? localize("すべての月の明細がそろっています。") : <>{localize("明細がない月")}: <strong>{missing}</strong>. {localize("マスを押すと、足りない明細を追加できます。")}</>}</p>
    <div className="coverage-scroll"><table>
      <thead><tr><th scope="col" aria-label={localize("口座")} />{rows[0].cells.map((item, index) => <th key={item.month} scope="col" aria-label={monthText(item.month)}>{Number(item.month.slice(5))}{(index === 0 || item.month.endsWith('-01')) && <small>{item.month.slice(0, 4)}</small>}</th>)}</tr></thead>
      <tbody>{rows.map(({ account, cells }) => <tr key={account.id}>
        <th scope="row">{localizeName(account.name)}</th>
        {cells.map((item) => {
          if (item.status === 'NONE') return <td key={item.month}><span aria-hidden="true">·</span></td>
          const { icon: Icon, label } = LOOK[item.status]
          const isPicked = picked?.accountId === account.id && picked.month === item.month
          return <td key={item.month}><button type="button" className={`coverage-cell is-${item.status.toLowerCase()}`} aria-pressed={isPicked} title={localize(label)} aria-label={`${localizeName(account.name)} ${monthText(item.month)}: ${localize(label)}`}
            onClick={() => { setProblem(''); setPicked(isPicked ? null : { accountId: account.id, month: item.month }) }}><Icon size={15} aria-hidden="true" /></button></td>
        })}
      </tr>)}</tbody>
    </table></div>
    <ul className="coverage-legend">{Object.entries(LOOK).map(([status, { icon: Icon, label }]) => <li key={status}><span className={`coverage-cell is-${status.toLowerCase()}`} aria-hidden="true"><Icon size={13} /></span>{localize(label)}</li>)}</ul>
    {row && chosen && chosen.status !== 'NONE' && <div className="coverage-picked" role="status">
      <p><strong>{localizeName(row.account.name)} · {monthText(chosen.month)}</strong><small>{localize(LOOK[chosen.status].label)}{chosen.lastOn && <> · {localize("最後の支払い")} {dayText(chosen.lastOn)}</>}</small></p>
      {chosen.status !== 'FULL' && <span className="add-data-choices">
        {site && <button type="button" className="secondary-btn" onClick={() => { setProblem(''); openSite(site).catch(() => setProblem(localize("ページを開けませんでした。"))) }}>{localize("サイトを開く")}</button>}
        <button type="button" className="secondary-btn" onClick={onChooseFile}>{localize("ファイルを選ぶ")}</button>
      </span>}
    </div>}
    {problem && <p className="add-data-problem" role="alert">{problem}</p>}
  </section>
}
