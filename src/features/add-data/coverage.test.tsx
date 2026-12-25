import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountCoverageDto, AccountDto } from '../../platform/types'
import { coverageRows, missingCount } from './coverage'
import { CoverageTable } from './CoverageTable'

const account = (id: string, name: string, accountSubtype: AccountDto['accountSubtype']): AccountDto => ({ id, name, accountKind: accountSubtype === 'CREDIT_CARD' ? 'LIABILITY' : 'ASSET', accountSubtype, currency: 'JPY', ownershipKind: 'HOUSEHOLD', ownerMemberId: null, ownerMemberName: null, visibility: 'SHARED' })
const bank = account('bank', '三井住友銀行', 'BANK')
const card = account('card', '楽天カード', 'CREDIT_CARD')
type File = AccountCoverageDto['files'][number]
const file = (importedOn: string, ...months: readonly (readonly [string, number, string])[]): File => ({ importedOn, months: months.map(([month, rows, day]) => ({ month, rows, lastOn: `${month}-${day}` })) })
const statuses = (item: AccountDto, files: readonly File[], today: string, firstPostedOn: string | null = null) => {
  const cells = coverageRows([{ accountId: item.id, firstPostedOn, files }], [item], today)[0].cells
  return Object.fromEntries(cells.map((cell) => [cell.month, cell.status]))
}

describe('coverageRows', () => {
  it('spots the hole between two files and counts a quiet month inside one file as covered', () => {
    const result = statuses(bank, [file('2026-09-02', ['2026-05', 3, '20'], ['2026-08', 1, '04']), file('2026-12-05', ['2026-10', 4, '28'], ['2026-11', 2, '09'])], '2026-12-25')
    expect(result).toMatchObject({ '2026-04': 'NONE', '2026-05': 'FULL', '2026-06': 'FULL', '2026-08': 'FULL', '2026-09': 'MISSING', '2026-10': 'FULL', '2026-11': 'FULL', '2026-12': 'LATER' })
    expect(Object.keys(result)).toHaveLength(12)
  })

  it('knows a file saved before the month ended holds only part of it', () => {
    const early = file('2026-11-20', ['2026-11', 5, '18'])
    expect(statuses(bank, [early], '2026-12-25')['2026-11']).toBe('PARTIAL')
    expect(statuses(bank, [early, file('2026-12-03', ['2026-11', 7, '27'])], '2026-12-25')['2026-11']).toBe('FULL')
  })

  it('does not take a late purchase for that month\'s card statement', () => {
    expect(statuses(card, [file('2026-12-16', ['2026-10', 1, '30'], ['2026-11', 40, '30'])], '2026-12-25', '2026-10-02')).toMatchObject({ '2026-10': 'PARTIAL', '2026-11': 'FULL' })
  })

  it('waits for the day a statement comes out before calling it missing', () => {
    const files = [file('2026-12-16', ['2026-11', 40, '30'])]
    expect(statuses(card, files, '2027-01-14')).toMatchObject({ '2026-12': 'LATER', '2027-01': 'LATER' })
    expect(statuses(card, files, '2027-01-15')).toMatchObject({ '2026-12': 'MISSING', '2027-01': 'LATER' })
    expect(statuses(bank, files, '2027-01-03')['2026-12']).toBe('MISSING')
  })

  it('shows an account only the other side ever wrote to as missing', () => {
    const rows = coverageRows([{ accountId: 'bank', firstPostedOn: '2026-10-08', files: [] }], [bank, card], '2026-12-25')
    expect(rows).toHaveLength(1)
    expect(missingCount(rows)).toBe(2)
  })
})

describe('CoverageTable', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-25T03:00:00Z') }) })
  afterEach(() => { vi.useRealTimers() })
  const setup = (query: () => Promise<readonly AccountCoverageDto[]>, openSite = vi.fn(async () => {})) => {
    const onChooseFile = vi.fn()
    render(<CoverageTable householdId="family" client={{ queryStatementCoverage: query }} accounts={[bank, card]} revision={0} openSite={openSite} onChooseFile={onChooseFile} />)
    return { onChooseFile, openSite }
  }

  it('offers the download page and the file picker for a missing month', async () => {
    const { onChooseFile, openSite } = setup(async () => [{ accountId: 'card', firstPostedOn: '2026-10-01', files: [file('2026-11-16', ['2026-10', 9, '30'])] }])
    fireEvent.click(await screen.findByRole('button', { name: '楽天カード 11/2026: 明細がありません' }))
    const detail = screen.getByRole('status')
    fireEvent.click(within(detail).getByRole('button', { name: 'サイトを開く' }))
    expect(openSite).toHaveBeenCalledWith('https://www.rakuten-card.co.jp/e-navi/')
    fireEvent.click(within(detail).getByRole('button', { name: 'ファイルを選ぶ' }))
    expect(onChooseFile).toHaveBeenCalledTimes(1)
  })

  it('asks for nothing when the month is complete', async () => {
    setup(async () => [{ accountId: 'bank', firstPostedOn: null, files: [file('2026-12-02', ['2026-11', 9, '28'])] }])
    fireEvent.click(await screen.findByRole('button', { name: '三井住友銀行 11/2026: そろっています' }))
    expect(screen.getByRole('status')).toHaveTextContent('最後の支払い 28/11')
    expect(screen.queryByRole('button', { name: 'ファイルを選ぶ' })).not.toBeInTheDocument()
    expect(screen.getByText('すべての月の明細がそろっています。')).toBeInTheDocument()
  })

  it('says so when it cannot be loaded', async () => {
    setup(async () => { throw new Error('no') })
    expect(await screen.findByText('この表を読み込めませんでした。')).toBeInTheDocument()
  })
})
