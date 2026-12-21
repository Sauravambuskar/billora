import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { ChevronDown, CircleAlert, X, type LucideIcon } from 'lucide-react'
import { initials, states } from '../lib/model'

export function Button({ children, variant = 'secondary', icon: Icon, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: LucideIcon; variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'success'; children?: ReactNode
}) {
  return <button type="button" className={`button button-${variant} ${className}`} {...props}>
    {Icon && <Icon size={16} aria-hidden="true" />}{children}
  </button>
}

export function PageTitle({ title, subtitle, children }: { title: string; subtitle: string; children?: ReactNode }) {
  return <div className="page-title"><div><h1>{title}</h1><p>{subtitle}</p></div>{children && <div className="actions">{children}</div>}</div>
}

export function Avatar({ name, size = '' }: { name: string; size?: string }) {
  const colors = ['violet', 'blue', 'rose', 'teal', 'amber', 'indigo']
  const key = [...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0)
  return <span className={`avatar avatar-${colors[key % colors.length]} ${size}`} aria-hidden="true">{initials(name)}</span>
}

export function Metric({ label, value, note, tone, icon: Icon }: { label: string; value: ReactNode; note: string; tone: string; icon: LucideIcon }) {
  return <div className={`metric metric-${tone}`}>
    <span className="metric-icon"><Icon size={19} aria-hidden="true" /></span>
    <div><span className="metric-label">{label}</span><strong>{value}</strong><small>{note}</small></div>
  </div>
}

export function Field({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return <label className={`field${wide ? ' field-wide' : ''}`}><span>{label}</span>{children}</label>
}

export function StateSelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <select value={value} onChange={event => onChange(event.target.value)} required>
    <option value="" disabled>Select state or territory</option>
    {Object.entries(states).sort(([a], [b]) => a.localeCompare(b)).map(([code, name]) => <option key={code} value={code}>{code} · {name}</option>)}
  </select>
}

export function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  return <span className="select-control"><select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>{children}</select><ChevronDown size={14} aria-hidden="true" /></span>
}

export function Empty({ icon: Icon, title, detail, children }: { icon: LucideIcon; title: string; detail: string; children?: ReactNode }) {
  return <div className="empty"><div className="empty-icon"><Icon size={23} aria-hidden="true" /></div><strong>{title}</strong><p>{detail}</p>{children}</div>
}

export function Alert({ children }: { children: ReactNode }) {
  return <div className="alert" role="alert"><CircleAlert size={17} aria-hidden="true" /><span>{children}</span></div>
}

export function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => { dialog.close() }
  }, [])
  return <dialog ref={ref} className={`modal${wide ? ' modal-wide' : ''}`} aria-labelledby="modal-title"
    onCancel={event => { event.preventDefault(); onClose() }}>
    <div className="modal-head"><h2 id="modal-title">{title}</h2><Button icon={X} variant="ghost" aria-label="Close dialog" onClick={onClose} /></div>
    {children}
  </dialog>
}

export function Table({ headings, rows, empty = 'No records to show.' }: { headings: string[]; rows: ReactNode[][]; empty?: string }) {
  return <div className="table-scroll"><table><thead><tr>{headings.map((heading, index) => <th scope="col" key={index}>{heading}</th>)}</tr></thead>
    <tbody>{rows.length ? rows.map((cells, index) => <tr key={index}>{cells.map((cell, column) => <td key={column}>{cell}</td>)}</tr>)
      : <tr><td colSpan={headings.length} className="table-empty">{empty}</td></tr>}</tbody>
  </table></div>
}
