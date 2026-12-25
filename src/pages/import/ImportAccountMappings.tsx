import type { ImportPreview } from '../../features/import/importService'
import type { CustomColumnRole } from '../../ingestion'
import { localize, localizeName } from '../../i18n'
import { rememberImportAccount } from '../../features/import/rememberedImportAccounts'
import { STANDARD_IMPORT_ACCOUNT_REQUIREMENTS, dedicatedBrokerageImport, eligibleMoneyForwardAccounts, moneyForwardInstitutions } from '../../features/import/importAccountRequirements'
import type { ImportMappings } from './useImportMappings'

const customColumnRoleLabels: Readonly<Record<CustomColumnRole, string>> = {
  DATE: '取引日', DESCRIPTION: '摘要', PAYEE: '支払先', EXTERNAL_ID: '外部ID',
  ACCOUNT_HINT: '口座ヒント', SIGNED_AMOUNT: '符号付き金額', DEBIT_AMOUNT: '支出額', CREDIT_AMOUNT: '収入額',
}

/** The questions a file format asks before it can be imported: which account, and for custom files which columns. */
export function ImportAccountMappings({ householdId, previews, mappings }: { readonly householdId: string | null; readonly previews: readonly ImportPreview[]; readonly mappings: ImportMappings }) {
  const {
    parserProfiles, customParserPreviews, customParserAccounts, setCustomParserAccounts, moneyForwardAccounts, setMoneyForwardAccounts,
    yuchoAccounts, setYuchoAccounts, standardImportAccounts, setInvestmentImportAccounts, reviewAccountOptionsFor, reviewParserOptionsFor,
    effectiveReviewAccountId, brokerageAccountOptionsFor, effectiveBrokerageAccountFor, effectiveReviewParser, chooseStandardAccount,
    applyCustomParserProfile, selectCustomParserProfile,
  } = mappings
  return <>
      {parserProfiles.length > 0 && previews.some((item) => /\.(?:csv|tsv)$/i.test(item.filename) && item.fileBytes) && <div className="custom-parser-files">
        <div><strong>{localize("保存済みプロファイルを明示的に適用")}</strong><small>{localize("組み込み判定を上書きする場合、ファイルとプロファイルを選んで実データをプレビューします。")}</small></div>
        {previews.filter((item) => /\.(?:csv|tsv)$/i.test(item.filename) && item.fileBytes).map((item) => {
          const preview = customParserPreviews[item.id]
          const errorCount = preview?.issues.filter((issue) => issue.severity === 'error').length ?? 0
          return <div className="custom-parser-file" key={item.id}>
            <span><strong>{item.filename}</strong><small>{item.detectedAdapterId ? localize(`現在: ${item.detectedAdapterId}`) : localize("組み込み形式では未対応")}</small></span>
            <select aria-label={localize(`${item.filename}の読み取りプロファイル`)} value={effectiveReviewParser(item)?.id ?? ''} onChange={(event) => selectCustomParserProfile(item, event.target.value)}><option value="">{localize("プロファイルを選択")}</option>{reviewParserOptionsFor(item).map((profile) => <option key={`${profile.id}@${profile.version}`} value={profile.id}>{profile.name}{localize("（優先度")} {profile.priority}）</option>)}</select>
            <button className="mini-btn" disabled={!effectiveReviewParser(item)} onClick={() => applyCustomParserProfile(item)}>{localize("適用してプレビュー")}</button>
            {preview && <div className="custom-parser-result">
              <strong>{preview.candidateCount}{localize("件の候補 /")} {preview.rejectedRowCount}{localize("行を除外 /")} {errorCount}{localize("件のエラー")}</strong>
              <span>{preview.encoding} {localize("・ 区切り「")}{preview.delimiter === '\t' ? 'TAB' : preview.delimiter}{localize("」・ ヘッダー行")} {preview.headerRow}</span>
              <label>{localize("取込先口座（口座ヒントは候補としてのみ使用）")}<select aria-label={localize(`${item.filename}の取込先口座`)} value={effectiveReviewAccountId(item, customParserAccounts[item.id])} onChange={(event) => setCustomParserAccounts((current) => ({ ...current, [item.id]: event.target.value }))}><option value="">{localize("口座を選択")}</option>{reviewAccountOptionsFor(item).filter((account) => account.accountKind === 'ASSET' || account.accountKind === 'LIABILITY').map((account) => <option key={account.id} value={account.id}>{localizeName(account.name)}</option>)}</select></label>
              <div>{preview.mappings.map((mapping) => <span className={mapping.columnIndex == null ? 'missing' : 'matched'} key={mapping.role}>{localize(customColumnRoleLabels[mapping.role])}: {mapping.configuredHeader} → {mapping.matchedHeader ?? localize("未一致")}</span>)}</div>
              {preview.issues.length > 0 && <ul>{preview.issues.slice(0, 6).map((issue, index) => <li key={`${issue.code}-${issue.row ?? 0}-${index}`}>{issue.row ? localize(`行 ${issue.row}: `) : ''}{localize(issue.message)}</li>)}</ul>}
              <small>{errorCount > 0 ? localize("エラーを解消して再プレビューするまで取込を開始できません。") : localize("この候補も次の「取込開始」後にレビューと個別承認が必要です。")}</small>
            </div>}
          </div>
        })}
      </div>}
      {previews.some((item) => item.detectedAdapterId === 'money-forward-me-household-ledger-v1' && item.status === 'ready') && <div className="custom-parser-files"><div><strong>{localize("Money Forward ME 家計簿CSV")}</strong><small>{localize("原本内の保有金融機関ごとにKakeFlow口座を明示します。振替と計算対象は元データを保持します。")}</small></div>{previews.filter((item) => item.detectedAdapterId === 'money-forward-me-household-ledger-v1' && item.status === 'ready').flatMap((item) => {
        const eligibleAccounts = eligibleMoneyForwardAccounts(reviewAccountOptionsFor(item))
        return moneyForwardInstitutions(item).map((institution, index) => <div className="custom-parser-file" key={`${item.id}:${institution}`}><span><strong>{institution}</strong><small>{item.filename} {localize("・ 口座を推測または自動作成しません。")}</small>{index === 0 && eligibleAccounts.length === 0 && <small id={`money-forward-account-empty-${item.id}`} role="status">{localize("設定ページで先に資産または負債口座を追加してください。追加するまで取込は開始できません。")}</small>}</span><select aria-label={localize(`${item.filename}の${institution}取込先口座`)} aria-describedby={eligibleAccounts.length === 0 ? `money-forward-account-empty-${item.id}` : undefined} disabled={eligibleAccounts.length === 0} value={effectiveReviewAccountId(item, moneyForwardAccounts[item.id]?.[institution])} onChange={(event) => setMoneyForwardAccounts((current) => ({ ...current, [item.id]: { ...current[item.id], [institution]: event.target.value } }))}><option value="">{localize("対応する口座を選択")}</option>{eligibleAccounts.map((account) => <option key={account.id} value={account.id}>{localizeName(account.name)}</option>)}</select></div>)
      })}</div>}
      {previews.some((item) => item.detectedAdapterId === 'yucho-direct-ledger-v1' && item.status === 'ready') && <div className="custom-parser-files"><div><strong>{localize("ゆうちょダイレクトCSV")}</strong><small>{localize("ZIP内のCSVもファイルごとに対応する銀行口座を明示的に選択します。")}</small></div>{previews.filter((item) => item.detectedAdapterId === 'yucho-direct-ledger-v1' && item.status === 'ready').map((item) => <div className="custom-parser-file" key={item.id}><span><strong>{item.filename}</strong><small>{localize("口座情報を推測せず、選択した銀行口座へ取り込みます。")}</small></span><select aria-label={localize(`${item.filename}のゆうちょ取込先口座`)} value={effectiveReviewAccountId(item, yuchoAccounts[item.id])} onChange={(event) => setYuchoAccounts((current) => ({ ...current, [item.id]: event.target.value }))}><option value="">{localize("銀行口座を選択")}</option>{reviewAccountOptionsFor(item).filter((account) => account.accountKind === 'ASSET' && account.accountSubtype === 'BANK').map((account) => <option key={account.id} value={account.id}>{localizeName(account.name)}</option>)}</select></div>)}</div>}
      {previews.some((item) => dedicatedBrokerageImport(item.detectedAdapterId) != null && item.status === 'ready') && <div className="custom-parser-files">{previews.filter((item) => dedicatedBrokerageImport(item.detectedAdapterId) != null && item.status === 'ready').map((item) => {
        const config = dedicatedBrokerageImport(item.detectedAdapterId)!
        const eligibleAccounts = brokerageAccountOptionsFor(item)
        const descriptionId = eligibleAccounts.length === 0 ? `investment-account-empty-${item.id}` : undefined
        return <div className="custom-parser-file" key={item.id}><span><strong>{config.title}</strong><small>{item.filename} ・ {config.description}</small><small>{config.accountHint}</small>{eligibleAccounts.length === 0 && <small id={descriptionId} role="status">{localize("設定ページで先に証券口座を追加してください。追加するまで保存できません。")}</small>}</span><select aria-label={localize(`${item.filename}の取込先証券口座`)} aria-describedby={descriptionId} disabled={eligibleAccounts.length === 0} value={effectiveBrokerageAccountFor(item)?.id ?? ''} onChange={(event) => setInvestmentImportAccounts((current) => ({ ...current, [item.id]: event.target.value }))}><option value="">{localize("証券口座を選択")}</option>{eligibleAccounts.map((account) => <option key={account.id} value={account.id}>{localizeName(account.name)}</option>)}</select></div>
      })}</div>}
      {previews.some((item) => item.detectedAdapterId != null && STANDARD_IMPORT_ACCOUNT_REQUIREMENTS[item.detectedAdapterId] != null && item.status === 'ready') && <div className="custom-parser-files"><div><strong>{localize("取込先口座を明示的に選択")}</strong><small>{localize("ファイル名、カード会社名、既定口座から推測せず、原本ごとに対応する口座を選択します。")}</small></div>{previews.filter((item) => item.detectedAdapterId != null && STANDARD_IMPORT_ACCOUNT_REQUIREMENTS[item.detectedAdapterId] != null && item.status === 'ready').map((item) => {
        const requirement = STANDARD_IMPORT_ACCOUNT_REQUIREMENTS[item.detectedAdapterId!]!
        const eligibleAccounts = reviewAccountOptionsFor(item).filter((account) => account.accountKind === requirement.kind && account.accountSubtype === requirement.subtype)
        return <div className="custom-parser-file" key={item.id}><span><strong>{item.filename}</strong><small>{item.adapterId} ・ {requirement.kindLabel}{localize("のみ選択できます。")}</small>{eligibleAccounts.length === 0 && <small id={`standard-account-empty-${item.id}`} role="status">{localize("設定ページで先に")}{requirement.kindLabel}{localize("を追加してください。追加するまで取込は開始できません。")}</small>}</span><select aria-label={localize(`${item.filename}の取込先${requirement.kindLabel}`)} disabled={eligibleAccounts.length === 0} value={effectiveReviewAccountId(item, standardImportAccounts[item.id])} onChange={(event) => { if (householdId && item.detectedAdapterId) rememberImportAccount(householdId, item.detectedAdapterId, event.target.value); chooseStandardAccount(item, event.target.value) }}><option value="">{requirement.kindLabel}{localize("を選択")}</option>{eligibleAccounts.map((account) => <option key={account.id} value={account.id}>{localizeName(account.name)}</option>)}</select></div>
      })}</div>}
  </>
}
