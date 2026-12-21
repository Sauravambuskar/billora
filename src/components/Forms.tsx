import { useState, type FormEvent, type ReactNode } from 'react'
import { CalendarDays, Download, Save } from 'lucide-react'
import { errorMessage, importParties, saveBusiness, saveRow } from '../lib/store'
import { displayDate, gstinPattern, id, isoDate, states, type Business, type Direction, type Expense, type Item, type Party, type PartyKind, type Staff } from '../lib/model'
import { Alert, Button, Field, Modal, PageTitle, StateSelect } from './ui'

export type Complete = (message: string) => void | Promise<void>
const clean = (text: string) => text.trim()
const valueOf = (form: FormData, key: string) => clean(String(form.get(key) ?? ''))
export const methods = ['Cash', 'UPI', 'Bank transfer', 'Card', 'Cheque']
export const expenseCategories = ['Rent', 'Transport', 'Utilities', 'Office supplies', 'Salaries', 'Other']

export function assertGstin(gstin: string, state: string) {
  if (gstin && (!gstinPattern.test(gstin) || gstin.slice(0, 2) !== state)) throw new Error('Enter a valid GSTIN format with a state code matching the selected state.')
}

function SubmitForm({ title, children, onClose, onSave, label = 'Save', wide = false }: {
  title: string; children: ReactNode; onClose: () => void; onSave: (form: FormData) => Promise<void>; label?: string; wide?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError('')
    setBusy(true)
    try { await onSave(new FormData(event.currentTarget)) } catch (failure) { setError(errorMessage(failure)) } finally { setBusy(false) }
  }
  return <Modal title={title} onClose={() => { if (!busy) onClose() }} wide={wide}>
    <form onSubmit={submit}>
      <div className="modal-body"><div className="form-grid">{children}</div>{error && <Alert>{error}</Alert>}</div>
      <div className="modal-actions"><Button onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving…' : label}</Button></div>
    </form>
  </Modal>
}

export function PartyForm({ party, kind, defaultState, onClose, onComplete }: { party?: Party; kind: PartyKind; defaultState: string; onClose: () => void; onComplete: (party: Party) => void | Promise<void> }) {
  const [state, setState] = useState(party?.state ?? defaultState)
  const [partyId] = useState(() => party?.id ?? id())
  return <SubmitForm title={`${party ? 'Edit' : 'Add'} ${kind}`} label={party ? 'Save changes' : `Add ${kind}`} onClose={onClose} onSave={async form => {
    const gstin = valueOf(form, 'gstin').toUpperCase()
    assertGstin(gstin, state)
    const name = valueOf(form, 'name')
    if (!name) throw new Error('Enter a name.')
    const record = { id: partyId, kind, name, phone: valueOf(form, 'phone'), email: valueOf(form, 'email'), gstin,
      state, address: valueOf(form, 'address'), opening: Number(valueOf(form, 'opening')), due_date: party?.due_date ?? null,
      created_at: party?.created_at ?? new Date().toISOString() }
    await saveRow('parties', record)
    await onComplete(record)
  }}>
    <Field label="Name" wide><input name="name" defaultValue={party?.name} required maxLength={150} autoFocus /></Field>
    <Field label="Phone"><input name="phone" defaultValue={party?.phone} type="tel" maxLength={24} /></Field>
    <Field label="Email"><input name="email" defaultValue={party?.email} type="email" maxLength={150} /></Field>
    <Field label="GSTIN"><input name="gstin" defaultValue={party?.gstin} maxLength={15} className="uppercase" /></Field>
    <Field label="State / UT"><StateSelect value={state} onChange={setState} /></Field>
    <Field label="Billing address" wide><textarea name="address" defaultValue={party?.address} rows={2} maxLength={300} /></Field>
    <Field label="Opening balance (₹)" wide><input name="opening" type="number" defaultValue={party?.opening ?? 0} min={-9999999999} max={9999999999} step=".01" />
      <small>Use a positive amount to collect and a negative amount to pay.</small></Field>
  </SubmitForm>
}

