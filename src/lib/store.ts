import { demoWorkspace } from './demo'
import { demoBillNumber, makeBill } from './gst'
import { emptyWorkspace, type Bill, type Business, type Collection, type Draft, type Workspace } from './model'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
if (key && !key.startsWith('sb_publishable_')) {
  throw new Error('Set VITE_SUPABASE_PUBLISHABLE_KEY to a Supabase publishable key (sb_publishable_…).')
}
const demoRequested = new URLSearchParams(location.search).get('demo') === '1'
export const supabase = url && key && !demoRequested
  ? (await import('@supabase/supabase-js')).createClient(url, key)
  : null
const storageKey = 'billora-workspace-demo-v1'

function loadDemo(): Workspace {
  const data = localStorage.getItem(storageKey)
  return data ? JSON.parse(data) as Workspace : demoWorkspace()
}

function saveDemo(workspace: Workspace) {
  localStorage.setItem(storageKey, JSON.stringify(workspace))
}

async function allRows<T>(table: string, order = 'id'): Promise<T[]> {
  const rows: T[] = []
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase!.from(table).select('*').order(order).range(offset, offset + 499)
    if (error) throw error
    rows.push(...data as T[])
    if (data.length < 500) return rows
  }
}

export async function loadWorkspace(): Promise<Workspace> {
  if (!supabase) return loadDemo()
  const [profile, parties, items, ledger_entries, expenses, staff, documents] = await Promise.all([
    supabase.from('business_profiles').select('name,gstin,state,address,phone,email').maybeSingle(),
    allRows<Workspace['parties'][number]>('parties'), allRows<Workspace['items'][number]>('items'),
    allRows<Workspace['ledger_entries'][number]>('ledger_entries'), allRows<Workspace['expenses'][number]>('expenses'),
    allRows<Workspace['staff'][number]>('staff'), allRows<Bill>('documents'),
  ])
  if (profile.error) throw profile.error
  return { business: profile.data ?? emptyWorkspace.business, parties, items, ledger_entries, expenses, staff, documents }
}

type Row<K extends Collection> = Workspace[K][number]
export async function saveRow<K extends Collection>(table: K, row: Row<K>) {
  if (!supabase) {
    const workspace = loadDemo()
    const current = workspace[table] as Row<K>[]
    Object.assign(workspace, { [table]: [...current.filter(record => record.id !== row.id), row] })
    saveDemo(workspace)
    return
  }
  const { error } = await supabase.from(table).upsert(row)
  if (error) throw error
}

export async function importParties(parties: Workspace['parties']) {
  if (!supabase) {
    const workspace = loadDemo()
    workspace.parties.push(...parties)
    saveDemo(workspace)
    return
  }
  const { error } = await supabase.from('parties').insert(parties)
  if (error) throw error
}

export async function saveBusiness(business: Business) {
  if (!supabase) {
    saveDemo({ ...loadDemo(), business })
    return
  }
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  const result = await supabase.from('business_profiles').upsert({ ...business, user_id: data.user.id })
  if (result.error) throw result.error
}

export async function saveBill(draft: Draft): Promise<Bill> {
  if (!supabase) {
    const workspace = loadDemo()
    const existing = workspace.documents.find(doc => doc.id === draft.id)
    if (existing) return existing
    const party = workspace.parties.find(contact => contact.id === draft.party_id)
    if (!party) throw new Error('Select a party in your workspace.')
    const bill = makeBill(draft, workspace.business, party, demoBillNumber(draft, workspace))
    workspace.documents.push(bill)
    saveDemo(workspace)
    return bill
  }
  const { data, error } = await supabase.rpc('save_billing_document', { p_document: draft })
  if (error) throw error
  return data as Bill
}

export function errorMessage(error: unknown) {
  return error && typeof error === 'object' && 'message' in error ? String(error.message) : 'Something went wrong. Please try again.'
}
