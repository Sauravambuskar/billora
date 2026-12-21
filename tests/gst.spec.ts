import { expect, test } from '@playwright/test'
import { addAmounts, financialYear, priceLine } from '../src/lib/gst'
import type { Line } from '../src/lib/model'

const line: Line = {
  itemId: null, name: 'Office chair', hsn: '9401', unit: 'NOS',
  qty: 2, price: 1000, discount: 10, rate: 18, treatment: 'taxable',
}

test('GST applies to the discounted base and selects the applicable tax components', () => {
  const intra = priceLine(line, '27', '27', false, false)
  expect(intra).toMatchObject({ gross: 2000, discountValue: 200, taxable: 1800, cgst: 162, sgst: 162, igst: 0, total: 2124 })
  expect(priceLine(line, '04', '04', false, false)).toMatchObject({ cgst: 162, sgst: 0, utgst: 162, total: 2124 })
  expect(priceLine(line, '27', '24', false, false)).toMatchObject({ cgst: 0, sgst: 0, igst: 324, total: 2124 })
  expect(priceLine(line, '27', '27', true, false)).toMatchObject({ cgst: 0, sgst: 0, igst: 324 })
  expect(priceLine(line, '27', '24', false, true)).toMatchObject({ igst: 324, total: 1800 })
  expect(priceLine({ ...line, treatment: 'exempt' }, '27', '24', false, false)).toMatchObject({ rate: 0, igst: 0, total: 1800 })
  expect(addAmounts([intra, intra]).total).toBe(4248)
})

test('GST rounds to paise and invoice series follow the April financial year boundary', () => {
  expect(priceLine({ ...line, qty: 1, price: .5, discount: 0, rate: 5 }, '27', '24', false, false).igst).toBe(.03)
  expect(financialYear('2027-03-31')).toBe('26')
  expect(financialYear('2027-04-01')).toBe('27')
})