export function ImportForm({ kind, defaultState, onClose, onComplete }: { kind: PartyKind; defaultState: string; onClose: () => void; onComplete: Complete }) {
  const label = `Import ${kind}s`
  function sample() {
    const link = document.createElement('a')
    const href = URL.createObjectURL(new Blob(['name,phone,email,gstin,state,address,opening\r\nExample Traders,9876543210,accounts@example.com,,27,Pune,0\r\n'], { type: 'text/csv' }))
    link.href = href
    link.download = `${kind}-import-template.csv`
    link.click()
    setTimeout(() => URL.revokeObjectURL(href), 500)
  }
  return <SubmitForm title={label} label={label} onClose={onClose} onSave={async form => {
    const file = form.get('csv')
    if (!(file instanceof File) || !file.size || file.size > 1024 * 1024) throw new Error('Choose a CSV file under 1 MB.')
    const { default: Papa } = await import('papaparse')
    const parsed = Papa.parse<Record<string, string>>(await file.text(), { header: true, skipEmptyLines: 'greedy', transformHeader: text => text.trim().toLowerCase() })
    if (parsed.errors.length || !parsed.meta.fields?.includes('name')) throw new Error('Use a comma-separated file with the template headers.')
    if (!parsed.data.length || parsed.data.length > 500) throw new Error('Import between 1 and 500 parties at a time.')
    const parties = parsed.data.map((row, index): Party => {
      const name = clean(row.name ?? '')
      const gstin = clean(row.gstin ?? '').toUpperCase()
      const state = (clean(row.state ?? '') || gstin.slice(0, 2) || defaultState).padStart(2, '0')
      const amount = clean(row.opening ?? '')
      if (!name || name.length > 150 || !states[state] || (amount && !/^-?\d{1,10}(\.\d{1,2})?$/.test(amount))) {
        throw new Error(`Check the name, state code or opening balance on CSV row ${index + 2}.`)
      }
      try { assertGstin(gstin, state) } catch { throw new Error(`Check the GSTIN on CSV row ${index + 2}.`) }
      return { id: id(), kind, name, gstin, state, address: clean(row.address ?? ''), phone: clean(row.phone ?? ''),
        email: clean(row.email ?? ''), opening: Number(amount), due_date: null, created_at: new Date().toISOString() }
    })
    await importParties(parties)
    await onComplete(`Imported ${parties.length} ${kind}${parties.length === 1 ? '' : 's'}.`)
  }}>
    <div className="field-wide import-intro">
      <p>Use the template to add up to 500 parties. Use the two-digit GST state code and enter opening balances in rupees.</p>
      <Button icon={Download} onClick={sample}>Download CSV template</Button>
    </div>
    <Field wide label="CSV file"><input name="csv" type="file" accept=".csv,text/csv" required /></Field>
  </SubmitForm>
}

export function EntryForm({ party, direction, onClose, onComplete }: { party?: Party; direction: Direction; onClose: () => void; onComplete: Complete }) {
  const [entryId] = useState(id)
  const title = direction === 'got' ? 'Record money received' : 'Record money given'
  return <SubmitForm title={title} label="Save transaction" onClose={onClose} onSave={async form => {
    await saveRow('ledger_entries', { id: entryId, party_id: party?.id ?? null, direction, amount: Number(valueOf(form, 'amount')), date: valueOf(form, 'date'), note: valueOf(form, 'note'), method: valueOf(form, 'method') })
    await onComplete('Transaction saved.')
  }}>
    {party && <p className="field-wide dialog-context">{party.name}</p>}
    <Field label="Amount (₹)"><input name="amount" type="number" min=".01" max="9999999999" step=".01" required autoFocus /></Field>
    <Field label="Date"><input name="date" type="date" defaultValue={isoDate()} required /></Field>
    <Field label="Payment method" wide><select name="method">{methods.map(method => <option key={method}>{method}</option>)}</select></Field>
    <Field label="Note" wide><textarea name="note" maxLength={300} rows={2} placeholder="What was this transaction for?" /></Field>
  </SubmitForm>
}

export function DueForm({ party, onClose, onComplete }: { party: Party; onClose: () => void; onComplete: Complete }) {
  const [date, setDate] = useState(party.due_date ?? '')
  return <SubmitForm title="Payment due date" label="Save due date" onClose={onClose} onSave={async () => {
    await saveRow('parties', { ...party, due_date: date || null })
    await onComplete(date ? `Due date set to ${displayDate(date)}.` : 'Due date cleared.')
  }}>
    <p className="field-wide dialog-context">{party.name}</p>
    <div className="actions field-wide">{[7, 14, 30].map(days => <Button key={days} icon={CalendarDays} onClick={() => setDate(isoDate(new Date(Date.now() + days * 86400000)))}>{days} days</Button>)}</div>
    <Field wide label="Due date"><input type="date" value={date} onChange={event => setDate(event.target.value)} /></Field>
    {date && <Button onClick={() => setDate('')}>Clear due date</Button>}
  </SubmitForm>
}

export function ItemForm({ item, onClose, onComplete }: { item?: Item; onClose: () => void; onComplete: Complete }) {
  const [itemId] = useState(() => item?.id ?? id())
  return <SubmitForm title={item ? 'Edit item' : 'Add item'} onClose={onClose} label="Save item" onSave={async form => {
    const name = valueOf(form, 'name')
    if (!name) throw new Error('Enter an item name.')
    await saveRow('items', { id: itemId, name, hsn: valueOf(form, 'hsn'), unit: valueOf(form, 'unit'), price: Number(valueOf(form, 'price')),
      rate: Number(valueOf(form, 'rate')), stock: Number(valueOf(form, 'stock')) })
    await onComplete('Item saved.')
  }}>
    <Field wide label="Item name"><input name="name" defaultValue={item?.name} maxLength={150} required autoFocus /></Field>
    <Field label="HSN / SAC"><input name="hsn" defaultValue={item?.hsn} maxLength={8} inputMode="numeric" pattern="[0-9]{2,8}" /></Field>
    <Field label="Unit"><input name="unit" defaultValue={item?.unit ?? 'NOS'} maxLength={16} required /></Field>
    <Field label="Unit price (₹)"><input name="price" type="number" defaultValue={item?.price} min="0" max="999999999" step=".01" required /></Field>
    <Field label="GST rate (%)"><input name="rate" type="number" defaultValue={item?.rate ?? 18} min="0" max="100" step=".01" required /></Field>
    <Field label="Opening quantity"><input name="stock" type="number" defaultValue={item?.stock ?? 0} min="0" max="999999999" step=".001" required /></Field>
  </SubmitForm>
}

