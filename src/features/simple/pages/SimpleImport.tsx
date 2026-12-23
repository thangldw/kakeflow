import { localize } from '../../../i18n'
import type { AccountDto } from '../../../platform/types'
import { KakeChanFace } from '../KakeChan'

/** One kind of statement among the chosen files; all of its files go to the same account. */
export interface ImportGroup {
  readonly key: string
  readonly label: string
  readonly files: number
  readonly payments: number
  readonly accounts: readonly AccountDto[]
  /** The account every file of the group has, or '' while any has none. */
  readonly accountId: string
}

export interface SimpleImportProps {
  readonly total: number
  readonly groups: readonly ImportGroup[]
  /** Files still being read. */
  readonly reading: number
  /** Files that can be taken in right now. */
  readonly ready: number
  /** Files already waiting to be checked. */
  readonly waiting: number
  readonly problems: readonly { readonly id: string; readonly filename: string; readonly message: string }[]
  readonly busy: boolean
  readonly onPick: () => void
  readonly onDrop: (files: FileList) => void
  readonly onChoose: (groupKey: string, accountId: string) => void
  readonly onStart: () => void
}

/** Three steps on one card: drop the files, say which card each kind is, press one button. */
export function SimpleImport({ total, groups, reading, ready, waiting, problems, busy, onPick, onDrop, onChoose, onStart }: SimpleImportProps) {
  const unchosen = groups.filter((group) => group.accountId === '').length
  return <section className="simple-card simple-import" aria-label={localize("明細を取り込む")}
    onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); if (event.dataTransfer.files.length > 0) onDrop(event.dataTransfer.files) }}>
    <button type="button" className={`simple-drop${total === 0 ? '' : ' is-small'}`} onClick={onPick} disabled={busy}>
      {total === 0 && <span className="simple-empty-face"><KakeChanFace mood="happy" /></span>}
      <strong>{total === 0 ? localize("明細ファイルをここに置く") : localize("ファイルを追加")}</strong>
      {total === 0 && <small>{localize("カードやPayPay、銀行のCSV・PDFを、まとめて選べます。")}</small>}
    </button>
    {reading > 0 && <p className="simple-import-status" role="status">{localize("読み取っています…")} ({reading})</p>}
    {groups.length > 0 && <ul className="simple-import-groups">{groups.map((group) => <li key={group.key}>
      <span><strong>{group.label}</strong><small>{group.files}{localize("ファイル")} ・ {group.payments}{localize("件")}</small></span>
      {group.accounts.length === 0
        ? <small role="status">{localize("先に「設定」で口座を追加してください。")}</small>
        : <select aria-label={`${group.label} — ${localize("どの口座ですか？")}`} value={group.accountId} disabled={busy} onChange={(event) => onChoose(group.key, event.target.value)}>
          <option value="">{localize("どの口座ですか？")}</option>
          {group.accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
        </select>}
    </li>)}</ul>}
    {problems.length > 0 && <ul className="simple-import-problems" role="alert">{problems.map((problem) => <li key={problem.id}><strong>{problem.filename}</strong><span>{problem.message}</span></li>)}</ul>}
    {ready > 0 && <button type="button" className="primary-btn" disabled={busy || reading > 0} onClick={onStart}>{busy ? localize("取り込み中…") : <>{localize("取り込む")} ({ready})</>}</button>}
    {ready === 0 && unchosen > 0 && <p className="simple-import-status">{localize("口座を選ぶと取り込めます。")}</p>}
    {waiting > 0 && <p className="simple-import-status" role="status">{localize("下で内容を確認して、台帳に反映してください。")} ({waiting})</p>}
  </section>
}
