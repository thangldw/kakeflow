import { useEffect, useState } from 'react'
import { sha256Text } from '../../features/import/importService'
import type { ImportPreview } from '../../features/import/importService'
import { buildReceiptImport } from '../../features/import/receiptText'
import { paddleOcrDocument, paddleOcrRenderedPdfPages } from '../../features/import/paddleOcr'
import { parseRakutenStatementPdf } from '../../features/import/rakutenStatementPdf'
import { suggestBillDeadline } from '../../features/reminders/billDeadline'
import type { BillDeadlineSuggestion } from '../../features/reminders/billDeadline'
import type { PdfPasswordStatus } from '../../features/source-viewer/protectedPdfPlatform'
import { platformClient } from '../../platform'
import type { ExtractedDocumentDto, ImportPreviewDto } from '../../platform'
import { localize } from '../../i18n'
import { showToast } from '../../toast'
import { yen } from '../yen'
import { protectedPdfPlatform } from '../platforms'
import type { SetState } from './importTypes'
import type { StartTrackedImport } from './startTrackedImport'

export type DocumentReading = ReturnType<typeof useDocumentReading>

/** Reads receipts, bills and statements from pictures and PDFs, asking for a password or for OCR when a file needs it. */
export function useDocumentReading({ householdId, setPreviews, startTrackedImport, setStaged, setReceiptStagedIds, setActiveRun, setNotice, onChanged }: { readonly householdId: string | null; readonly setPreviews: SetState<ImportPreview[]>; readonly startTrackedImport: StartTrackedImport; readonly setStaged: SetState<Record<string, ImportPreviewDto>>; readonly setReceiptStagedIds: SetState<ReadonlySet<string>>; readonly setActiveRun: (id: string | null) => void; readonly setNotice: (notice: string) => void; readonly onChanged: () => void }) {
  const [protectedPdf, setProtectedPdf] = useState<{ itemId: string; status: Exclude<PdfPasswordStatus, 'SUCCESS'>; operation: 'EXTRACT' | 'OCR' } | null>(null)
  const [pdfOcrRequiredIds, setPdfOcrRequiredIds] = useState<ReadonlySet<string>>(() => new Set())
  // A payment deadline read from the text of a scanned bill, offered as a reminder the user can add (never added on its own).
  const [billSuggestions, setBillSuggestions] = useState<Record<string, BillDeadlineSuggestion>>({})

  useEffect(() => {
    setPdfOcrRequiredIds(new Set())
  }, [householdId])

  const addBillReminder = async (item: ImportPreview) => {
    const suggestion = billSuggestions[item.id]
    if (!householdId || !suggestion) return
    try {
      await platformClient.createPaymentReminder({ householdId, dueOn: suggestion.dueOn, label: item.filename.replace(/\.[^.]+$/u, '').slice(0, 200) || localize("請求書"), amountJpy: suggestion.amountJpy })
      setBillSuggestions((current) => { const next = { ...current }; delete next[item.id]; return next })
      showToast(localize("支払いリマインダーを追加しました。"))
    } catch { showToast(localize("支払いリマインダーを追加できませんでした。"), 'error') }
  }

  const extractDocument = async (item: ImportPreview, password?: string, requestedOperation?: 'EXTRACT' | 'OCR') => {
    if (!householdId || !item.fileBytes || !item.mediaType) return
    setActiveRun(item.id); setNotice('')
    try {
      const isImage = item.mediaType.startsWith('image/')
      const operation = requestedOperation ?? (!isImage && pdfOcrRequiredIds.has(item.id) ? 'OCR' : 'EXTRACT')
      let extracted: ExtractedDocumentDto
      if (isImage) extracted = await paddleOcrDocument(item.fileBytes, item.mediaType)
      else if (operation === 'OCR') {
        // A previous password challenge must not survive an engine/model/limit
        // failure after the password has already been accepted.
        setProtectedPdf(null)
        const attempt = await protectedPdfPlatform.renderForOcr(item.fileBytes, password)
        if (attempt.status !== 'SUCCESS') {
          if (attempt.status === 'PASSWORD_REQUIRED' || attempt.status === 'PASSWORD_INVALID' || attempt.status === 'PASSWORD_UNSUPPORTED') {
            setProtectedPdf({ itemId: item.id, status: attempt.status, operation: 'OCR' })
            setNotice(attempt.status === 'PASSWORD_UNSUPPORTED' ? localize("このPDFの暗号方式には対応していません。保護を解除したコピーを取り込んでください。") : localize("スキャンPDFをOCRするためのパスワードを入力してください。"))
          } else {
            const messages = {
              LIMIT_EXCEEDED: localize("このPDFはOCRのページ数または処理上限を超えています。32ページ以下のファイルに分割してください。"),
              FAILED: localize("スキャンPDFを画像へ変換できませんでした。原本は台帳へ反映されていません。"),
            } as const
            setNotice(messages[attempt.status])
          }
          return
        }
        extracted = await paddleOcrRenderedPdfPages(attempt.pages)
        setProtectedPdf(null)
      } else {
        const attempt = await protectedPdfPlatform.extract(item.fileBytes, password)
        if (attempt.status !== 'SUCCESS') {
          setProtectedPdf({ itemId: item.id, status: attempt.status, operation: 'EXTRACT' })
          setNotice(attempt.status === 'PASSWORD_UNSUPPORTED' ? localize("このPDFの暗号方式には対応していません。保護を解除したコピーを取り込んでください。") : localize("PDFを開くためのパスワードを入力してください。"))
          return
        }
        extracted = attempt.document
        setProtectedPdf(null)
        if (extracted.issues.includes('OCR_REQUIRED')) {
          setPdfOcrRequiredIds((current) => new Set(current).add(item.id))
          setNotice(extracted.issues.includes('EMBEDDED_TEXT_UNSUPPORTED')
            ? localize(`このPDFの埋め込み文字コードには直接対応できません。${extracted.pageCount ?? localize("全")}ページを端末内OCRで読み取ってください。`)
            : localize(`画像として保存されたPDFです。${extracted.pageCount ?? localize("全")}ページを端末内OCRで読み取る操作が必要です。`))
          return
        }
      }
      const billSuggestion = suggestBillDeadline(extracted.text)
      setBillSuggestions((current) => { const next = { ...current }; if (billSuggestion) next[item.id] = billSuggestion; else delete next[item.id]; return next })
      if (!isImage) {
        const rakutenStatement = parseRakutenStatementPdf(extracted)
        if (rakutenStatement) {
          const hasErrors = rakutenStatement.parsed.issues.some((issue) => issue.severity === 'error')
          const needsManualReview = rakutenStatement.parsed.issues.some((issue) => issue.code === 'RAKUTEN_PDF_TOTAL_MISMATCH')
          setPreviews((current) => current.map((preview) => preview.id === item.id ? {
            ...preview,
            adapterId: rakutenStatement.parsed.adapterId,
            detectedAdapterId: rakutenStatement.parsed.adapterId,
            parsed: rakutenStatement.parsed,
            encoding: extracted.regions?.some((region) => region.provenance === 'PDF_EMBEDDED_TEXT_RKSJ') ? 'PDF / Shift-JIS' : 'PDF / OCR',
            recordCount: rakutenStatement.detailCount,
            issues: rakutenStatement.parsed.issues,
            status: hasErrors ? 'error' : 'ready',
            parsedAt: new Date().toISOString(),
          } : preview))
          setPdfOcrRequiredIds((current) => { const next = new Set(current); next.delete(item.id); return next })
          if (hasErrors) {
            setNotice(localize("楽天カードPDFは読み取れましたが、請求額と明細合計を照合できません。原本内容を確認してください。"))
          } else if (needsManualReview) {
            setNotice(localize("楽天カードPDFを読み取りました。請求額と明細合計に差がありますが、取込先カード口座を選択してレビューへ進み、返金・調整行を手動で修正できます。原本PDFは変更しません。"))
          } else {
            const statement = rakutenStatement.parsed.records[0]
            setNotice(localize(`楽天カードPDF ${extracted.pageCount ?? 1}ページから${rakutenStatement.detailCount}件を抽出し、請求額${yen(statement.statementTotal ?? 0)}と照合しました。取込先カード口座を選択してからレビューへ進んでください。`))
          }
          return
        }
      }
      const normalized = await buildReceiptImport(extracted, {
        householdId, filename: item.filename, mediaType: item.mediaType, byteSize: item.fileBytes.byteLength,
        sha256: item.id, sourceModifiedAt: item.sourceModifiedAt ?? null, accountId: `${householdId}-cash`, sourceType: item.sourceType,
      }, () => globalThis.crypto.randomUUID(), sha256Text)
      if (!normalized.request) {
        const missingDate = normalized.fields.issues.includes('DATE_MISSING')
        const missingTotal = normalized.fields.issues.includes('TOTAL_MISSING')
        setNotice(normalized.fields.issues.includes('STATEMENT_LIKELY')
          ? localize("明細書形式のPDFは、1件の支出として取り込みません。原本内容を確認してください。")
          : missingDate && !missingTotal
            ? localize("OCRで合計金額は読み取れましたが、日付が画像にありません。日付が写った原本を選択してください。")
            : missingTotal && !missingDate
              ? localize("OCRで日付は読み取れましたが、合計金額を確定できません。合計欄が鮮明な画像を選択してください。")
              : localize("日付または合計金額を読み取れませんでした。内容を確認してください。"))
        return
      }
      const started = await startTrackedImport(item, normalized.request, item.fileBytes)
      const backendPreview = await platformClient.previewImport(started.runId)
      setStaged((current) => ({ ...current, [item.id]: backendPreview })); onChanged()
      setReceiptStagedIds((current) => new Set(current).add(item.id))
      setPdfOcrRequiredIds((current) => { const next = new Set(current); next.delete(item.id); return next })
      const candidatePages = normalized.pageResults.filter((page) => page.candidateCreated)
      const confidence = candidatePages.length > 0
        ? Math.min(...candidatePages.map((page) => Math.min(extracted.pages?.find((value) => value.pageNumber === page.pageNumber)?.confidenceBps ?? extracted.confidenceBps, page.fields.confidenceBps)))
        : extracted.confidenceBps
      if ((extracted.pageCount ?? 1) > 1) {
        setNotice(candidatePages.length > 0
          ? localize(`スキャンPDF ${extracted.pageCount}ページの原本を保存し、独立したレシートとして読めた${candidatePages.length}ページだけを支出候補にしました（最低信頼度 ${Math.round(confidence / 100)}%）。明細書ページは集約しません。`)
          : localize(`スキャンPDF ${extracted.pageCount}ページの原本とOCR結果を保存しました。独立したレシートとして確定できるページがないため、支出候補は作成していません。`))
      } else {
        setNotice(localize(`${isImage ? localize("PP-OCRv5によるレシート画像OCR") : extracted.method === 'OCR' ? localize("スキャンPDF 1ページのOCR") : localize("PDFの埋め込みテキスト")}から支出候補を抽出しました（信頼度 ${Math.round(confidence / 100)}%）。台帳への反映にはレビューと承認が必要です。`))
      }
    } catch {
      setNotice(item.mediaType.startsWith('image/') ? localize("PP-OCRv5で画像を読み取れませんでした。モデル資源、対応形式、画質を確認してください。") : localize("PDFを解析できませんでした。原本、パスワード、端末内OCRの状態を確認してください。"))
    } finally { setActiveRun(null) }
  }

  return { protectedPdf, setProtectedPdf, pdfOcrRequiredIds, billSuggestions, addBillReminder, extractDocument }
}
