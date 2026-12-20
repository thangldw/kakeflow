import { describe, expect, it } from 'vitest'
import { evaluateYenExpression } from './yen'

describe('evaluateYenExpression', () => {
  it('passes plain amounts through parseYenText rules', () => {
    expect(evaluateYenExpression('1,280')).toBe(1280)
    expect(evaluateYenExpression('')).toBe(0)
    expect(evaluateYenExpression('abc')).toBeNull()
    expect(evaluateYenExpression('-5')).toBeNull()
  })

  it('adds, subtracts, multiplies and divides with the usual precedence', () => {
    expect(evaluateYenExpression('1200+800')).toBe(2000)
    expect(evaluateYenExpression('3000÷3')).toBe(1000)
    expect(evaluateYenExpression('500×2-100')).toBe(900)
    expect(evaluateYenExpression('100+200×3')).toBe(700)
    expect(evaluateYenExpression('１２００＋８００')).toBe(2000)
    expect(evaluateYenExpression('300x2')).toBe(600)
  })

  it('rounds to whole yen and rejects incomplete, zero-divisor and negative results', () => {
    expect(evaluateYenExpression('1000÷3')).toBe(333)
    expect(evaluateYenExpression('1200+')).toBeNull()
    expect(evaluateYenExpression('100÷0')).toBeNull()
    expect(evaluateYenExpression('100-200')).toBeNull()
    expect(evaluateYenExpression('1++2')).toBeNull()
  })
})
