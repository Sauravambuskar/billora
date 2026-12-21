export type PartyKind = 'customer' | 'supplier'
export type DocumentKind = 'sale' | 'purchase' | 'challan' | 'proforma' | 'quote'
export type TaxTreatment = 'taxable' | 'zero' | 'nil' | 'exempt' | 'non'
export type Direction = 'gave' | 'got'

export interface Business {
  name: string
  gstin: string
  state: string
  address: string
  phone: string
  email: string
}

export interface Party {
  id: string
  kind: PartyKind
  name: string
  phone: string
  email: string
  gstin: string
  state: string
  address: string
  opening: number
  due_date: string | null
  created_at: string
}

export interface Item {
  id: string
  name: string
  hsn: string
  unit: string
  price: number
  rate: number
  stock: number
}

export interface Entry {
  id: string
  party_id: string | null
  direction: Direction
  amount: number
  date: string
  note: string
  method: string
}

export interface Expense {
  id: string
  name: string
  category: string
  date: string
  amount: number
  method: string
}

export interface Staff {
  id: string
  name: string
  role: string
  phone: string
  email: string
}

export interface Line {
  itemId: string | null
  name: string
  hsn: string
  unit: string
  qty: number
  price: number
  discount: number
  rate: number
  treatment: TaxTreatment
}

export interface Amounts {
  gross: number
  discountValue: number
  taxable: number
  cgst: number
  sgst: number
  utgst: number
  igst: number
  total: number
}

export type PricedLine = Line & Amounts

export interface Draft {
  id: string
  kind: DocumentKind
  party_id: string
  date: string
  place: string
  due_date: string | null
  notes: string
  reference: string
  interstate: boolean
  reverse_charge: boolean
  lines: Line[]
}

export interface Bill extends Draft {
  number: string
  seller: Business
  buyer: Business
  lines: PricedLine[]
  totals: Amounts
}

export interface Workspace {
  business: Business
  parties: Party[]
  items: Item[]
  ledger_entries: Entry[]
  expenses: Expense[]
  staff: Staff[]
  documents: Bill[]
}

export type Collection = Exclude<keyof Workspace, 'business' | 'documents'>
export type Page = 'customers' | 'suppliers' | 'sales' | 'purchases' | 'challans' | 'proforma' | 'quotes' | 'items' | 'expenses' | 'cashbook' | 'staff' | 'party-reports' | 'gst-reports' | 'settings'

export const documents: Record<DocumentKind, { title: string; page: Page; prefix: string }> = {
  sale: { title: 'Sales invoice', page: 'sales', prefix: 'INV' },
  purchase: { title: 'Purchase bill', page: 'purchases', prefix: 'PUR' },
  challan: { title: 'Delivery challan', page: 'challans', prefix: 'DC' },
  proforma: { title: 'Proforma invoice', page: 'proforma', prefix: 'PI' },
  quote: { title: 'Quotation', page: 'quotes', prefix: 'QT' },
}

export const states: Record<string, string> = {
  '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh',
  '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh',
  '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur',
  '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal',
  '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat',
  '26': 'Dadra and Nagar Haveli and Daman and Diu', '27': 'Maharashtra', '29': 'Karnataka',
  '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands', '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh',
  '97': 'Other Territory', '96': 'Outside India',
}

export const treatments: Record<TaxTreatment, string> = {
  taxable: 'Taxable', zero: 'Zero-rated without payment', nil: 'Nil-rated', exempt: 'Exempt', non: 'Non-GST',
}

export const emptyBusiness: Business = { name: '', gstin: '', state: '27', address: '', phone: '', email: '' }
export const emptyWorkspace: Workspace = { business: emptyBusiness, parties: [], items: [], ledger_entries: [], expenses: [], staff: [], documents: [] }

export const money = (value: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 2,
}).format(value)
export const isoDate = (date = new Date()) => new Intl.DateTimeFormat('en-CA', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Kolkata',
}).format(date)
export const displayDate = (date: string) => date ? new Intl.DateTimeFormat('en-IN', {
  day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
}).format(new Date(date.slice(0, 10) + 'T00:00:00Z')) : '—'
export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(word => word[0]?.toUpperCase()).join('')
export const gstinPattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/
export const id = () => crypto.randomUUID()
