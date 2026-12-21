import { emptyWorkspace, isoDate, type Draft, type Entry, type Party, type Workspace } from './model'
import { demoBillNumber, makeBill, sumMoney } from './gst'

const recent = (days: number) => isoDate(new Date(Date.now() - days * 86400000))
const uid = (index: number) => 'd1000000-0000-4000-8000-' + String(index).padStart(12, '0')
const people = [
  ['Mehta Enterprises', '9823402101', 'Pune', 42500],
  ['Patel Hardware', '9876501202', 'Mumbai', 18750],
  ['Sharma Interiors', '9822503103', 'Nashik', -8200],
  ['Nova Digital Studio', '9890217704', 'Pune', 12000],
  ['Gupta Steel Works', '9819100105', 'Nagpur', 35600],
  ['Aditi Home Decor', '9766001206', 'Pune', 0],
  ['Kumar & Sons', '9766702107', 'Kolhapur', -4250],
  ['Lotus Retail Co.', '9975300108', 'Aurangabad', 15100],
  ['Western Timber Supply', '9821000109', 'Mumbai', -27500],
  ['Metro Office Wholesale', '9850500110', 'Pune', -8200],
] as const

export function demoWorkspace(): Workspace {
  const ledger_entries: Entry[] = [
    { id: uid(30), party_id: uid(1), direction: 'got', amount: 15000, date: recent(0), note: 'Partial payment', method: 'UPI' },
    { id: uid(31), party_id: uid(1), direction: 'got', amount: 8000, date: recent(6), note: 'Payment received', method: 'Bank transfer' },
    { id: uid(32), party_id: uid(1), direction: 'gave', amount: 18000, date: recent(9), note: 'Opening order on credit', method: 'On account' },
  ]
  const workspace: Workspace = {
    ...emptyWorkspace,
    business: { name: 'Aarav Traders', gstin: '27AAPFA5321B1Z5', state: '27', address: '18 Market Yard Road, Pune, Maharashtra 411037', phone: '9876543210', email: 'accounts@example.com' },
    parties: people.map(([name, phone, city, opening], index): Party => ({
      id: uid(index + 1), kind: index >= 8 ? 'supplier' : 'customer', name, phone, email: '', gstin: index === 0 ? '27AABCM1205A1Z7' : '',
      state: '27', address: city + ', Maharashtra', opening, created_at: recent(index), due_date: index === 0 ? recent(-7) : null,
    })),
    ledger_entries,
    items: [
      { id: uid(50), name: 'Commercial plywood, 18 mm', hsn: '4412', unit: 'PCS', price: 2500, rate: 18, stock: 48 },
      { id: uid(51), name: 'Cabinet handle, brushed steel', hsn: '8302', unit: 'PCS', price: 350, rate: 18, stock: 120 },
      { id: uid(52), name: 'Office installation', hsn: '9954', unit: 'JOB', price: 6000, rate: 18, stock: 0 },
    ],
    expenses: [
      { id: uid(60), name: 'Delivery van fuel', category: 'Transport', date: recent(1), amount: 2450, method: 'UPI' },
      { id: uid(61), name: 'Shop rent', category: 'Rent', date: recent(5), amount: 15500, method: 'Bank transfer' },
    ],
    staff: [{ id: uid(70), name: 'Riya Kulkarni', role: 'Accounts', phone: '9823001234', email: 'riya@example.com' }],
    documents: [],
  }
  const sales: Draft[] = [
    { id: uid(80), kind: 'sale', party_id: uid(1), date: recent(3), place: '27', due_date: recent(-7), notes: '', reference: '', interstate: false, reverse_charge: false, lines: [
      { itemId: uid(50), name: 'Commercial plywood, 18 mm', hsn: '4412', unit: 'PCS', qty: 8, price: 2500, discount: 0, rate: 18, treatment: 'taxable' },
      { itemId: uid(51), name: 'Cabinet handle, brushed steel', hsn: '8302', unit: 'PCS', qty: 10, price: 350, discount: 0, rate: 18, treatment: 'taxable' },
    ] },
    { id: uid(81), kind: 'sale', party_id: uid(2), date: recent(1), place: '24', due_date: null, notes: 'Delivery to Gujarat warehouse', reference: '', interstate: false, reverse_charge: false, lines: [
      { itemId: uid(50), name: 'Commercial plywood, 18 mm', hsn: '4412', unit: 'PCS', qty: 5, price: 2500, discount: 0, rate: 18, treatment: 'taxable' },
    ] },
    { id: uid(82), kind: 'purchase', party_id: uid(9), date: recent(2), place: '27', due_date: null, notes: '', reference: 'WTS-425', interstate: false, reverse_charge: false, lines: [
      { itemId: uid(50), name: 'Commercial plywood, 18 mm', hsn: '4412', unit: 'PCS', qty: 20, price: 1100, discount: 0, rate: 18, treatment: 'taxable' },
    ] },
  ]
  for (const draft of sales) {
    const party = workspace.parties.find(contact => contact.id === draft.party_id)!
    const bill = makeBill(draft, workspace.business, party, demoBillNumber(draft, workspace))
    workspace.documents.push(bill)
    party.opening = sumMoney([party.opening, draft.kind === 'sale' ? -bill.totals.total : bill.totals.total])
  }
  const mehta = workspace.parties[0]
  mehta.opening = sumMoney([mehta.opening, 5000])
  return workspace
}
