import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { AccountDto, HouseholdMemberDto, SavingsGoalDto, TransactionRowDto } from '../../../platform/types'
import { FamilyCard } from './FamilyCard'
import { SimpleFamily } from './SimpleFamily'
import { SimpleFixed } from './SimpleFixed'
import { SimpleAccounts } from './SimpleAccounts'
import { SimpleBudget } from './SimpleBudget'
import { SimpleLedger } from './SimpleLedger'
import { SimpleReviewControls } from './SimpleReviewControls'
import { SimpleSavings } from './SimpleSavings'

const account = (id: string, name: string) => ({ id, name, accountKind: 'EXPENSE', accountSubtype: 'OTHER' }) as unknown as AccountDto
const accounts = [account('food', '食費'), account('daily', '日用品'), account('h-other-expense', 'その他')]
const member = (id: string, displayName: string) => ({ id, displayName, status: 'ACTIVE' }) as unknown as HouseholdMemberDto
const row = (id: string, occurredOn: string, payee: string, amountJpy: number, categoryAccountId = 'food', transactionType = 'EXPENSE') => ({
  id, occurredOn, payee, description: null, amountJpy, transactionType, categoryAccountId, categoryName: accounts.find((item) => item.id === categoryAccountId)?.name ?? null, attributedMemberId: null, attributedMemberName: null,
}) as unknown as TransactionRowDto

describe('SimpleLedger', () => {
  const ROWS = [row('1', '2026-12-02', '八百屋', 500), row('2', '2026-12-02', '八百屋', 700), row('3', '2026-12-01', '謎の店', 900, 'h-other-expense'), row('4', '2026-12-01', '返品の店', 300, 'daily', 'REFUND'), row('5', '2026-12-01', 'チャージ', 1000, 'food', 'TRANSFER')]
  const setup = (over: Partial<ComponentProps<typeof SimpleLedger>> = {}) => {
    const props = { month: '2026-12', revision: 0, accounts, members: [member('m', 'Primary member')], loadRows: vi.fn().mockResolvedValue(ROWS), setCategory: vi.fn().mockResolvedValue({ updated: 1, skipped: 0 }), setMember: vi.fn().mockResolvedValue({ updated: 1, skipped: 0 }), onChanged: vi.fn(), onAdd: vi.fn(), onImport: vi.fn(), onTidy: vi.fn(), onOpenFamily: vi.fn(), onOpenDetailed: vi.fn(), ...over }
    render(<SimpleLedger {...props} />)
    return props
  }
  it('groups by day, newest first, with a total only where it adds something', async () => {
    setup()
    const days = await screen.findAllByRole('region')
    expect(days).toHaveLength(2)
    expect(within(days[0]).getByText('¥1,200')).toBeInTheDocument()
    expect(within(days[1]).getByText('+¥300')).toBeInTheDocument()
    expect(within(days[1]).getByRole('button', { name: /チャージ/ })).toBeDisabled()
  })
  it('files every payment to the shop this month in two taps, or only one when asked', async () => {
    const { setCategory, onChanged } = setup()
    fireEvent.click((await screen.findAllByRole('button', { name: /八百屋/ }))[0])
    fireEvent.click(screen.getByRole('button', { name: '日用品' }))
    await waitFor(() => expect(setCategory).toHaveBeenCalledWith(['1', '2'], 'daily'))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    fireEvent.click((await screen.findAllByRole('button', { name: /八百屋/ }))[0])
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: '日用品' }))
    await waitFor(() => expect(setCategory).toHaveBeenLastCalledWith(['1'], 'daily'))
  })
  it('says whose payment it is, and reports a refused change', async () => {
    const { setMember } = setup({ setMember: vi.fn().mockResolvedValue({ updated: 0, skipped: 1 }) })
    fireEvent.click(await screen.findByRole('button', { name: /謎の店/ }))
    fireEvent.click(screen.getByRole('button', { name: /わたし/ }))
    expect(setMember).toHaveBeenCalledWith('3', 'm')
    expect(await screen.findByRole('alert')).toHaveTextContent('変更できませんでした')
  })
  it('searches and narrows to payments without a category', async () => {
    setup()
    fireEvent.click(await screen.findByRole('button', { name: /未分類だけ/ }))
    expect(screen.queryByText('八百屋')).not.toBeInTheDocument()
    expect(screen.getByText('謎の店')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } })
    expect(screen.getByText('見つかりませんでした')).toBeInTheDocument()
  })
})

