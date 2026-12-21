import { useState, type FormEvent } from 'react'
import { ArrowRight, Download, FileText, Plus, Printer, Search, Trash2 } from 'lucide-react'
import { makeBill, sumMoney } from '../lib/gst'
import { displayDate, documents, id, isoDate, money, states, treatments, type Bill, type DocumentKind, type Draft, type Line, type Workspace } from '../lib/model'
import { errorMessage, saveBill } from '../lib/store'
import { Alert, Button, Empty, Field, Modal, PageTitle, StateSelect, Table } from './ui'

const blankLine: Line = { itemId: null, name: '', hsn: '', unit: 'NOS', qty: 1, price: 0, discount: 0, rate: 18, treatment: 'taxable' }
const pageTitles: Record<DocumentKind, string> = { sale: 'Sales invoices', purchase: 'Purchase bills', challan: 'Delivery challans', proforma: 'Proforma invoices', quote: 'Quotations' }
export const billTitle = (bill: Bill) => bill.kind === 'sale'
  ? bill.seller.gstin ? bill.lines.some(line => line.treatment === 'taxable' || line.treatment === 'zero') ? 'Tax invoice' : 'Bill of supply' : 'Invoice'
  : documents[bill.kind].title

export function InvoiceList({ workspace, kind, onNew, onOpen }: { workspace: Workspace; kind: DocumentKind; onNew: () => void; onOpen: (bill: Bill) => void }) {
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  const bills = workspace.documents.filter(bill => bill.kind === kind).sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number))
  const displayed = bills.filter(bill => [bill.number, bill.seller.name, bill.buyer.name, bill.reference].some(value => value.toLowerCase().includes(query)))
  return <>
    <PageTitle title={pageTitles[kind]} subtitle={kind === 'purchase' ? 'Record supplier bills, GST and incoming stock.' : `Create, view and download your ${pageTitles[kind].toLowerCase()}.`}>
      <Button variant="primary" icon={Plus} onClick={onNew}>New {kind === 'sale' ? 'invoice' : documents[kind].title.toLowerCase()}</Button>
    </PageTitle>
    <section className="panel">
      <div className="section-tools"><label className="search"><Search size={16} /><input placeholder="Search by party or number" aria-label="Search documents" value={search} onChange={event => setSearch(event.target.value)} /></label>
        <span className="muted">{displayed.length} {displayed.length === 1 ? 'document' : 'documents'}</span></div>
      {bills.length ? <Table headings={['Document', kind === 'purchase' ? 'Supplier' : 'Customer', 'Date', 'GST (₹)', 'Total (₹)', 'Open']}
        rows={displayed.map(bill => [
          <div><strong>{bill.number}</strong>{bill.reference && <small className="cell-sub">{bill.reference}</small>}</div>,
          kind === 'purchase' ? bill.seller.name : bill.buyer.name, displayDate(bill.date),
          money(sumMoney([bill.totals.cgst, bill.totals.sgst, bill.totals.utgst, bill.totals.igst])), money(bill.totals.total),
          <Button icon={ArrowRight} onClick={() => onOpen(bill)} aria-label={`Open ${bill.number}`} />,
        ])} empty="No documents match this search." />
        : <Empty icon={FileText} title={`No ${pageTitles[kind].toLowerCase()} yet`} detail="Create your first document to get started." />}
    </section>
  </>
}

