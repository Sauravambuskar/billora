import { useState } from 'react'
import {
  ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, CircleArrowDown, CircleArrowUp, CreditCard,
  FileSpreadsheet, FileText, MessageCircle, Pencil, Plus, Search, SlidersHorizontal, Upload, UsersRound, Wallet,
} from 'lucide-react'
import { partyBalance, partyHistory, sumMoney } from '../lib/gst'
import { displayDate, isoDate, money, type Direction, type Party, type PartyKind, type Workspace } from '../lib/model'
import { Avatar, Button, Empty, Metric, PageTitle, Select } from './ui'

interface Props {
  workspace: Workspace
  kind: PartyKind
  selected: string | null
  onSelect: (id: string | null) => void
  onKind: (kind: PartyKind) => void
  onAdd: () => void
  onImport: () => void
  onEdit: (party: Party) => void
  onEntry: (party: Party, direction: Direction) => void
  onReport: (party?: Party) => void
  onDue: (party: Party) => void
  onBill: (id: string) => void
}

function relative(date: string) {
  const days = Math.round((Date.parse(isoDate()) - Date.parse(date.slice(0, 10))) / 86400000)
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return days > 1 && days < 31 ? `${days} days ago` : displayDate(date)
}

function balanceLabel(balance: number) {
  return balance > 0 ? 'To receive' : balance < 0 ? 'To pay' : 'Settled'
}