describe('SimpleBudget', () => {
  const client = (budgets: Record<string, { categoryAccountId: string; budgetJpy: number }[]>) => {
    const store = { ...budgets }
    return {
      listBudgets: vi.fn(async (_household: string, month: string) => (store[month] ?? []).map((item) => ({ householdId: 'h', month, categoryName: item.categoryAccountId, actualJpy: 0, remainingJpy: 0, ...item }))),
      queryDashboard: vi.fn(async ({ month }: { month: string }) => ({ expenseJpy: 9_000, incomeJpy: 0, expenseCategories: month === '2026-12' ? [{ accountId: 'food', name: '食費', amountJpy: 9_000 }] : [{ accountId: 'food', name: '食費', amountJpy: 29_500 }] })),
      upsertBudget: vi.fn(async (input: { month: string; categoryAccountId: string; budgetJpy: number }) => { store[input.month] = [...(store[input.month] ?? []).filter((item) => item.categoryAccountId !== input.categoryAccountId), input]; return input }),
      copyBudgets: vi.fn(async ({ fromMonth, toMonth }: { fromMonth: string; toMonth: string }) => { store[toMonth] = store[fromMonth]; return [] }),
    }
  }
  const show = (fake: ReturnType<typeof client>) => render(<SimpleBudget householdId="h" month="2026-12" revision={0} accounts={accounts} client={fake as never} onChanged={vi.fn()} />)
  it('starts from the last three months in one tap', async () => {
    const fake = client({})
    show(fake)
    fireEvent.click(await screen.findByRole('button', { name: /この予算ではじめる/ }))
    expect(await screen.findByText('¥9,000 / ¥30,000')).toBeInTheDocument()
    expect(fake.upsertBudget).toHaveBeenCalledWith({ householdId: 'h', month: '2026-12', categoryAccountId: 'food', budgetJpy: 30_000 })
    expect(fake.copyBudgets).not.toHaveBeenCalled()
  })
  it('keeps the carried-over budgets when one is changed', async () => {
    const fake = client({ '2026-11': [{ categoryAccountId: 'food', budgetJpy: 10_000 }, { categoryAccountId: 'daily', budgetJpy: 5_000 }] })
    show(fake)
    fireEvent.click(await screen.findByRole('button', { name: /食費/ }))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '20000' } })
    fireEvent.click(screen.getByRole('button', { name: '予算を保存する' }))
    expect(await screen.findByText('¥9,000 / ¥20,000')).toBeInTheDocument()
    expect(fake.copyBudgets).toHaveBeenCalledWith({ householdId: 'h', fromMonth: '2026-11', toMonth: '2026-12' })
    expect(screen.getByText('¥0 / ¥5,000')).toBeInTheDocument()
  })
})

describe('SimpleSavings', () => {
  it('completes a goal when its target is reached and leaves a paused one paused', async () => {
    const goal = (id: string, status: SavingsGoalDto['status']) => ({ id, householdId: 'h', name: id, targetJpy: 1000, savedJpy: 0, targetDate: '2027-12-31', status, createdAt: '', updatedAt: '' }) as SavingsGoalDto
    const updateSavingsGoal = vi.fn().mockResolvedValue({})
    render(<SimpleSavings householdId="h" revision={0} onChanged={vi.fn()} client={{ listSavingsGoals: vi.fn().mockResolvedValue([goal('trip', 'ACTIVE'), goal('car', 'PAUSED')]), createSavingsGoal: vi.fn(), updateSavingsGoal }} />)
    for (const [name, status] of [['trip', 'COMPLETED'], ['car', 'PAUSED']]) {
      const card = (await screen.findByRole('heading', { name })).closest('section')!
      fireEvent.change(within(card).getByRole('textbox'), { target: { value: '1000' } })
      fireEvent.click(within(card).getByRole('button'))
      await waitFor(() => expect(updateSavingsGoal).toHaveBeenLastCalledWith(expect.objectContaining({ id: name, savedJpy: 1000, status })))
    }
  })
})

describe('FamilyCard', () => {
  const client = { queryDashboard: vi.fn(async ({ attributionScope }: { attributionScope: { kind: string; memberId?: string } }) => ({ expenseJpy: attributionScope.kind === 'ALL' ? 10_000 : attributionScope.memberId === 'a' ? 3_000 : 0 })) }
  it('splits the month between the people and the whole family', async () => {
    render(<FamilyCard householdId="h" month="2026-12" revision={0} members={[member('a', 'はな'), member('b', 'けん')]} client={client as never} />)
    const items = within(await screen.findByRole('region', { name: 'だれが使ったか' })).getAllByRole('listitem').map((item) => item.textContent)
    expect(items).toEqual(['はな¥3,000', 'けん¥0', '家族みんな¥7,000'])
  })
  it('asks for nothing in a household of one', () => {
    client.queryDashboard.mockClear()
    const { container } = render(<FamilyCard householdId="h" month="2026-12" revision={0} members={[member('a', 'はな')]} client={client as never} />)
    expect(container).toBeEmptyDOMElement()
    expect(client.queryDashboard).not.toHaveBeenCalled()
  })
})

