import { StrictMode, useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import type { Session } from '@supabase/supabase-js'
import {
  ArrowRight, Building2, CalendarDays, ChartNoAxesCombined, ChevronDown, ChevronRight, CircleCheck, ClipboardList,
  FileBadge, FileChartColumnIncreasing, FileText, LogOut, Menu, Package, Plus, Receipt, Settings2, ShoppingBag,
  Truck, UserRoundCog, UsersRound, Wallet, X, type LucideIcon,
} from 'lucide-react'
import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import './styles.css'
import { Parties } from './components/Parties'
import { Cashbook, Expenses, Inventory, StaffDirectory } from './components/Operations'
import { DueForm, EntryForm, ExpenseForm, ImportForm, ItemForm, PartyForm, Settings, StaffForm } from './components/Forms'
import { InvoiceForm, InvoiceList, InvoicePreview } from './components/Invoices'
import { Reports } from './components/Reports'
import { Alert, Avatar, Button, Field } from './components/ui'
import { displayDate, documents, emptyWorkspace, isoDate, type Bill, type Direction, type DocumentKind, type Expense, type Item, type Page, type Party, type PartyKind, type Staff } from './lib/model'
import { errorMessage, loadWorkspace, supabase } from './lib/store'

const nav: { title: string; entries: [Page, string, LucideIcon][] }[] = [
  { title: 'Ledger', entries: [
    ['customers', 'Customers', UsersRound], ['suppliers', 'Suppliers', Truck], ['expenses', 'Expenses', Receipt],
    ['cashbook', 'Cashbook', Wallet], ['staff', 'Staff', UserRoundCog], ['party-reports', 'Party reports', ChartNoAxesCombined],
  ] },
  { title: 'Billing & inventory', entries: [
    ['sales', 'Sales invoices', FileText], ['purchases', 'Purchase bills', ShoppingBag], ['challans', 'Delivery challans', Truck],
    ['proforma', 'Proforma invoices', FileBadge], ['quotes', 'Quotations', ClipboardList], ['items', 'Items & inventory', Package],
    ['gst-reports', 'GST reports', FileChartColumnIncreasing],
  ] },
]
const allPages = nav.flatMap(group => group.entries).concat([['settings', 'Business settings', Settings2]])
const labels = Object.fromEntries(allPages.map(([page, name]) => [page, name])) as Record<Page, string>
const invoiceKind = Object.entries(documents).reduce((map, [key, value]) => ({ ...map, [value.page]: key }), {} as Partial<Record<Page, DocumentKind>>)
const pageFromHash = () => {
  const hash = location.hash.slice(1) as Page
  return Object.hasOwn(labels, hash) ? hash : 'customers'
}

type Dialog =
  | { type: 'party'; kind: PartyKind; party?: Party }
  | { type: 'import'; kind: PartyKind }
  | { type: 'entry'; direction: Direction; party?: Party }
  | { type: 'due'; party: Party }
  | { type: 'item'; item?: Item }
  | { type: 'expense'; expense?: Expense }
  | { type: 'staff'; staff?: Staff }
  | { type: 'bill'; kind: DocumentKind }
  | { type: 'preview'; bill: Bill }

function Brand() {
  return <span className="brand"><span className="brand-icon"><Receipt size={22} strokeWidth={2.25} aria-hidden="true" /></span><span>billora<span className="brand-period">.</span></span></span>
}

function AuthScreen({ recovery }: { recovery: boolean }) {
  const [mode, setMode] = useState<'login' | 'signup' | 'reset' | 'recovery'>(recovery ? 'recovery' : 'login')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    setError('')
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '').trim()
    const password = String(form.get('password') ?? '')
    try {
      const auth = supabase!.auth
      const redirectTo = location.origin + location.pathname
      if (mode === 'login') {
        const result = await auth.signInWithPassword({ email, password })
        if (result.error) throw result.error
      } else if (mode === 'signup') {
        const result = await auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } })
        if (result.error) throw result.error
        if (!result.data.session) setMessage('Check your email to confirm your account, then sign in.')
      } else if (mode === 'reset') {
        const result = await auth.resetPasswordForEmail(email, { redirectTo })
        if (result.error) throw result.error
        setMessage('Check your email for a password reset link.')
      } else {
        const result = await auth.updateUser({ password })
        if (result.error) throw result.error
        await auth.signOut()
        setMode('login')
        setMessage('Password updated. Sign in with your new password.')
      }
    } catch (failure) { setError(errorMessage(failure)) } finally { setBusy(false) }
  }
  const title = { login: 'Sign in to Billora', signup: 'Create your account', reset: 'Reset your password', recovery: 'Choose a new password' }[mode]
  return <main className="auth-page"><div className="auth-brand"><Brand /></div><section className="panel auth-panel">
    <h1>{title}</h1><p>Manage your billing, GST and customer ledger in one place.</p>
    <form onSubmit={submit} className="auth-form">
      {mode !== 'recovery' && <Field label="Email"><input name="email" type="email" autoComplete="email" autoFocus required /></Field>}
      {mode !== 'reset' && <Field label="Password"><input name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'login' ? 1 : 8} required /></Field>}
      {error && <Alert>{error}</Alert>}{message && <p className="auth-status" role="status">{message}</p>}
      <Button type="submit" variant="primary" icon={ArrowRight} disabled={busy}>{busy ? 'Please wait…' : { login: 'Sign in', signup: 'Create account', reset: 'Send reset link', recovery: 'Update password' }[mode]}</Button>
    </form>
    <div className="auth-links">
      <button className="text-link" type="button" onClick={() => { setError(''); setMessage(''); setMode(mode === 'login' ? 'signup' : 'login') }}>{mode === 'login' ? 'Create an account' : 'Back to sign in'}</button>
      {mode === 'login' && <button className="text-link" type="button" onClick={() => { setError(''); setMessage(''); setMode('reset') }}>Forgot password?</button>}
    </div>
    <a className="auth-demo" href="?demo=1">Explore the sample workspace <ArrowRight size={14} /></a>
  </section></main>
}

