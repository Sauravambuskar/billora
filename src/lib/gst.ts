import Decimal from 'decimal.js'
import { type Amounts, type Bill, type Business, type Draft, type Line, type Party, type Workspace, documents } from './model'

Decimal.set({ precision: 32, rounding: Decimal.ROUND_HALF_UP })
const paise = (value: Decimal) => value.toDecimalPlaces(2)
const utgstStates = new Set(['04', '26', '31', '35', '38'])
export const sumMoney = (values: number[]) => values.reduce((sum, value) => sum.plus(value), new Decimal(0)).toNumber()
export const emptyAmounts: Amounts = { gross: 0, discountValue: 0, taxable: 0, cgst: 0, sgst: 0, utgst: 0, igst: 0, total: 0 }

export function addAmounts(lines: Amounts[]): Amounts {
  return Object.fromEntries(Object.keys(emptyAmounts).map(key => [key, sumMoney(lines.map(line => line[key as keyof Amounts]))])) as unknown as Amounts
}

export function priceLine(line: Line, sellerState: string, place: string, forceInterstate: boolean, reverseCharge: boolean) {
  const gross = paise(new Decimal(line.qty).times(line.price))
  const discount = paise(gross.times(line.discount).dividedBy(100))
  const taxable = gross.minus(discount)
  const rate = line.treatment === 'taxable' ? line.rate : 0
  const interstate = forceInterstate || sellerState !== place
  const component = interstate ? new Decimal(0) : paise(taxable.times(rate).dividedBy(200))
  const integrated = interstate ? paise(taxable.times(rate).dividedBy(100)) : new Decimal(0)
  const ut = utgstStates.has(place)
  return {
    ...line, rate, gross: gross.toNumber(), discountValue: discount.toNumber(), taxable: taxable.toNumber(),
    cgst: component.toNumber(), sgst: ut ? 0 : component.toNumber(), utgst: ut ? component.toNumber() : 0,
    igst: integrated.toNumber(), total: (reverseCharge ? taxable : taxable.plus(component.times(2)).plus(integrated)).toNumber(),
  }
}

export function makeBill(draft: Draft, business: Business, party: Party, number: string): Bill {
  const { name, gstin, state, address, phone, email } = party
  const contact = { name, gstin, state, address, phone, email }
  const seller = draft.kind === 'purchase' ? contact : business
  const buyer = draft.kind === 'purchase' ? business : contact
  const lines = draft.lines.map(line => priceLine(line, seller.state, draft.place, draft.interstate, draft.reverse_charge))
  return { ...draft, number, seller: { ...seller }, buyer: { ...buyer }, lines, totals: addAmounts(lines) }
}

export function financialYear(date: string) {
  const year = Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 4 ? 1 : 0)
  return String(year).slice(-2)
}

export function demoBillNumber(draft: Draft, workspace: Workspace) {
  const prefix = `${documents[draft.kind].prefix}-${financialYear(draft.date)}-`
  const last = Math.max(0, ...workspace.documents.filter(bill => bill.number.startsWith(prefix)).map(bill => Number(bill.number.slice(prefix.length))))
  return prefix + String(last + 1).padStart(5, '0')
}

export function partyHistory(workspace: Workspace, partyId: string) {
  const manual = workspace.ledger_entries.filter(entry => entry.party_id === partyId)
  const billed = workspace.documents.filter(doc => doc.party_id === partyId && (doc.kind === 'sale' || doc.kind === 'purchase')).map(doc => ({
    id: doc.id, party_id: partyId, direction: doc.kind === 'sale' ? 'gave' as const : 'got' as const,
    amount: doc.totals.total, date: doc.date, note: doc.number + (doc.notes ? ' · ' + doc.notes : ''), method: 'On account',
  }))
  return [...manual, ...billed].sort((a, b) => b.date.localeCompare(a.date))
}

export function partyBalance(workspace: Workspace, party: Party) {
  return sumMoney([party.opening, ...partyHistory(workspace, party.id).map(entry => entry.direction === 'gave' ? entry.amount : -entry.amount)])
}

export function stockOnHand(workspace: Workspace, itemId: string, opening: number) {
  return sumMoney([opening, ...workspace.documents.flatMap(doc => doc.kind === 'sale' || doc.kind === 'purchase'
    ? doc.lines.filter(line => line.itemId === itemId).map(line => doc.kind === 'purchase' ? line.qty : -line.qty) : [])])
}