describe('SimpleReviewControls', () => {
  const decision = { candidateId: 'c', entries: [{ id: 'd', accountId: 'h-other-expense', side: 'DEBIT', amountJpy: 500 }, { id: 'k', accountId: 'card', side: 'CREDIT', amountJpy: 500 }] }
  it('changes only the category side of the journal and leaves the card side alone', () => {
    const onDecision = vi.fn(), onToggle = vi.fn()
    render(<SimpleReviewControls decision={decision as never} accounts={accounts} name="八百屋" detailed={false} onDecision={onDecision} onToggle={onToggle} />)
    fireEvent.change(screen.getByRole('combobox', { name: '八百屋 — カテゴリー' }), { target: { value: 'food' } })
    expect(onDecision.mock.calls[0][0].entries.map((entry: { accountId: string }) => entry.accountId)).toEqual(['food', 'card'])
    fireEvent.click(screen.getByRole('button', { name: 'くわしく' }))
    expect(onToggle).toHaveBeenCalled()
  })
  it('asks no category for a movement between own accounts', () => {
    render(<SimpleReviewControls decision={{ entries: [{ id: 'd', accountId: 'bank' }] } as never} accounts={accounts} name="x" detailed onDecision={vi.fn()} onToggle={vi.fn()} />)
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })
})

describe('SimpleFamily', () => {
  it('adds a person by name and renames one, keeping their other details', async () => {
    const client = { createHouseholdMember: vi.fn().mockResolvedValue({}), updateHouseholdMember: vi.fn().mockResolvedValue({}) }
    const onChanged = vi.fn().mockResolvedValue(undefined)
    render(<SimpleFamily householdId="h" members={[{ ...member('m', 'Primary member'), relationshipLabel: '母', sortOrder: 0 }]} client={client as never} onChanged={onChanged} onOpenDetailed={vi.fn()} />)
    fireEvent.change(screen.getByRole('textbox', { name: '家族の名前' }), { target: { value: ' はな ' } })
    fireEvent.click(screen.getByRole('button', { name: '追加する' }))
    await waitFor(() => expect(client.createHouseholdMember).toHaveBeenCalledWith(expect.objectContaining({ householdId: 'h', displayName: 'はな' })))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('button', { name: /わたし/ }))
    fireEvent.change(screen.getByRole('textbox', { name: '新しい名前' }), { target: { value: 'けん' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(client.updateHouseholdMember).toHaveBeenCalledWith({ householdId: 'h', memberId: 'm', displayName: 'けん', relationshipLabel: '母', sortOrder: 0 }))
  })
})

describe('SimpleFixed', () => {
  it('shows the monthly total and flags a payee that became more expensive', async () => {
    const payee = { normalizedPayee: 'net', displayPayee: 'ネット回線', expenseCategoryNames: ['通信費'], cadence: 'MONTHLY', typicalAmountJpy: 3000, latestAmountJpy: 3500, occurrenceCount: 6 }
    render(<SimpleFixed revision={0} onOpenDetailed={vi.fn()} load={vi.fn().mockResolvedValue({ totals: { recentThreeAverageJpy: 12_000, annualizedJpy: 144_000 }, segments: [{ topPayees: [payee] }] })} />)
    expect(await screen.findByText('¥12,000')).toBeInTheDocument()
    expect(screen.getByText('ネット回線')).toBeInTheDocument()
    expect(screen.getByText(/値上がり/)).toHaveTextContent('+¥500')
  })
})

describe('SimpleAccounts', () => {
  it('adds a card with the right ledger kind, and renames without touching anything else', async () => {
    const client = { createAccount: vi.fn().mockResolvedValue({}), renameAccount: vi.fn().mockResolvedValue({}) }
    render(<SimpleAccounts householdId="h" accounts={accounts} client={client as never} onChanged={vi.fn().mockResolvedValue(undefined)} />)
    fireEvent.click(screen.getByRole('button', { name: 'クレジットカード' }))
    fireEvent.change(screen.getByRole('textbox', { name: '名前' }), { target: { value: '楽天' } })
    fireEvent.click(screen.getByRole('button', { name: '追加する' }))
    await waitFor(() => expect(client.createAccount).toHaveBeenCalledWith(expect.objectContaining({ name: '楽天', accountKind: 'LIABILITY', accountSubtype: 'CREDIT_CARD', ownershipKind: 'HOUSEHOLD', visibility: 'SHARED' })))
    await waitFor(() => expect(screen.getByRole('textbox', { name: '名前' })).toHaveValue(''))
    // The ledger refuses ids over 64 characters; a household id alone takes 36.
    expect(client.createAccount.mock.calls[0][0].id).toHaveLength(36)
    fireEvent.click(screen.getByRole('button', { name: '食費' }))
    fireEvent.change(screen.getByRole('textbox', { name: '新しい名前' }), { target: { value: 'ごはん' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(client.renameAccount).toHaveBeenCalledWith({ householdId: 'h', accountId: 'food', name: 'ごはん' }))
  })
})