export function InvoiceForm({ workspace, kind, onClose, onSaved, onSettings, onAddParty }: {
  workspace: Workspace; kind: DocumentKind; onClose: () => void; onSaved: (bill: Bill) => Promise<void>; onSettings: () => void; onAddParty: () => void
}) {
  const parties = workspace.parties.filter(party => party.kind === (kind === 'purchase' ? 'supplier' : 'customer'))
  const [draft, setDraft] = useState<Draft>(() => ({
    id: id(), kind, party_id: '', date: isoDate(), due_date: null, place: workspace.business.state,
    interstate: false, reverse_charge: false, notes: '', reference: '', lines: [{ ...blankLine, treatment: workspace.business.gstin ? 'taxable' : 'non' }],
  }))
  const [keys, setKeys] = useState(() => [id()])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const party = parties.find(contact => contact.id === draft.party_id)
  const preview = party ? makeBill(draft, workspace.business, party, '') : null
  const update = (changes: Partial<Draft>) => setDraft(current => ({ ...current, ...changes }))
  const changeLine = (index: number, changes: Partial<Line>) => setDraft(current => ({ ...current, lines: current.lines.map((line, i) => i === index ? { ...line, ...changes } : line) }))
  function useItem(index: number, itemId: string) {
    const item = workspace.items.find(row => row.id === itemId)
    if (item) changeLine(index, { itemId: item.id, name: item.name, hsn: item.hsn, unit: item.unit, price: item.price, rate: item.rate,
      treatment: kind !== 'purchase' && !workspace.business.gstin ? 'non' : item.rate ? 'taxable' : 'nil' })
    else changeLine(index, { itemId: null })
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !party) return
    setError('')
    if (kind === 'sale' && draft.lines.some(line => line.treatment === 'taxable' || line.treatment === 'zero') &&
        (!workspace.business.gstin || !workspace.business.address || draft.lines.some(line => (line.treatment === 'taxable' || line.treatment === 'zero') && !line.hsn.trim()))) {
      setError('Add your GSTIN, business address and an HSN/SAC for every taxable or zero-rated sales line.')
      return
    }
    if (draft.lines.some(line => !line.name.trim() || !line.unit.trim() || (line.treatment === 'taxable' && line.rate <= 0))) {
      setError('Enter a description and unit for every line. Use a positive GST rate for taxable lines.')
      return
    }
    if (preview && preview.totals.gross > 999999999999.99) {
      setError('Keep the document subtotal below ₹1 lakh crore.')
      return
    }
    if (kind === 'purchase' && !draft.reference.trim()) { setError('Enter the supplier bill number.'); return }
    setBusy(true)
    try {
      const bill = await saveBill({ ...draft, reference: draft.reference.trim(), notes: draft.notes.trim(),
        lines: draft.lines.map(line => ({ ...line, name: line.name.trim(), unit: line.unit.trim(), hsn: line.hsn.trim() })) })
      await onSaved(bill)
    } catch (failure) { setError(errorMessage(failure)) } finally { setBusy(false) }
  }
  return <Modal title={`New ${documents[kind].title.toLowerCase()}`} onClose={() => { if (!busy) onClose() }} wide>
    {!workspace.business.name ? <div className="modal-body"><Empty icon={FileText} title="Set up your business" detail="Add your business details before creating a document."><Button variant="primary" onClick={onSettings}>Open business settings</Button></Empty></div>
      : !parties.length ? <div className="modal-body"><Empty icon={FileText} title={kind === 'purchase' ? 'Add a supplier' : 'Add a customer'} detail="Create a party to put their details on this document."><Button variant="primary" onClick={onAddParty}>{kind === 'purchase' ? 'Add supplier' : 'Add customer'}</Button></Empty></div>
      : <form onSubmit={submit}>
        <div className="modal-body invoice-form">
          <div className="form-grid invoice-fields">
            <Field label={kind === 'purchase' ? 'Supplier' : 'Customer'}><select required value={draft.party_id} onChange={event => {
              const contact = parties.find(row => row.id === event.target.value)
              update({ party_id: event.target.value, place: kind === 'purchase' ? workspace.business.state : contact?.state ?? workspace.business.state })
            }}>
              <option value="">Select a party</option>{[...parties].sort((a, b) => a.name.localeCompare(b.name)).map(contact => <option key={contact.id} value={contact.id}>{contact.name}</option>)}
            </select></Field>
            <Field label="Document date"><input type="date" value={draft.date} min="2000-04-01" max="2099-12-31" onChange={event => update({ date: event.target.value })} required /></Field>
            <Field label="Place of supply"><StateSelect value={draft.place} onChange={place => update({ place })} /></Field>
            <Field label="Due date"><input type="date" value={draft.due_date ?? ''} min={draft.date} onChange={event => update({ due_date: event.target.value || null })} /></Field>
            {kind === 'purchase' && <Field label="Supplier bill number"><input value={draft.reference} maxLength={40} onChange={event => update({ reference: event.target.value })} required /></Field>}
          </div>
          <div className="check-row">
            <label><input type="checkbox" checked={draft.interstate} onChange={event => update({ interstate: event.target.checked })} /> Force IGST (for example, SEZ)</label>
            {kind !== 'challan' && <label><input type="checkbox" checked={draft.reverse_charge} onChange={event => update({ reverse_charge: event.target.checked })} /> Reverse charge</label>}
          </div>
          <div className="line-title"><h3>Line items</h3><Button icon={Plus} disabled={draft.lines.length >= 100} onClick={() => {
            setKeys([...keys, id()]); update({ lines: [...draft.lines, { ...blankLine, treatment: workspace.business.gstin ? 'taxable' : 'non' }] })
          }}>Add line</Button></div>
          {draft.lines.map((line, index) => <div className="line-editor" key={keys[index]}>
            <div className="line-editor-head">
              <Field label={`Item ${index + 1}`}><select value={line.itemId ?? ''} onChange={event => useItem(index, event.target.value)}>
                <option value="">Custom item</option>{workspace.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select></Field>
              <Field label="Description"><input value={line.name} required maxLength={150} onChange={event => changeLine(index, { name: event.target.value })} /></Field>
              <Button icon={Trash2} aria-label={`Remove item ${index + 1}`} disabled={draft.lines.length === 1} onClick={() => {
                setKeys(keys.filter((_, i) => i !== index)); update({ lines: draft.lines.filter((_, i) => i !== index) })
              }} />
            </div>
            <div className="line-editor-grid">
              <Field label="HSN / SAC"><input maxLength={8} inputMode="numeric" pattern="[0-9]{2,8}" value={line.hsn} onChange={event => changeLine(index, { hsn: event.target.value })} /></Field>
              <Field label="Quantity"><input type="number" min=".001" max="999999999" step=".001" value={line.qty || ''} required onChange={event => changeLine(index, { qty: Number(event.target.value) })} /></Field>
              <Field label="Unit"><input value={line.unit} maxLength={16} required onChange={event => changeLine(index, { unit: event.target.value })} /></Field>
              <Field label="Unit price (₹)"><input type="number" min="0" max="999999999" step=".01" value={line.price || ''} placeholder="0" onChange={event => changeLine(index, { price: Number(event.target.value) })} /></Field>
              <Field label="Discount (%)"><input type="number" min="0" max="100" step=".01" value={line.discount || ''} placeholder="0" onChange={event => changeLine(index, { discount: Number(event.target.value) })} /></Field>
              <Field label="Tax treatment"><select value={line.treatment} onChange={event => changeLine(index, { treatment: event.target.value as Line['treatment'] })}>
                {Object.entries(treatments).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></Field>
              <Field label="GST (%)"><input type="number" min=".01" max="100" step=".01" value={line.treatment === 'taxable' ? line.rate || '' : 0} required={line.treatment === 'taxable'} disabled={line.treatment !== 'taxable'} onChange={event => changeLine(index, { rate: Number(event.target.value) })} /></Field>
            </div>
          </div>)}
          <div className="invoice-bottom">
            <Field label="Notes"><textarea rows={3} value={draft.notes} maxLength={500} onChange={event => update({ notes: event.target.value })} /></Field>
            {preview && <TaxTotals bill={preview} />}
          </div>
          {error && <Alert>{error}</Alert>}
        </div>
        <div className="modal-actions"><Button onClick={onClose} disabled={busy}>Cancel</Button><Button variant="primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save document'}</Button></div>
      </form>}
  </Modal>
}

export function TaxTotals({ bill }: { bill: Bill }) {
  const totals = bill.totals
  return <dl className="tax-totals">
    <div><dt>Subtotal</dt><dd>{money(totals.gross)}</dd></div>
    {totals.discountValue > 0 && <div><dt>Discount</dt><dd>−{money(totals.discountValue)}</dd></div>}
    {(['cgst', 'sgst', 'utgst', 'igst'] as const).filter(key => totals[key] > 0).map(key =>
      <div key={key}><dt>{key.toUpperCase()}{bill.reverse_charge ? ' (reverse charge)' : ''}</dt><dd>{money(totals[key])}</dd></div>)}
    <div className="grand-total"><dt>Total</dt><dd>{money(totals.total)}</dd></div>
  </dl>
}

export function InvoicePreview({ bill, onClose }: { bill: Bill; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function download() {
    setBusy(true)
    setError('')
    try { await (await import('../lib/export')).invoicePdf(bill, billTitle(bill)) }
    catch (failure) { setError(errorMessage(failure)) } finally { setBusy(false) }
  }
  return <Modal title={`${billTitle(bill)} ${bill.number}`} onClose={onClose} wide>
    <div className="preview-actions actions">
      <Button icon={Printer} onClick={() => window.print()}>Print</Button>
      <Button variant="primary" icon={Download} onClick={download} disabled={busy}>{busy ? 'Preparing PDF…' : 'Download PDF'}</Button>
    </div>
    {error && <Alert>{error}</Alert>}
    <div className="preview-wrap">
      <article className="invoice-paper">
        <header className="invoice-paper-head">
          <div><span className="invoice-document-title">{billTitle(bill)}</span><h2>{bill.seller.name}</h2><span>{bill.seller.address}</span>{bill.seller.gstin && <span>GSTIN {bill.seller.gstin}</span>}
            {bill.seller.phone && <span>{bill.seller.phone}</span>}{bill.seller.email && <span>{bill.seller.email}</span>}</div>
          <div className="invoice-meta"><strong>{bill.number}</strong><span>{displayDate(bill.date)}</span>{bill.reference && <span>Supplier bill {bill.reference}</span>}{bill.due_date && <span>Due {displayDate(bill.due_date)}</span>}</div>
        </header>
        <div className="invoice-parties">
          <div><span>Bill to</span><strong>{bill.buyer.name}</strong><span>{bill.buyer.address}</span>{bill.buyer.gstin && <span>GSTIN {bill.buyer.gstin}</span>}</div>
          <div><span>Place of supply</span><strong>{states[bill.place] ?? bill.place}</strong><span>State code {bill.place}</span><span>Reverse charge · {bill.reverse_charge ? 'Yes' : 'No'}</span></div>
        </div>
        <Table headings={['Description', 'HSN/SAC', 'Qty', 'Rate', 'Disc.', 'Value', 'GST', 'Amount']}
          rows={bill.lines.map(line => [line.name, line.hsn || '—', `${line.qty} ${line.unit}`, money(line.price), `${line.discount}%`, money(line.taxable), line.treatment === 'taxable' ? `${line.rate}%` : treatments[line.treatment], money(line.total)])} />
        <div className="invoice-bottom"><div>{bill.notes && <><strong>Notes</strong><p>{bill.notes}</p></>}</div><TaxTotals bill={bill} /></div>
        {bill.kind === 'sale' && <div className="invoice-signature">Authorized signatory</div>}
      </article>
    </div>
  </Modal>
}