export function Parties({ workspace, kind, selected, onSelect, onKind, onAdd, onImport, onEdit, onEntry, onReport, onDue, onBill }: Props) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('recent')
  const [mobileDetail, setMobileDetail] = useState(false)
  const [reminders, setReminders] = useState(false)
  const label = kind === 'customer' ? 'customer' : 'supplier'
  const parties = workspace.parties.filter(party => party.kind === kind)
  const balances = parties.map(party => ({ party, balance: partyBalance(workspace, party), latest: partyHistory(workspace, party.id)[0]?.date ?? party.created_at.slice(0, 10) }))
  const query = search.trim().toLowerCase()
  const shown = balances.filter(({ party, balance }) => {
    const matches = [party.name, party.phone, party.gstin].some(value => value.toLowerCase().includes(query))
    return matches && (filter === 'all' || (filter === 'receive' && balance > 0) || (filter === 'pay' && balance < 0) || (filter === 'settled' && balance === 0))
  }).sort((a, b) => sort === 'name' ? a.party.name.localeCompare(b.party.name) : sort === 'balance' ? Math.abs(b.balance) - Math.abs(a.balance)
    : b.latest.localeCompare(a.latest) || b.party.created_at.localeCompare(a.party.created_at) || a.party.name.localeCompare(b.party.name))
  const current = parties.find(party => party.id === selected)
  const balance = current ? partyBalance(workspace, current) : 0
  const history = current ? partyHistory(workspace, current.id) : []
  const phoneDigits = current?.phone.replace(/\D/g, '') ?? ''
  const phone = phoneDigits.length === 10 ? '91' + phoneDigits : phoneDigits
  const canRemind = phone.length >= 10 && phone.length <= 15 && balance > 0
  const phoneLabel = (value: string) => /^\d{10}$/.test(value) ? '+91 ' + value : value
  const message = current ? encodeURIComponent(`Hi ${current.name}, a friendly reminder that ${money(balance)} is due${current.due_date ? ' on ' + displayDate(current.due_date) : ''}. Thank you, ${workspace.business.name || 'Accounts'}.`) : ''

  return <>
    <PageTitle title={kind === 'customer' ? 'Customers' : 'Suppliers'} subtitle={`Manage your ${label}s and track their outstanding balances.`}>
      <Button icon={Upload} onClick={onImport}>Import CSV</Button>
      <Button variant="primary" icon={Plus} onClick={onAdd}>Add {label}</Button>
    </PageTitle>
    <div className="metrics">
      <Metric label="To collect" value={money(sumMoney(balances.filter(row => row.balance > 0).map(row => row.balance)))} note={`From ${balances.filter(row => row.balance > 0).length} ${label}s`} tone="violet" icon={CircleArrowDown} />
      <Metric label="To pay" value={money(-sumMoney(balances.filter(row => row.balance < 0).map(row => row.balance)) || 0)} note={`To ${balances.filter(row => row.balance < 0).length} ${label}s`} tone="amber" icon={CircleArrowUp} />
      <Metric label={`Total ${label}s`} value={parties.length} note={`${balances.filter(row => row.balance === 0).length} with a settled balance`} tone="teal" icon={UsersRound} />
    </div>
    <div className={`ledger-grid${mobileDetail && current ? ' show-detail' : ''}`}>
      <section className="panel party-list" aria-label="Party directory">
        <div className="party-toolbar">
          <div className="party-tabs" aria-label="Party type">
            <button className={kind === 'customer' ? 'active' : ''} aria-pressed={kind === 'customer'} onClick={() => onKind('customer')}>Customers <span>{workspace.parties.filter(party => party.kind === 'customer').length}</span></button>
            <button className={kind === 'supplier' ? 'active' : ''} aria-pressed={kind === 'supplier'} onClick={() => onKind('supplier')}>Suppliers <span>{workspace.parties.filter(party => party.kind === 'supplier').length}</span></button>
          </div>
          <Button icon={FileSpreadsheet} onClick={() => onReport()} className="directory-report">View report</Button>
        </div>
        <div className="party-filters">
          <label className="search"><Search size={16} aria-hidden="true" /><input aria-label={`Search ${label}s`} placeholder="Search by name or phone" value={search} onChange={event => setSearch(event.target.value)} /></label>
          <SlidersHorizontal className="filter-symbol" size={16} aria-hidden="true" />
          <Select label="Filter by balance" value={filter} onChange={setFilter}><option value="all">All balances</option><option value="receive">To receive</option><option value="pay">To pay</option><option value="settled">Settled</option></Select>
          <Select label="Sort parties" value={sort} onChange={setSort}><option value="recent">Recent</option><option value="name">Name A–Z</option><option value="balance">Highest balance</option></Select>
        </div>
        <div className="party-columns"><span>Name</span><span>Balance</span></div>
        {shown.length ? <div className="party-rows">{shown.map(({ party, balance: amount, latest }) =>
          <button key={party.id} className={`party-row${current?.id === party.id ? ' selected' : ''}`} aria-pressed={current?.id === party.id}
            onClick={() => {
              onSelect(party.id)
              setMobileDetail(true)
              setReminders(false)
              if (matchMedia('(max-width: 700px)').matches) window.scrollTo(0, 0)
            }}>
            <Avatar name={party.name} />
            <span className="party-row-name"><strong>{party.name}</strong><small>{party.phone ? phoneLabel(party.phone) : party.address || relative(latest)}</small></span>
            <span className={`party-amount ${amount > 0 ? 'positive' : amount < 0 ? 'negative' : 'muted'}`}><strong>{money(Math.abs(amount))}</strong><small>{balanceLabel(amount)}</small></span>
            <ArrowRight size={14} className="row-arrow" aria-hidden="true" />
          </button>)}</div> : <Empty icon={UsersRound} title={parties.length ? 'No matching parties' : `No ${label}s yet`} detail={parties.length ? 'Try changing the search or balance filter.' : `Add a ${label} to start tracking their balance.`} />}
        <div className="list-footer">Showing {shown.length} of {parties.length} {label}{parties.length === 1 ? '' : 's'}</div>
      </section>
      <section className="panel party-detail" aria-label="Party ledger">
        {current ? <>
          <div className="detail-head">
            <Button icon={ArrowLeft} variant="ghost" aria-label="Back to party list" className="mobile-back" onClick={() => setMobileDetail(false)} />
            <Avatar name={current.name} size="avatar-large" />
            <div className="detail-name"><h2>{current.name}</h2><span>{current.address || current.email || 'Party ledger'}</span></div>
            <Button icon={Pencil} aria-label={`Edit ${label}`} onClick={() => onEdit(current)} />
          </div>
          <div className="detail-inner">
            <div className="balance-card">
              <div><span>Outstanding balance</span><strong>{money(Math.abs(balance))}</strong></div>
              <span className={`balance-badge ${balance > 0 ? 'positive' : balance < 0 ? 'negative' : 'muted'}`}><span />{balanceLabel(balance)}</span>
            </div>
            <div className="detail-tools">
              <Button icon={CalendarDays} onClick={() => onDue(current)}>{current.due_date ? `Due ${displayDate(current.due_date)}` : 'Set due date'}</Button>
              <Button icon={MessageCircle} onClick={() => setReminders(!reminders)} aria-expanded={reminders}>Remind</Button>
            </div>
            {reminders && <div className="reminders">
              {canRemind ? <><a className="button button-secondary" href={`https://wa.me/${phone}?text=${message}`} target="_blank" rel="noreferrer">WhatsApp</a>
                <a className="button button-secondary" href={`sms:+${phone}?body=${message}`}>SMS</a></> : <span>Add a valid phone number and a receivable balance to send a reminder.</span>}
            </div>}
            <div className="timeline-heading"><h3>Transaction history</h3><button className="text-link" onClick={() => onReport(current)}>View report <ArrowRight size={13} /></button></div>
            {history.length || current.opening ? <div className="timeline">
              {history.map(entry => {
                const bill = workspace.documents.find(document => document.id === entry.id)
                const got = entry.direction === 'got'
                const Icon = bill ? FileText : got ? CreditCard : Wallet
                return <div className="timeline-row" key={entry.id}>
                  <span className={`entry-icon ${bill ? 'bill' : got ? 'got' : 'gave'}`}><Icon size={16} aria-hidden="true" /></span>
                  <div className="entry-label">
                    {bill ? <button className="entry-link" onClick={() => onBill(bill.id)}>{bill.kind === 'sale' ? 'Sales invoice' : 'Purchase bill'}</button>
                      : <strong>{got ? 'Money received' : 'Money given'}</strong>}
                    <small>{entry.note || entry.method}</small>
                  </div>
                  <div className="entry-amount"><strong className={bill ? '' : got ? 'positive' : 'negative'}>{got && !bill ? '+' : ''}{money(entry.amount)}</strong><small>{displayDate(entry.date)}</small></div>
                </div>
              })}
              {current.opening !== 0 && <div className="timeline-row"><span className="entry-icon opening"><Wallet size={16} /></span><div className="entry-label"><strong>Opening balance</strong><small>{balanceLabel(current.opening)}</small></div><div className="entry-amount"><strong>{money(Math.abs(current.opening))}</strong></div></div>}
            </div> : <Empty icon={Wallet} title="No transactions yet" detail="Record a payment or create a bill for this party." />}
          </div>
          <div className="detail-footer">
            <Button icon={ArrowUpRight} variant="danger" onClick={() => onEntry(current, 'gave')}>You gave</Button>
            <Button icon={ArrowDownLeft} variant="success" onClick={() => onEntry(current, 'got')}>You got</Button>
          </div>
        </> : <Empty icon={UsersRound} title={`Select a ${label}`} detail="View the balance, payment history and due date." />}
      </section>
    </div>
  </>
}
