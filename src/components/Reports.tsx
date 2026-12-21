import { useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Download, FileSpreadsheet, Wallet } from 'lucide-react'
import { addAmounts, partyHistory, sumMoney } from '../lib/gst'
import { displayDate, isoDate, money, states, treatments, type Bill, type PartyKind, type Workspace } from '../lib/model'
import { errorMessage } from '../lib/store'
import type { ReportTable } from '../lib/export'
import { Alert, Button, Field, Metric, PageTitle, Table } from './ui'

type Report = 'transactions' | 'cashbook' | 'sales' | 'purchases' | 'sales-day' | 'purchases-day' | 'gstr1' | 'gstr2' | 'gstr3b'
const names: Record<Report, string> = {
  transactions: 'Transactions', cashbook: 'Cashbook', sales: 'Sales report', purchases: 'Purchase report', 'sales-day': 'Sales day-wise',
  'purchases-day': 'Purchase day-wise', gstr1: 'GSTR-1', gstr2: 'GSTR-2 purchase register', gstr3b: 'GSTR-3B',
}
const gstTabs: Report[] = ['gstr3b', 'gstr1', 'gstr2', 'sales', 'purchases', 'sales-day', 'purchases-day']
const partyTabs: Report[] = ['transactions', 'cashbook']

function periodDates(value: string) {
  const today = isoDate()
  const [year, month] = today.split('-').map(Number)
  const date = (y: number, m: number, day: number) => new Date(Date.UTC(y, m, day)).toISOString().slice(0, 10)
  if (value === 'all') return ['', '']
  if (value === 'fy') {
    const start = month < 4 ? year - 1 : year
    return [date(start, 3, 1), date(start + 1, 2, 31)]
  }
  const selected = value === 'last' ? month - 1 : month
  return [date(year, selected - 1, 1), date(year, selected, 0)]
}

export function cashRows(workspace: Workspace) {
  return [...workspace.ledger_entries, ...workspace.expenses.map(expense => ({
    id: expense.id, party_id: null, direction: 'gave' as const, amount: expense.amount, date: expense.date, method: expense.method, note: expense.name,
  }))].sort((a, b) => b.date.localeCompare(a.date))
}

const taxHeadings = ['Supply value (₹)', 'IGST (₹)', 'CGST (₹)', 'SGST / UTGST (₹)']
const taxValues = (totals: Bill['totals']) => [totals.taxable, totals.igst, totals.cgst, sumMoney([totals.sgst, totals.utgst])]

function gstSummary(bills: Bill[]): ReportTable[] {
  const sales = bills.filter(bill => bill.kind === 'sale')
  const purchases = bills.filter(bill => bill.kind === 'purchase')
  const totalsFor = (docs: Bill[], types: string[]) => taxValues(addAmounts(docs.flatMap(bill => bill.lines.filter(line => types.includes(line.treatment)))))
  const normalSales = sales.filter(bill => !bill.reverse_charge)
  const interstate = normalSales.filter(bill => !bill.buyer.gstin && (bill.interstate || bill.seller.state !== bill.place))
  const statesWithTax = [...new Set(interstate.filter(bill => bill.lines.some(line => line.treatment === 'taxable')).map(bill => bill.place))].sort()
  return [
    { title: '3.1 Outward supplies and inward reverse charge', headings: ['Nature of supply', ...taxHeadings], rows: [
      ['(a) Outward taxable supplies', ...totalsFor(normalSales, ['taxable'])],
      ['(b) Zero-rated outward supplies', ...totalsFor(sales, ['zero'])],
      ['(c) Nil-rated and exempt outward supplies', ...totalsFor(sales, ['nil', 'exempt'])],
      ['(d) Inward supplies liable to reverse charge', ...totalsFor(purchases.filter(bill => bill.reverse_charge), ['taxable'])],
      ['(e) Non-GST outward supplies', ...totalsFor(sales, ['non'])],
    ] },
    { title: '3.2 Inter-state sales to unregistered recipients', headings: ['Place of supply', 'Supply value (₹)', 'IGST (₹)'], rows: statesWithTax.map(place => {
      const [value, igst] = totalsFor(interstate.filter(bill => bill.place === place), ['taxable'])
      return [states[place] ?? place, value, igst]
    }) },
    { title: 'Purchase tax recorded for reconciliation', headings: ['Purchase type', ...taxHeadings], rows: [
      ['Supplier-charged GST', ...totalsFor(purchases.filter(bill => !bill.reverse_charge), ['taxable'])],
      ['Reverse-charge GST', ...totalsFor(purchases.filter(bill => bill.reverse_charge), ['taxable'])],
    ] },
  ]
}

