import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountDto } from '../../platform/types'
import { AddDataPage } from './AddDataPage'
import { useAddData, type UseAddDataClient } from './useAddData'
import type { FileOutcome } from './addData'

const mocks = vi.hoisted(() => ({ addFile: vi.fn(), preview: vi.fn(), change: vi.fn() }))
vi.mock('./addData', async (load) => ({ ...await load<object>(), addFile: mocks.addFile }))
vi.mock('../import/importService', async (load) => ({ ...await load<object>(), previewImportFiles: mocks.preview }))
vi.mock('../transactions/ledgerEdits', () => ({ changeTransactions: mocks.change }))

const account = (id: string, name: string, accountKind: AccountDto['accountKind'], accountSubtype: AccountDto['accountSubtype']): AccountDto => ({ id, name, accountKind, accountSubtype, currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' })
const accounts = [account('wallet', 'PayPay', 'ASSET', 'WALLET'), account('family-other-expense', 'その他', 'EXPENSE', 'OTHER'), account('family-food', '食費', 'EXPENSE', 'OTHER')]
const added: FileOutcome = { kind: 'ADDED', runId: 'run', accountId: 'wallet', added: 84, alreadyThere: 3, unsure: [{ key: 'x', name: '謎の店', transactionIds: ['t1', 't2'], totalJpy: 5000, categoryAccountId: 'family-other-expense' }] }

const reader = {} as never

function setup(outcomes: readonly FileOutcome[], client: Partial<Record<keyof UseAddDataClient, unknown>> = {}) {
  outcomes.forEach((outcome) => mocks.addFile.mockResolvedValueOnce(outcome))
  mocks.preview.mockResolvedValue([{ id: 'sha', filename: 'a.csv', issues: [], status: 'ready' }])
  const actions = { onChanged: vi.fn(), onOpenDetailed: vi.fn(), onOpenConnectors: vi.fn(), onOpenTransactions: vi.fn(), onOpenTidy: vi.fn() }
  const api = { queryTransactions: vi.fn(async () => ({ items: [], totalPages: 1 })), listRecentImports: vi.fn(async () => []), undoImport: vi.fn(async () => 84), queryStatementCoverage: vi.fn(async () => []), createClassificationRule: vi.fn(async () => ({})), listWatchedFolders: vi.fn(async (): Promise<unknown[]> => []), scanWatchedFolder: vi.fn(async () => ({})), listWatchedFileInbox: vi.fn(async (): Promise<unknown[]> => []), readWatchedFile: vi.fn(), ignoreWatchedFileInboxItem: vi.fn(async () => ({})), ...client }
  function Host() {
    const data = useAddData({ householdId: 'family', client: api as never, pdf: reader, onChanged: actions.onChanged })
    return <AddDataPage householdId="family" client={api as never} data={data} accounts={accounts} revision={0} openSite={vi.fn(async () => {})} waitingFiles={0} {...actions} />
  }
  render(<Host />)
  return { api, actions, drop: () => fireEvent.change(screen.getByLabelText('明細ファイルを選ぶ'), { target: { files: [new File(['x'], 'a.csv')] } }) }
}

describe('AddDataPage', () => {
  beforeEach(() => { localStorage.clear(); mocks.addFile.mockReset(); mocks.preview.mockReset(); mocks.change.mockReset().mockResolvedValue({ updated: 2, skipped: 0 }) })

  it('books a dropped file, asks about one shop and remembers the answer', async () => {
    const { api, actions, drop } = setup([added])
    drop()
    expect(await screen.findByText('84件を追加しました')).toBeInTheDocument()
    expect(screen.getByText('PayPay · +84件 · すでにある支払い 3')).toBeInTheDocument()
    expect(actions.onChanged).toHaveBeenCalledTimes(1)
    fireEvent.change(screen.getByLabelText('カテゴリーを選ぶ: 謎の店'), { target: { value: 'family-food' } })
    await waitFor(() => expect(screen.queryByText('謎の店')).not.toBeInTheDocument())
    expect(api.createClassificationRule).toHaveBeenCalledWith(expect.objectContaining({ merchantContains: '謎の店', categoryAccountId: 'family-food' }))
    expect(mocks.change).toHaveBeenCalledWith(expect.anything(), 'family', ['t1', 't2'], { categoryAccount: accounts[2] })
  })

  it('takes a file back only after a second click', async () => {
    const { api, drop } = setup([added])
    drop()
    fireEvent.click(await screen.findByRole('button', { name: '追加を取り消す: a.csv' }))
    expect(api.undoImport).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '消す' }))
    expect(await screen.findByText('取り消しました')).toBeInTheDocument()
    expect(api.undoImport).toHaveBeenCalledWith('run')
    expect(screen.queryByText('謎の店')).not.toBeInTheDocument()
  })

  it('keeps the file when it cannot be undone', async () => {
    const { drop } = setup([added], { undoImport: vi.fn(async () => { throw new Error('no') }) })
    drop()
    fireEvent.click(await screen.findByRole('button', { name: '追加を取り消す: a.csv' }))
    fireEvent.click(screen.getByRole('button', { name: '消す' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('取り消せませんでした')
    expect(screen.getByRole('button', { name: '追加を取り消す: a.csv' })).toBeInTheDocument()
  })

  it('goes on once the account is chosen', async () => {
    const { drop } = setup([{ kind: 'ASK_ACCOUNT', options: [accounts[0]] }, added])
    drop()
    fireEvent.click(await screen.findByRole('button', { name: 'PayPay' }))
    expect(await screen.findByText('84件を追加しました')).toBeInTheDocument()
    expect(mocks.addFile).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ accountId: 'wallet' }))
  })

  it('hands an unreadable file to the detailed screen', async () => {
    const { actions, drop } = setup([{ kind: 'UNREADABLE' }])
    drop()
    fireEvent.click(await screen.findByRole('button', { name: '手動で取り込む' }))
    expect(actions.onOpenDetailed).toHaveBeenCalledWith([expect.objectContaining({ id: 'sha' })])
  })

  it('lists earlier files with their own undo', async () => {
    const { api } = setup([], { listRecentImports: vi.fn(async () => [{ runId: 'old', originalFilename: 'old.csv', completedAt: '2026-12-01T00:00:00Z', postedCount: 5 }]) })
    const list = (await screen.findByText('old.csv')).closest('li')!
    fireEvent.click(within(list).getByRole('button', { name: '追加を取り消す: old.csv' }))
    fireEvent.click(within(list).getByRole('button', { name: '消す' }))
    await waitFor(() => expect(api.undoImport).toHaveBeenCalledWith('old'))
  })

  it('lets the user correct a receipt it could not read', async () => {
    const { drop } = setup([{ kind: 'ASK_RECEIPT', merchant: '八百屋', occurredOn: '', amountJpy: 1200 }, { kind: 'RECEIPT', runId: 'r', merchant: '八百屋', occurredOn: '2026-07-01', amountJpy: 1200, linked: false, unsure: [] }])
    drop()
    const add = await screen.findByRole('button', { name: '追加する' })
    expect(add).toBeDisabled()
    fireEvent.change(screen.getByLabelText('日付'), { target: { value: '2026-07-01' } })
    fireEvent.click(add)
    expect(await screen.findByText('1件を追加しました')).toBeInTheDocument()
    expect(mocks.addFile).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ receipt: { merchant: '八百屋', occurredOn: '2026-07-01', amountJpy: 1200 } }))
  })

  it('reads photos the phone put into the receipt folder and marks them done', async () => {
    const folder = { id: 'f', householdId: 'family', label: 'レシート Inbox', displayName: 'Receipts', isEnabled: true }
    const { api } = setup([{ kind: 'RECEIPT', runId: 'r', merchant: '八百屋', occurredOn: '2026-07-01', amountJpy: 1200, linked: true, unsure: [] }], {
      listWatchedFolders: vi.fn(async () => [folder]),
      listWatchedFileInbox: vi.fn(async () => [{ id: 'i1', watchedFolderId: 'f', relativePath: 'a.jpg', state: 'DISCOVERED' }, { id: 'i2', watchedFolderId: 'other', relativePath: 'b.csv', state: 'DISCOVERED' }, { id: 'i3', watchedFolderId: 'f', relativePath: 'c.jpg', state: 'IGNORED' }]),
      readWatchedFile: vi.fn(async () => ({ fileBytes: [1], fileName: 'a.jpg', mediaType: 'image/jpeg', modifiedUnixMs: 1 })),
    })
    expect(await screen.findByText(/すでに記録済みの支払い/)).toBeInTheDocument()
    await waitFor(() => expect(api.ignoreWatchedFileInboxItem).toHaveBeenCalledWith('family', 'i1'))
    expect(api.readWatchedFile).toHaveBeenCalledTimes(1)
  })
})
