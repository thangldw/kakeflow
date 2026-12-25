import { useEffect, useState } from 'react'
import { FileCheck2 } from 'lucide-react'
import { platformClient } from '../platform'
import type { AccountDto, ClassificationRuleDto, LastClassificationApplicationDto } from '../platform'
import { localize, localizeName } from '../i18n'
import { PageHeader } from './PageHeader'

export function RulesPage({ householdId, accounts }: { householdId: string | null; accounts: readonly AccountDto[] }) {
  const [rules, setRules] = useState<readonly ClassificationRuleDto[]>([])
  const [lastApplication, setLastApplication] = useState<LastClassificationApplicationDto | null>(null)
  const [name, setName] = useState('')
  const [merchant, setMerchant] = useState('')
  const [description, setDescription] = useState('')
  const [categoryAccountId, setCategoryAccountId] = useState('')
  const [labels, setLabels] = useState('')
  const [tags, setTags] = useState('')
  const [priority, setPriority] = useState('100')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const expenseAccounts = accounts.filter((account) => account.accountKind === 'EXPENSE')

  const reload = async () => {
    if (!householdId || platformClient.runtime !== 'tauri') return
    const [nextRules, latest] = await Promise.all([platformClient.listClassificationRules(householdId), platformClient.getLastClassificationApplication(householdId)])
    setRules(nextRules); setLastApplication(latest)
    setCategoryAccountId((current) => current || expenseAccounts[0]?.id || '')
  }
  useEffect(() => { void reload().catch(() => setNotice(localize("分類ルールを読み込めませんでした。"))) }, [householdId]) // eslint-disable-line react-hooks/exhaustive-deps

  const createRule = async () => {
    const parsedPriority = Number(priority)
    if (!householdId || !name.trim() || (!merchant.trim() && !description.trim()) || !categoryAccountId || !Number.isSafeInteger(parsedPriority) || parsedPriority < 0) {
      setNotice(localize("ルール名、照合条件、カテゴリー、優先度を確認してください。")); return
    }
    setBusy(true); setNotice('')
    try {
      await platformClient.createClassificationRule({
        id: crypto.randomUUID(), householdId, name: name.trim(), priority: parsedPriority, isEnabled: true,
        merchantContains: merchant.trim() || null, descriptionContains: description.trim() || null, categoryAccountId,
        labels: labels.split(',').map((value) => value.trim()).filter(Boolean), tags: tags.split(',').map((value) => value.trim().replace(/^#/, '')).filter(Boolean),
      })
      setName(''); setMerchant(''); setDescription(''); setLabels(''); setTags(''); await reload(); setNotice(localize("分類ルールを保存しました。"))
    } catch { setNotice(localize("分類ルールを保存できませんでした。")) }
    finally { setBusy(false) }
  }

  const toggleRule = async (rule: ClassificationRuleDto) => {
    setBusy(true)
    try { await platformClient.updateClassificationRule({ ...rule, isEnabled: !rule.isEnabled }); await reload() }
    catch { setNotice(localize("ルールの状態を変更できませんでした。")) }
    finally { setBusy(false) }
  }
  const deleteRule = async (rule: ClassificationRuleDto) => {
    if (!householdId) return
    setBusy(true)
    try { await platformClient.deleteClassificationRule(householdId, rule.id); await reload(); setNotice(localize("分類ルールを削除しました。")) }
    catch { setNotice(localize("分類ルールを削除できませんでした。")) }
    finally { setBusy(false) }
  }
  const displayedRules: readonly ClassificationRuleDto[] = platformClient.runtime === 'web' ? [
    { id: 'demo-grocery', householdId: 'demo', name: localize("スーパーを食費へ"), priority: 10, isEnabled: true, merchantContains: localize("成城石井, サミット"), descriptionContains: null, categoryAccountId: 'food', categoryName: localize("食費"), labels: [localize("共通支出")], tags: [localize("日常")], createdAt: '', updatedAt: '' },
    { id: 'demo-utilities', householdId: 'demo', name: localize("電気料金"), priority: 20, isEnabled: true, merchantContains: localize("東京電力"), descriptionContains: localize("電気料金"), categoryAccountId: 'utilities', categoryName: localize("住居・光熱"), labels: [localize("定期")], tags: [], createdAt: '', updatedAt: '' },
    { id: 'demo-legacy', householdId: 'demo', name: localize("旧コンビニ分類"), priority: 90, isEnabled: false, merchantContains: localize("コンビニ"), descriptionContains: null, categoryAccountId: 'food', categoryName: localize("食費"), labels: [], tags: [], createdAt: '', updatedAt: '' },
  ] : rules
  const displayedApplication: LastClassificationApplicationDto | null = platformClient.runtime === 'web' ? {
    transactionId: 'demo', payee: localize("成城石井"), description: null, ruleId: 'demo-grocery', ruleName: localize("スーパーを食費へ"), rulePriority: 10,
    merchantContains: localize("成城石井"), descriptionContains: null, categoryAccountId: 'food', categoryName: localize("食費"), labels: [localize("共通支出")], tags: [localize("日常")], appliedAt: '2026-07-16T09:00:00Z',
  } : lastApplication
  const createFromApplication = () => {
    if (!displayedApplication) return
    setName(localize(`${displayedApplication.payee ?? displayedApplication.ruleName}の分類`))
    setMerchant(displayedApplication.payee ?? displayedApplication.merchantContains ?? '')
    setDescription(displayedApplication.descriptionContains ?? '')
    if (expenseAccounts.some((account) => account.id === displayedApplication.categoryAccountId)) setCategoryAccountId(displayedApplication.categoryAccountId)
    setLabels(displayedApplication.labels.join(', ')); setTags(displayedApplication.tags.join(', '))
    globalThis.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return <><PageHeader eyebrow={localize("自動化")} title={localize("分類ルール")} description={localize("店舗名や摘要に一致する取引へ、説明可能なカテゴリー・ラベル・タグを適用します。")} />
    {notice && <div className="import-notice" role="status">{notice}</div>}
    {platformClient.runtime === 'tauri' && <section className="panel rule-builder"><div className="panel-head"><div><h2>{localize("新しいルール")}</h2><p>{localize("条件と分類結果を設定します。優先度の小さいルールから評価します。")}</p></div></div><div className="rule-form"><label className="rule-field rule-field--name"><span>{localize("ルール名")}</span><input aria-label={localize("ルール名")} value={name} onChange={(event) => setName(event.target.value)} placeholder={localize("コンビニを食費に分類")} /></label><label className="rule-field"><span>{localize("店舗名の条件")}</span><input aria-label={localize("店舗名の条件")} value={merchant} onChange={(event) => setMerchant(event.target.value)} placeholder={localize("店舗名に含む文字")} /></label><label className="rule-field"><span>{localize("摘要の条件")}</span><input aria-label={localize("摘要の条件")} value={description} onChange={(event) => setDescription(event.target.value)} placeholder={localize("摘要に含む文字（任意）")} /></label><label className="rule-field rule-field--category"><span>{localize("分類先カテゴリー")}</span><select aria-label={localize("分類先カテゴリー")} value={categoryAccountId} onChange={(event) => setCategoryAccountId(event.target.value)}><option value="">{localize("カテゴリーを選択")}</option>{expenseAccounts.map((account) => <option key={account.id} value={account.id}>{localizeName(account.name)}</option>)}</select></label><label className="rule-field"><span>{localize("ラベル")}</span><input aria-label={localize("ラベル")} value={labels} onChange={(event) => setLabels(event.target.value)} placeholder={localize("定期購入, 控除対象")} /></label><label className="rule-field"><span>{localize("タグ")}</span><input aria-label={localize("タグ")} value={tags} onChange={(event) => setTags(event.target.value)} placeholder={localize("#家族, #旅行")} /></label><label className="rule-field rule-field--priority"><span>{localize("優先度")}</span><input aria-label={localize("ルール優先度")} type="number" min="0" value={priority} onChange={(event) => setPriority(event.target.value)} /></label><button className="primary-btn rule-save" disabled={busy || expenseAccounts.length === 0} onClick={() => void createRule()}>{localize("ルールを保存")}</button></div></section>}
    <div className="rules-workspace"><section className="panel rule-list"><div className="panel-head"><div><h2>{localize("保存済みルール")}</h2><p>{displayedRules.length}{localize("件・優先度順")}</p></div></div><div className="rule-table-head"><span>{localize("優先")}</span><span>{localize("ルール名・条件")}</span><span>{localize("結果")}</span><span>{localize("状態")}</span></div>{displayedRules.length === 0 ? <p className="empty-state">{localize("分類ルールはまだありません。")}</p> : displayedRules.map((rule) => <article key={rule.id} className={rule.isEnabled ? '' : 'disabled'}><b>{rule.priority}</b><div><strong>{rule.name}</strong><code>{[rule.merchantContains && localize(`店名 ⊃ [${rule.merchantContains}]`), rule.descriptionContains && localize(`摘要 ⊃ [${rule.descriptionContains}]`)].filter(Boolean).join(' AND ')}</code></div><div><strong>{rule.categoryName}</strong><span className="rule-chips">{rule.labels.map((label) => <span key={`l-${label}`}>{label}</span>)}{rule.tags.map((tag) => <span key={`t-${tag}`}>#{tag}</span>)}</span></div><button role="switch" aria-checked={rule.isEnabled} className="rule-switch" disabled={busy || platformClient.runtime === 'web'} onClick={() => void toggleRule(rule)}><span />{rule.isEnabled ? localize("有効") : localize("無効")}</button>{platformClient.runtime === 'tauri' && <button className="text-btn" disabled={busy} onClick={() => void deleteRule(rule)}>{localize("削除")}</button>}</article>)}</section><aside className="panel rule-explanation"><div className="panel-head"><div><h2>{localize("なぜ一致したか")}</h2><p>{localize("最後に適用した分類")}</p></div><FileCheck2 size={18} /></div>{displayedApplication ? <><dl><div><dt>{localize("取引")}</dt><dd>{displayedApplication.payee ?? displayedApplication.description ?? displayedApplication.transactionId}</dd></div><div><dt>{localize("一致条件")}</dt><dd><code>{[displayedApplication.merchantContains && localize(`店名 ⊃ [${displayedApplication.merchantContains}]`), displayedApplication.descriptionContains && localize(`摘要 ⊃ [${displayedApplication.descriptionContains}]`)].filter(Boolean).join(' AND ') || localize("保存済み条件")}</code></dd></div><div><dt>{localize("採用ルール")}</dt><dd>{displayedApplication.ruleName}{displayedApplication.rulePriority == null ? '' : localize(`（優先度 ${displayedApplication.rulePriority}）`)}</dd></div><div><dt>{localize("結果")}</dt><dd>{[displayedApplication.categoryName, ...displayedApplication.labels, ...displayedApplication.tags.map((tag) => `#${tag}`)].join(' ・ ')}</dd></div><div><dt>{localize("適用日時")}</dt><dd>{new Date(displayedApplication.appliedAt).toLocaleString('ja-JP')}</dd></div></dl><p>{localize("ルール適用履歴から読み込んだ結果です。信頼度スコアによる自動確定は行いません。")}</p><button className="primary-btn" disabled={platformClient.runtime === 'web'} onClick={createFromApplication}>{localize("修正からルールを作成")}</button></> : <div className="rule-explanation-empty"><p>{localize("まだ分類ルールの適用履歴がありません。")}</p><small>{localize("取引詳細からルールを適用すると、採用条件と結果がここに残ります。")}</small></div>}</aside></div>
  </>
}