function billRegister(bills: Bill[], report: Report): ReportTable[] {
  const incoming = report === 'purchases' || report === 'purchases-day' || report === 'gstr2'
  const documents = bills.filter(bill => bill.kind === (incoming ? 'purchase' : 'sale'))
  if (report.endsWith('-day')) {
    const dates = [...new Set(documents.map(bill => bill.date))]
    return [{ title: names[report], headings: ['Date', 'Documents', ...taxHeadings, 'Total (₹)'], rows: dates.map(date => {
      const group = documents.filter(bill => bill.date === date)
      const totals = addAmounts(group.map(bill => bill.totals))
      return [displayDate(date), String(group.length), ...taxValues(totals), totals.total]
    }) }]
  }
  if (report === 'gstr1' || report === 'gstr2') {
    return [{
      title: incoming ? 'Inward supply register' : 'Outward supply register',
      headings: ['Document', 'Date', incoming ? 'Supplier' : 'Customer', 'GSTIN', 'Place of supply', 'HSN / SAC', 'GST treatment', 'GST rate (%)', 'Reverse charge', ...taxHeadings],
      rows: documents.flatMap(bill => bill.lines.map(line => [
        incoming ? bill.reference || bill.number : bill.number, displayDate(bill.date), incoming ? bill.seller.name : bill.buyer.name,
        (incoming ? bill.seller.gstin : bill.buyer.gstin) || '—', states[bill.place] ?? bill.place,
        line.hsn || '—', treatments[line.treatment], String(line.rate), bill.reverse_charge ? 'Yes' : 'No', ...taxValues(line),
      ])),
    }]
  }
  return [{ title: names[report], headings: ['Number', 'Date', incoming ? 'Supplier' : 'Customer', ...taxHeadings, 'Total (₹)'], rows: documents.map(bill =>
    [bill.number, displayDate(bill.date), incoming ? bill.seller.name : bill.buyer.name, ...taxValues(bill.totals), bill.totals.total]) }]
}