function Shell({ session }: { session: Session | null }) {
  const [workspace, setWorkspace] = useState(emptyWorkspace)
  const [loaded, setLoaded] = useState(false)
  const [page, setPage] = useState<Page>(pageFromHash)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [menu, setMenu] = useState(false)
  const [account, setAccount] = useState(false)
  const [selected, setSelected] = useState<Record<PartyKind, string | null>>({ customer: null, supplier: null })
  const [reportFilter, setReportFilter] = useState<{ kind: PartyKind; name: string }>({ kind: 'customer', name: '' })
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const kind: PartyKind = page === 'suppliers' ? 'supplier' : 'customer'
  const defaultParty = [...workspace.parties.filter(party => party.kind === kind)].sort((a, b) => a.created_at.localeCompare(b.created_at) * -1 || a.id.localeCompare(b.id))[0]
  const billKind = invoiceKind[page]
  const close = () => setDialog(null)

  async function refresh() {
    try { setWorkspace(await loadWorkspace()); setError('') }
    catch (failure) { setError(errorMessage(failure)) }
    finally { setLoaded(true) }
  }
  useEffect(() => { void refresh() }, [])
  useEffect(() => {
    const change = () => { setPage(pageFromHash()); setDialog(null); setMenu(false); setAccount(false); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  useEffect(() => {
    if (!toast) return
    const timeout = window.setTimeout(() => setToast(''), 4300)
    return () => window.clearTimeout(timeout)
  }, [toast])
  function go(next: Page) {
    setPage(next)
    history.pushState(null, '', '#' + next)
    setMenu(false)
    setAccount(false)
    window.scrollTo(0, 0)
  }
  async function complete(message: string) {
    close()
    setToast(message)
    await refresh()
  }
  async function openReport(party?: Party) {
    setReportFilter({ kind, name: party?.name ?? '' })
    go('party-reports')
  }
  const businessName = workspace.business.name || 'My business'
  const openBill = (bill: Bill) => setDialog({ type: 'preview', bill })
  return <div className="app-layout">
    {menu && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMenu(false)} />}
    <aside className={`sidebar${menu ? ' nav-open' : ''}`} aria-label="Main navigation">
      <div className="sidebar-brand"><a href="#customers" onClick={event => { event.preventDefault(); go('customers') }} aria-label="Billora home"><Brand /></a>
        <Button icon={X} variant="ghost" aria-label="Close navigation" className="mobile-close" onClick={() => setMenu(false)} /></div>
      <button className="business-switch" onClick={() => go('settings')} aria-label="Business settings">
        <span className="business-icon"><Building2 size={18} /></span><span><strong>{businessName}</strong><small>Business workspace</small></span><ChevronDown size={15} />
      </button>
      <nav>{nav.map(group => <div className="nav-group" key={group.title}><span className="nav-section">{group.title}</span>
        {group.entries.map(([destination, name, Icon]) => <a href={'#' + destination} key={destination} aria-current={page === destination ? 'page' : undefined}
          className={page === destination ? 'nav-link current' : 'nav-link'} onClick={event => {
            event.preventDefault()
            if (destination === 'party-reports') setReportFilter({ kind: 'customer', name: '' })
            go(destination)
          }}><Icon size={17} strokeWidth={1.8} aria-hidden="true" /><span>{name}</span></a>)}
      </div>)}</nav>
      <div className="sidebar-bottom">
        <a href="#settings" className={page === 'settings' ? 'nav-link current' : 'nav-link'} onClick={event => { event.preventDefault(); go('settings') }}><Settings2 size={17} aria-hidden="true" /> Business settings</a>
        <div className="connection"><span />{session ? 'Supabase workspace' : 'Sample workspace'}</div>
      </div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <Button icon={Menu} variant="ghost" className="mobile-menu" aria-label="Open navigation" aria-expanded={menu} onClick={() => setMenu(true)} />
        <div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} /><strong>{labels[page]}</strong></div>
        <div className="top-actions">
          <span className="top-date"><CalendarDays size={16} />{displayDate(isoDate())}</span>
          <Button icon={Plus} variant="primary" className="new-invoice" aria-label="New invoice" onClick={() => setDialog({ type: 'bill', kind: 'sale' })}>New invoice</Button>
          <div className="account-wrap"><button className="account" aria-label="Account menu" aria-expanded={account} onClick={() => setAccount(!account)}><Avatar name={businessName} /><ChevronDown size={13} /></button>
            {account && <div className="account-menu"><strong>{session?.user.email ?? 'Sample workspace'}</strong>
              <button onClick={() => go('settings')}><Settings2 size={16} /> Business settings</button>
              {session ? <button onClick={async () => { const result = await supabase!.auth.signOut(); if (result.error) setError(result.error.message) }}><LogOut size={16} /> Sign out</button>
                : location.search && <a href={location.pathname}><LogOut size={16} /> Exit sample workspace</a>}
            </div>}
          </div>
        </div>
      </header>
      <main className="main-content">
        {error && <div className="error-line"><Alert>{error}</Alert><Button onClick={refresh}>Retry</Button></div>}
        {!loaded ? <div className="loading" role="status"><span />Loading workspace…</div> : <>
          {(page === 'customers' || page === 'suppliers') && <Parties key={kind} workspace={workspace} kind={kind}
            selected={selected[kind] ?? defaultParty?.id ?? null}
            onSelect={partyId => setSelected({ ...selected, [kind]: partyId })}
            onKind={newKind => go(newKind === 'customer' ? 'customers' : 'suppliers')}
            onAdd={() => setDialog({ type: 'party', kind })} onEdit={party => setDialog({ type: 'party', kind, party })}
            onImport={() => setDialog({ type: 'import', kind })} onDue={party => setDialog({ type: 'due', party })}
            onEntry={(party, direction) => setDialog({ type: 'entry', party, direction })} onReport={openReport}
            onBill={billId => { const bill = workspace.documents.find(document => document.id === billId); if (bill) openBill(bill) }} />}
          {billKind && <InvoiceList key={billKind} workspace={workspace} kind={billKind} onNew={() => setDialog({ type: 'bill', kind: billKind })} onOpen={openBill} />}
          {page === 'items' && <Inventory workspace={workspace} onEdit={item => setDialog({ type: 'item', item })} />}
          {page === 'expenses' && <Expenses workspace={workspace} onEdit={expense => setDialog({ type: 'expense', expense })} />}
          {page === 'cashbook' && <Cashbook workspace={workspace} onIn={() => setDialog({ type: 'entry', direction: 'got' })} onOut={() => setDialog({ type: 'entry', direction: 'gave' })} />}
          {page === 'staff' && <StaffDirectory workspace={workspace} onEdit={staff => setDialog({ type: 'staff', staff })} />}
          {(page === 'party-reports' || page === 'gst-reports') && <Reports key={page} workspace={workspace} group={page === 'gst-reports' ? 'gst' : 'party'} startKind={reportFilter.kind} startSearch={reportFilter.name} />}
          {page === 'settings' && <Settings business={workspace.business} onComplete={complete} />}
        </>}
      </main>
    </div>
    {toast && <div className="toast" role="status"><CircleCheck size={19} />{toast}</div>}
    {dialog?.type === 'party' && <PartyForm party={dialog.party} kind={dialog.kind} defaultState={workspace.business.state} onClose={close}
      onComplete={async party => { setSelected({ ...selected, [party.kind]: party.id }); await complete(`${party.kind === 'customer' ? 'Customer' : 'Supplier'} saved.`) }} />}
    {dialog?.type === 'import' && <ImportForm kind={dialog.kind} defaultState={workspace.business.state} onClose={close} onComplete={complete} />}
    {dialog?.type === 'entry' && <EntryForm direction={dialog.direction} party={dialog.party} onClose={close} onComplete={complete} />}
    {dialog?.type === 'due' && <DueForm party={dialog.party} onClose={close} onComplete={complete} />}
    {dialog?.type === 'item' && <ItemForm item={dialog.item} onClose={close} onComplete={complete} />}
    {dialog?.type === 'expense' && <ExpenseForm expense={dialog.expense} onClose={close} onComplete={complete} />}
    {dialog?.type === 'staff' && <StaffForm staff={dialog.staff} onClose={close} onComplete={complete} />}
    {dialog?.type === 'bill' && <InvoiceForm workspace={workspace} kind={dialog.kind} onClose={close}
      onSettings={() => { close(); go('settings') }}
      onAddParty={() => {
        const newKind = dialog.kind === 'purchase' ? 'supplier' : 'customer'
        go(newKind === 'supplier' ? 'suppliers' : 'customers')
        setDialog({ type: 'party', kind: newKind })
      }}
      onSaved={async bill => {
        go(documents[bill.kind].page)
        openBill(bill)
        setToast('Document saved.')
        await refresh()
      }} />}
    {dialog?.type === 'preview' && <InvoicePreview bill={dialog.bill} onClose={close} />}
  </div>
}

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [recovery, setRecovery] = useState(location.hash.includes('type=recovery'))
  const [ready, setReady] = useState(!supabase)
  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((event, current) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      if (event === 'SIGNED_OUT') setRecovery(false)
      setSession(current)
      setReady(true)
    })
    return () => { data.subscription.unsubscribe() }
  }, [])
  if (!ready) return <div className="loading" role="status"><span />Opening Billora…</div>
  if (supabase && (!session || recovery)) return <AuthScreen key={recovery ? 'recovery' : 'auth'} recovery={recovery} />
  return <Shell key={session?.user.id ?? 'sample'} session={session} />
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