export function ExpenseForm({ expense, onClose, onComplete }: { expense?: Expense; onClose: () => void; onComplete: Complete }) {
  const [expenseId] = useState(() => expense?.id ?? id())
  return <SubmitForm title={expense ? 'Edit expense' : 'Record expense'} onClose={onClose} label="Save expense" onSave={async form => {
    const name = valueOf(form, 'name')
    if (!name) throw new Error('Enter an expense description.')
    await saveRow('expenses', { id: expenseId, name, category: valueOf(form, 'category'), date: valueOf(form, 'date'), amount: Number(valueOf(form, 'amount')), method: valueOf(form, 'method') })
    await onComplete('Expense saved.')
  }}>
    <Field wide label="Description"><input name="name" defaultValue={expense?.name} maxLength={150} required autoFocus /></Field>
    <Field label="Category"><select name="category" defaultValue={expense?.category}>{expenseCategories.map(category => <option key={category}>{category}</option>)}</select></Field>
    <Field label="Amount (₹)"><input name="amount" type="number" defaultValue={expense?.amount} min=".01" max="9999999999" step=".01" required /></Field>
    <Field label="Date"><input name="date" type="date" defaultValue={expense?.date ?? isoDate()} required /></Field>
    <Field label="Payment method"><select name="method" defaultValue={expense?.method}>{methods.map(method => <option key={method}>{method}</option>)}</select></Field>
  </SubmitForm>
}

export function StaffForm({ staff, onClose, onComplete }: { staff?: Staff; onClose: () => void; onComplete: Complete }) {
  const [staffId] = useState(() => staff?.id ?? id())
  return <SubmitForm title={staff ? 'Edit staff contact' : 'Add staff contact'} onClose={onClose} label="Save contact" onSave={async form => {
    const name = valueOf(form, 'name')
    const role = valueOf(form, 'role')
    if (!name || !role) throw new Error('Enter a name and role.')
    await saveRow('staff', { id: staffId, name, role, phone: valueOf(form, 'phone'), email: valueOf(form, 'email') })
    await onComplete('Staff contact saved.')
  }}>
    <Field label="Name"><input name="name" defaultValue={staff?.name} maxLength={150} required autoFocus /></Field>
    <Field label="Role"><input name="role" defaultValue={staff?.role} maxLength={100} required /></Field>
    <Field label="Phone"><input name="phone" defaultValue={staff?.phone} type="tel" maxLength={24} /></Field>
    <Field label="Email"><input name="email" defaultValue={staff?.email} type="email" maxLength={150} /></Field>
  </SubmitForm>
}

export function Settings({ business, onComplete }: { business: Business; onComplete: Complete }) {
  const [state, setState] = useState(business.state)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <>
    <PageTitle title="Business settings" subtitle="Manage the business details that appear on your documents." />
    <form className="panel settings-form" onSubmit={async event => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      setBusy(true)
      setError('')
      try {
        const gstin = valueOf(form, 'gstin').toUpperCase()
        const name = valueOf(form, 'name')
        if (!name) throw new Error('Enter your business name.')
        assertGstin(gstin, state)
        await saveBusiness({ name, gstin, state, address: valueOf(form, 'address'), phone: valueOf(form, 'phone'), email: valueOf(form, 'email') })
        await onComplete('Business settings saved.')
      } catch (failure) { setError(errorMessage(failure)) } finally { setBusy(false) }
    }}>
      <div className="form-grid">
        <Field wide label="Business name"><input name="name" defaultValue={business.name} maxLength={150} required /></Field>
        <Field label="GSTIN"><input name="gstin" defaultValue={business.gstin} className="uppercase" maxLength={15} /></Field>
        <Field label="Business state / UT"><StateSelect value={state} onChange={setState} /></Field>
        <Field label="Phone"><input name="phone" defaultValue={business.phone} type="tel" maxLength={24} /></Field>
        <Field label="Email"><input name="email" defaultValue={business.email} type="email" maxLength={150} /></Field>
        <Field label="Business address" wide><textarea name="address" rows={3} maxLength={300} defaultValue={business.address} /></Field>
      </div>
      {error && <Alert>{error}</Alert>}
      <Button variant="primary" icon={Save} type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</Button>
    </form>
  </>
}
