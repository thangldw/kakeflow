import { useId, useMemo, useState } from 'react'
import { localize } from '../../i18n'
import { YenInput } from '../../ui/YenInput'
import type { ForecastMonthDto } from './forecastActionPlatform'
import { projectScenario } from './scenarioModel'

const yen = (value: number) => `${value < 0 ? '−' : ''}¥${Math.abs(value).toLocaleString('ja-JP')}`
const signedYen = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${yen(Math.abs(value))}`

export function ScenarioSimulator({ months }: { readonly months: readonly ForecastMonthDto[] }) {
  const id = useId()
  const [income, setIncome] = useState(0)
  const [expense, setExpense] = useState(0)
  const [oneTime, setOneTime] = useState(0)
  // YenInput keeps invalid text to itself, so track validity to hide the table while a field is flagged.
  const [valid, setValid] = useState({ income: true, expense: true, oneTime: true })
  const validity = (key: keyof typeof valid) => (ok: boolean) => setValid((current) => current[key] === ok ? current : { ...current, [key]: ok })
  const invalid = !valid.income || !valid.expense || !valid.oneTime
  const result = useMemo(() => invalid || months.length === 0 ? null : projectScenario(months, {
    monthlyIncomeDeltaJpy: income, monthlyExpenseDeltaJpy: expense, oneTimeOutflowJpy: oneTime,
  }), [invalid, months, income, expense, oneTime])

  return <section className="forecast-panel scenario-simulator" aria-labelledby={`${id}-title`}>
    <header><div><p>{localize("もしも試算")}</p><h2 id={`${id}-title`}>{localize("シナリオ試算")}</h2></div></header>
    <p className="scenario-note">{localize("試算は保存されず、台帳や予測の前提には反映されません。")}</p>
    <div className="scenario-fields">
      <label>{localize("毎月の収入の増減（円）")}<YenInput value={income} onChange={setIncome} allowNegative suffix={false} onValidityChange={validity('income')} /></label>
      <label>{localize("毎月の支出の増減（円）")}<YenInput value={expense} onChange={setExpense} allowNegative suffix={false} onValidityChange={validity('expense')} /></label>
      <label>{localize("初月の一時的な支出（円）")}<YenInput value={oneTime} onChange={setOneTime} suffix={false} onValidityChange={validity('oneTime')} /></label>
    </div>
    {invalid && <p className="scenario-error" role="alert">{localize("整数の円を入力してください（一時的な支出は0以上）。")}</p>}
    {result && <>
      <table className="scenario-table">
        <thead><tr><th scope="col">{localize("月")}</th><th scope="col">{localize("月末現預金（現状）")}</th><th scope="col">{localize("月末現預金（試算）")}</th><th scope="col">{localize("差額")}</th></tr></thead>
        <tbody>{result.months.map((month) => <tr key={month.month}>
          <th scope="row">{month.month}</th><td>{yen(month.baselineClosingCashJpy)}</td>
          <td className={month.scenarioClosingCashJpy < 0 ? 'is-negative' : ''}>{yen(month.scenarioClosingCashJpy)}</td><td>{signedYen(month.deltaJpy)}</td>
        </tr>)}</tbody>
      </table>
      {result.firstNegativeMonth && <p className="scenario-warning" role="status">{localize("この条件では現預金がマイナスになる月があります。")} {result.firstNegativeMonth}</p>}
    </>}
  </section>
}
