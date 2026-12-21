import { useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Boxes, Pencil, Plus, Search, Wallet } from 'lucide-react'
import { stockOnHand, sumMoney } from '../lib/gst'
import { displayDate, money, type Expense, type Item, type Staff, type Workspace } from '../lib/model'
import { cashRows } from './Reports'
import { Button, Metric, PageTitle, Table } from './ui'

export function Inventory({ workspace, onEdit }: { workspace: Workspace; onEdit: (item?: Item) => void }) {
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  const items = workspace.items.filter(item => [item.name, item.hsn].some(value => value.toLowerCase().includes(query)))
  const quantities = workspace.items.map(item => ({ item, quantity: stockOnHand(workspace, item.id, item.stock) }))
  return <>
    <PageTitle title="Items & inventory" subtitle="Manage your catalog, unit prices and stock on hand."><Button icon={Plus} variant="primary" onClick={() => onEdit()}>Add item</Button></PageTitle>
    <div className="metrics">
      <Metric icon={Boxes} label="Catalog items" value={workspace.items.length} note="Products and services" tone="violet" />
      <Metric icon={ArrowDownLeft} label="Items in stock" value={quantities.filter(row => row.quantity > 0).length} note="Positive quantity on hand" tone="teal" />
      <Metric icon={ArrowUpRight} label="Items below zero" value={quantities.filter(row => row.quantity < 0).length} note="Review stock movements" tone="amber" />
    </div>
    <section className="panel"><div className="section-tools"><label className="search"><Search size={16} /><input aria-label="Search catalog" placeholder="Search by name or HSN" value={search} onChange={event => setSearch(event.target.value)} /></label></div>
      <Table headings={['Item name', 'HSN / SAC', 'Unit', 'Price', 'GST', 'Stock on hand', 'Edit']} rows={items.map(item => [
        <strong>{item.name}</strong>, item.hsn || '—', item.unit, money(item.price), `${item.rate}%`, stockOnHand(workspace, item.id, item.stock),
        <Button icon={Pencil} onClick={() => onEdit(item)} aria-label={`Edit ${item.name}`} />,
      ])} empty="No matching items." />
    </section>
  </>
}

export function Expenses({ workspace, onEdit }: { workspace: Workspace; onEdit: (expense?: Expense) => void }) {
  return <>
    <PageTitle title="Expenses" subtitle="Track operating costs and view them in your cashbook."><Button icon={Plus} variant="primary" onClick={() => onEdit()}>Record expense</Button></PageTitle>
    <div className="metrics"><Metric icon={Wallet} label="Total expenses" value={money(sumMoney(workspace.expenses.map(expense => expense.amount)))} note={`${workspace.expenses.length} expense entries`} tone="amber" /></div>
    <section className="panel"><Table headings={['Expense', 'Date', 'Category', 'Method', 'Amount', 'Edit']} rows={[...workspace.expenses].sort((a, b) => b.date.localeCompare(a.date)).map(expense => [
      <strong>{expense.name}</strong>, displayDate(expense.date), expense.category, expense.method, money(expense.amount),
      <Button icon={Pencil} onClick={() => onEdit(expense)} aria-label={`Edit ${expense.name}`} />,
    ])} empty="No expenses recorded yet." /></section>
  </>
}

export function Cashbook({ workspace, onIn, onOut }: { workspace: Workspace; onIn: () => void; onOut: () => void }) {
  const rows = cashRows(workspace)
  const got = sumMoney(rows.filter(row => row.direction === 'got').map(row => row.amount))
  const gave = sumMoney(rows.filter(row => row.direction === 'gave').map(row => row.amount))
  return <>
    <PageTitle title="Cashbook" subtitle="Review actual payments, receipts and expenses.">
      <Button icon={ArrowUpRight} variant="danger" onClick={onOut}>Money out</Button><Button icon={ArrowDownLeft} variant="success" onClick={onIn}>Money in</Button>
    </PageTitle>
    <div className="metrics">
      <Metric icon={ArrowDownLeft} label="Money in" value={money(got)} note="Recorded receipts" tone="teal" />
      <Metric icon={ArrowUpRight} label="Money out" value={money(gave)} note="Payments and expenses" tone="amber" />
      <Metric icon={Wallet} label="Net movement" value={money(sumMoney([got, -gave]))} note={`${rows.length} cashbook entries`} tone="violet" />
    </div>
    <section className="panel"><Table headings={['Date', 'Party / details', 'Method', 'Money out', 'Money in']} rows={rows.map(row => [
      displayDate(row.date), <div><strong>{workspace.parties.find(party => row.party_id === party.id)?.name ?? (row.note || 'General entry')}</strong>{row.party_id && row.note && <small className="cell-sub">{row.note}</small>}</div>,
      row.method, row.direction === 'gave' ? money(row.amount) : '—', row.direction === 'got' ? money(row.amount) : '—',
    ])} empty="No cashbook entries recorded yet." /></section>
  </>
}

export function StaffDirectory({ workspace, onEdit }: { workspace: Workspace; onEdit: (contact?: Staff) => void }) {
  return <>
    <PageTitle title="Staff directory" subtitle="Keep your team’s roles and contact details in one place."><Button variant="primary" icon={Plus} onClick={() => onEdit()}>Add staff contact</Button></PageTitle>
    <section className="panel"><Table headings={['Name', 'Role', 'Phone', 'Email', 'Edit']} rows={workspace.staff.map(contact => [
      <strong>{contact.name}</strong>, contact.role, contact.phone || '—', contact.email || '—',
      <Button icon={Pencil} onClick={() => onEdit(contact)} aria-label={`Edit ${contact.name}`} />,
    ])} empty="No staff contacts yet." /></section>
  </>
}