export function Reports({ workspace, group, startKind, startSearch }: {
  workspace: Workspace; group: 'gst' | 'party'; startKind: PartyKind; startSearch: string
}) {
  const [report, setReport] = useState<Report>(group === 'gst' ? 'gstr3b' : 'transactions')
  const [kind, setKind] = useState(startKind)
  const [search, setSearch] = useState(startSearch)
  const [period, setPeriod] = useState('month')
  const [dates, setDates] = useState(() => periodDates('month'))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [untaxedExempt, setUntaxedExempt] = useState(false)
  const [start, end] = dates
  const invalid = !!(start && end && start > end)
  const within = (date: string) => !invalid && (!start || date >= start) && (!end || date <= end)
  const partyById = new Map(workspace.parties.map(party => [party.id, party]))
  const transactions = workspace.parties.filter(party => (kind === party.kind) && [party.name, party.phone].some(value => value.toLowerCase().includes(search.trim().toLowerCase())))
    .flatMap(party => partyHistory(workspace, party.id)).filter(entry => within(entry.date)).sort((a, b) => b.date.localeCompare(a.date))
  const cashbook = cashRows(workspace).filter(row => within(row.date))
  const isTransaction = report === 'transactions' || report === 'cashbook'
  const entries = report === 'cashbook' ? cashbook : transactions
  const moneyIn = sumMoney(entries.filter(row => row.direction === 'got').map(row => row.amount))
  const moneyOut = sumMoney(entries.filter(row => row.direction === 'gave').map(row => row.amount))
  let bills = workspace.documents.filter(bill => within(bill.date)).sort((a, b) => b.date.localeCompare(a.date))
  if (report === 'gstr3b' && untaxedExempt) bills = bills.map(bill => bill.kind === 'sale'
    ? { ...bill, lines: bill.lines.map(line => line.treatment === 'non' ? { ...line, treatment: 'exempt' as const } : line) }
    : bill)
  const tables: ReportTable[] = isTransaction ? [
    { title: names[report], headings: ['Date', 'Party', 'Details', 'Method', 'You gave (₹)', 'You got (₹)'], rows: entries.map(entry => [
      displayDate(entry.date), partyById.get(entry.party_id ?? '')?.name ?? '—', entry.note || '—', entry.method,
      entry.direction === 'gave' ? entry.amount : 0, entry.direction === 'got' ? entry.amount : 0,
    ]) },
    { title: 'Totals', headings: ['Money out (₹)', 'Money in (₹)', 'Net movement (₹)'], rows: [[moneyOut, moneyIn, sumMoney([moneyIn, -moneyOut])]] },
  ] : report === 'gstr3b' ? gstSummary(bills) : billRegister(bills, report)

  async function download(format: 'pdf' | 'xlsx') {
    setBusy(true)
    setError('')
    try {
      const library = await import('../lib/export')
      const path = `billora-${report}${start ? '-' + start : ''}`
      if (format === 'xlsx') await library.excelReport(path, tables)
      else await library.pdfReport(path, names[report], `${start ? displayDate(start) : 'Any start date'} to ${end ? displayDate(end) : 'any end date'}`, tables)
    } catch (failure) { setError(errorMessage(failure)) } finally { setBusy(false) }
  }

  return <>
    <PageTitle title={group === 'gst' ? 'Billing & GST reports' : 'Party reports'} subtitle={group === 'gst' ? 'Review billing activity and reconcile your GST figures.' : 'Review ledger movements and payments for a selected period.'}>
      <Button icon={Download} onClick={() => download('pdf')} disabled={busy || invalid}>Download PDF</Button>
      <Button icon={FileSpreadsheet} variant="primary" onClick={() => download('xlsx')} disabled={busy || invalid}>Download Excel</Button>
    </PageTitle>
    <section className="panel">
      <div className="report-tabs">{(group === 'gst' ? gstTabs : partyTabs).map(tab => <button key={tab} aria-pressed={report === tab} className={report === tab ? 'active' : ''} onClick={() => setReport(tab)}>{names[tab]}</button>)}</div>
      <div className="report-filters">
        {report === 'transactions' && <>
          <Field label="Party type"><select value={kind} onChange={event => { setKind(event.target.value as PartyKind); setSearch('') }}><option value="customer">Customers</option><option value="supplier">Suppliers</option></select></Field>
          <Field label="Name or phone"><input value={search} placeholder="Search parties" onChange={event => setSearch(event.target.value)} /></Field>
        </>}
        <Field label="Period"><select value={period} onChange={event => { setPeriod(event.target.value); if (event.target.value !== 'custom') setDates(periodDates(event.target.value)) }}>
          <option value="month">This month</option><option value="last">Last month</option><option value="fy">This financial year</option><option value="all">All time</option><option value="custom">Custom</option>
        </select></Field>
        <Field label="Start date"><input type="date" value={start} onChange={event => { setPeriod('custom'); setDates([event.target.value, end]) }} /></Field>
        <Field label="End date"><input type="date" value={end} onChange={event => { setPeriod('custom'); setDates([start, event.target.value]) }} /></Field>
      </div>
      {group === 'gst' && report.startsWith('gstr') && <p className="report-note">Bookkeeping summary for reconciliation. Verify tax classifications and figures against the GST portal before filing.</p>}
      {report === 'gstr3b' && <label className="check-row report-option"><input type="checkbox" checked={untaxedExempt} onChange={event => setUntaxedExempt(event.target.checked)} /> Show non-GST sales under exempt for this view</label>}
    </section>
    {invalid && <Alert>End date must be on or after the start date.</Alert>}
    {error && <Alert>{error}</Alert>}
    {isTransaction && <div className="metrics report-metrics">
      <Metric label="You gave" value={money(moneyOut)} tone="amber" note="Recorded outgoing" icon={ArrowUpRight} />
      <Metric label="You got" value={money(moneyIn)} tone="teal" note="Recorded incoming" icon={ArrowDownLeft} />
      <Metric label="Net movement" value={money(sumMoney([moneyIn, -moneyOut]))} tone="violet" note={`${entries.length} entries`} icon={Wallet} />
    </div>}
    {tables.filter(table => !isTransaction || table.title !== 'Totals').map(table => <section className="panel report-table" key={table.title}>
      <div className="section-tools"><h2>{table.title}</h2></div>
      <Table headings={table.headings} rows={table.rows.map(row => row.map(value => typeof value === 'number' ? money(value) : value))} empty="No matching entries in this period." />
    </section>)}
  </>
}
