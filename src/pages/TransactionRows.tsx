import { ArrowDownLeft, FileCheck2, Sparkles, TrainFront, Utensils, Zap } from 'lucide-react'
import { transactions } from '../data'
import type { TransactionLabelDto } from '../platform'
import type { Transaction } from '../types'
import { CategoryIcon } from '../features/simple/categoryLook'
import { localize, localizeName, useI18n } from '../i18n'
import { yen } from './yen'
import { transactionLabelNames } from './transactionLabels'

const txIcons = { food: Utensils, home: Zap, transport: TrainFront, income: ArrowDownLeft, subscription: Sparkles }

const transactionTypeLabels: Readonly<Record<NonNullable<Transaction['transactionType']>, string>> = {
  INCOME: '収入', EXPENSE: '支出', TRANSFER: '振替', CARD_PURCHASE: 'カード購入', CARD_PAYMENT: 'カード支払', REFUND: '返金', OTHER: '取引',
}

export function TransactionRows({ rows = transactions, onSelect, selectedIds, onToggleSelection, compact = !onSelect }: { rows?: readonly Transaction[]; onSelect?: (id: string, trigger: HTMLButtonElement) => void; selectedIds?: ReadonlySet<string>; onToggleSelection?: (id: string, selected: boolean) => void; compact?: boolean }) {
  const { text } = useI18n()
  if (!compact) return <div className="transaction-ledger" role="table" aria-label={localize("確定取引")}>
    <div className="transaction-ledger-head" role="row">{onToggleSelection && <span aria-hidden="true" />}<span>{localize("日付")}</span><span>{localize("摘要")}</span><span>{localize("カテゴリ")}</span><span>{localize("口座")}</span><span>{localize("種別")}</span><span>{localize("金額")}</span><span aria-label={localize("証跡")}>{localize("証跡")}</span></div>
    {rows.map((tx) => {
      const txType = tx.transactionType ?? (tx.amount > 0 ? 'INCOME' : tx.accountingEffect === 'CASH_ONLY' ? 'CARD_PAYMENT' : 'EXPENSE')
      const row = <button type="button" className="transaction-ledger-row" onClick={(event) => onSelect?.(tx.id, event.currentTarget)} role="row"><span className="tx-date">{text(tx.date)}</span><span className="tx-shop"><CategoryIcon name={tx.category} /><span className="tx-description"><strong>{tx.merchant}</strong><small>{tx.detail === 'Payment' ? '' : tx.detail}</small>{tx.calculationTarget === false && <em className="calculation-badge excluded">{text('集計対象外')}</em>}</span></span><span><b className="category-pill">{text(tx.category)}</b></span><span className="tx-account">{tx.account.split(' → ').map(localizeName).join(' → ')}</span><span><b className={`transaction-type type-${txType.toLowerCase()}`}>{localize(transactionTypeLabels[txType])}</b></span><strong className={`tx-amount ${txType === 'INCOME' || txType === 'REFUND' ? 'amount-positive' : txType === 'EXPENSE' || txType === 'CARD_PURCHASE' ? 'amount-expense' : ''}`}>{yen(tx.amount)}</strong><span className="tx-evidence" aria-label={localize("原本証跡あり")}><FileCheck2 size={14} /></span></button>
      return <div className="transaction-ledger-selection" role="rowgroup" key={tx.id}>{onToggleSelection && <label className="transaction-selector"><input type="checkbox" aria-label={localize(`${tx.merchant}を一括編集対象に選択`)} checked={selectedIds?.has(tx.id) ?? false} onChange={(event) => onToggleSelection(tx.id, event.target.checked)} /></label>}{row}</div>
    })}
  </div>
  return <div className="transaction-list">{rows.map((tx) => {
    const Icon = txIcons[tx.icon]
    const content = <>
      <div className={`transaction-icon ${tx.amount > 0 ? 'positive' : ''}`}><Icon size={18} /></div>
      <div className="transaction-main"><strong>{tx.merchant}</strong><span>{tx.date} ・ {tx.detail}</span><div className="transaction-family-labels"><span className={tx.calculationTarget === false ? 'calculation-badge excluded' : 'calculation-badge included'}>{text(tx.calculationTarget === false ? localize("集計対象外") : localize("計算対象"))}</span>{tx.attributionLabel && tx.audienceLabel && <><span>{text('帰属')}: {tx.attributionLabel}</span><span>{text('表示')}: {tx.audienceLabel}</span></>}{tx.labels?.map((label) => <span className="metadata-label" key={label}>{text(transactionLabelNames[label as TransactionLabelDto] ?? label)}</span>)}{tx.tags?.map((tag) => <span className="metadata-tag" key={tag}>#{tag}</span>)}</div></div>
      <span className="category-pill">{text(tx.category)}</span>
      <span className="account-label">{tx.account}</span>
      <strong className={tx.amount > 0 ? 'amount-positive' : ''}>{yen(tx.amount)}</strong>
      {tx.status === 'review' && <span className="review-dot" title={text('要確認')} />}
    </>
    const row = onSelect
      ? <button type="button" className="transaction-row selectable" onClick={(event) => onSelect(tx.id, event.currentTarget)}>{content}</button>
      : <div className="transaction-row" key={tx.id}>{content}</div>
    return onToggleSelection
      ? <div className="transaction-selection-row" key={tx.id}><label className="transaction-selector"><input type="checkbox" aria-label={localize(`${tx.merchant}を一括編集対象に選択`)} checked={selectedIds?.has(tx.id) ?? false} onChange={(event) => onToggleSelection(tx.id, event.target.checked)} /></label>{row}</div>
      : <div key={tx.id}>{row}</div>
  })}</div>
}
