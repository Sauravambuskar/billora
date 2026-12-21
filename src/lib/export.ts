import { displayDate, money, states, treatments, type Bill } from './model'

export interface ReportTable {
  title: string
  headings: string[]
  rows: (string | number)[][]
}

const inr = (value: number) => money(value).replace('₹', 'INR ')
const pdfText = (value: string) => value.replaceAll('₹', 'INR ').replaceAll('−', '-').replaceAll('—', '-')

export async function excelReport(filename: string, tables: ReportTable[]) {
  const { default: writeExcel } = await import('write-excel-file/browser')
  await writeExcel(tables.map((table, index) => ({
    sheet: `${index + 1} ${table.title.replace(/[\\/:?*\[\]]/g, '')}`.slice(0, 31),
    columns: table.headings.map(heading => ({ width: Math.max(17, Math.min(38, heading.length + 7)) })),
    data: [
      table.headings.map(value => ({ value, fontWeight: 'bold' as const, color: '#FFFFFF', backgroundColor: '#4D319E' })),
      ...table.rows.map(row => row.map(value => typeof value === 'number' ? { value, format: '0.00' } : { value })),
    ],
  }))).toFile(filename + '.xlsx')
}

export async function pdfReport(filename: string, title: string, period: string, tables: ReportTable[]) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ orientation: 'landscape' })
  let y = 18
  doc.setTextColor('#25184C').setFontSize(18).text(title, 14, y)
  doc.setFontSize(10).setTextColor('#615873').text(period, 14, y + 7)
  y += 17
  for (const table of tables) {
    if (y > 172) { doc.addPage(); y = 18 }
    doc.setFontSize(12).setTextColor('#25184C').text(table.title, 14, y)
    autoTable(doc, {
      startY: y + 4, head: [table.headings.map(pdfText)],
      body: table.rows.length ? table.rows.map(row => row.map(value => typeof value === 'number' ? value.toFixed(2) : pdfText(value))) : [['No matching records']],
      styles: { fontSize: 8, overflow: 'linebreak' },
      headStyles: { fillColor: '#4D319E' }, alternateRowStyles: { fillColor: '#F5F2FC' },
    })
    y = (doc as typeof doc & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 13
  }
  doc.save(filename + '.pdf')
}

export async function invoicePdf(bill: Bill, title: string) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
  const violet = '#4D319E'
  const dark = '#201934'
  const muted = '#655B76'
  pdf.setFillColor(violet).rect(15, 16, 180, 2, 'F')
  pdf.setFont('helvetica', 'bold').setFontSize(11).setTextColor(violet).text(title.toUpperCase(), 15, 27)
  pdf.setFontSize(13).setTextColor(dark).text(bill.number, 195, 27, { align: 'right' })
  pdf.setFontSize(17)
  const sellerName = pdf.splitTextToSize(pdfText(bill.seller.name), 111)
  pdf.text(sellerName, 15, 37)
  pdf.setFont('helvetica', 'normal').setFontSize(9).setTextColor(muted)
  const sellerDetails = [bill.seller.address, bill.seller.gstin && 'GSTIN ' + bill.seller.gstin, bill.seller.phone, bill.seller.email].filter(Boolean)
  const sellerLines = sellerDetails.flatMap(text => pdf.splitTextToSize(pdfText(text), 105) as string[])
  const sellerY = 39 + sellerName.length * 6
  if (sellerLines.length) pdf.text(sellerLines, 15, sellerY)
  pdf.text([displayDate(bill.date), ...(bill.reference ? ['Supplier bill ' + bill.reference] : []), ...(bill.due_date ? ['Due ' + displayDate(bill.due_date)] : [])]
    .flatMap(text => pdf.splitTextToSize(text, 64) as string[]), 195, 36, { align: 'right' })
  const contactY = Math.max(59, sellerY + sellerLines.length * 4 + 6)
  pdf.setDrawColor('#E6DEF4').line(15, contactY - 4, 195, contactY - 4)
  pdf.setFont('helvetica', 'bold').setTextColor(violet).text('BILL TO', 15, contactY + 3).text('PLACE OF SUPPLY', 122, contactY + 3)
  pdf.setFont('helvetica', 'normal').setTextColor(dark)
  const buyerLines = [bill.buyer.name, bill.buyer.address, bill.buyer.gstin && 'GSTIN ' + bill.buyer.gstin]
    .filter(Boolean).flatMap(text => pdf.splitTextToSize(pdfText(text), 95) as string[])
  pdf.text(buyerLines, 15, contactY + 10)
  const placeLines = pdf.splitTextToSize(`${states[bill.place] ?? bill.place} (${bill.place})`, 73)
  pdf.text([...placeLines, `Reverse charge: ${bill.reverse_charge ? 'Yes' : 'No'}`], 122, contactY + 10)
  autoTable(pdf, {
    startY: contactY + 15 + Math.max(buyerLines.length, placeLines.length + 1) * 4,
    margin: { left: 15, right: 15 },
    head: [['Description', 'HSN / SAC', 'Qty', 'Rate', 'Disc.', 'Value', 'GST', 'Amount']],
    body: bill.lines.map(line => [
      pdfText(line.name), line.hsn || '-', `${line.qty} ${line.unit}`, inr(line.price), `${line.discount}%`, inr(line.taxable),
      line.treatment === 'taxable' ? `${line.rate}%` : treatments[line.treatment], inr(line.total),
    ]),
    styles: { fontSize: 8, cellPadding: 3, overflow: 'linebreak' },
    headStyles: { fillColor: violet },
    alternateRowStyles: { fillColor: '#F5F2FC' },
    columnStyles: { 7: { halign: 'right' } },
  })
  let y = (pdf as typeof pdf & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10
  const totals = [['Subtotal', inr(bill.totals.gross)]]
  if (bill.totals.discountValue) totals.push(['Discount', '-' + inr(bill.totals.discountValue)])
  for (const key of ['cgst', 'sgst', 'utgst', 'igst'] as const) {
    if (bill.totals[key]) totals.push([key.toUpperCase() + (bill.reverse_charge ? ' (RCM)' : ''), inr(bill.totals[key])])
  }
  const notes = bill.notes ? pdf.splitTextToSize(pdfText(bill.notes), 98) as string[] : []
  if (y + Math.max(notes.length * 4 + 5, totals.length * 6 + 11) + 27 > 281) { pdf.addPage(); y = 20 }
  if (notes.length) {
    pdf.setFont('helvetica', 'bold').text('Notes', 15, y)
    pdf.setFont('helvetica', 'normal').text(notes, 15, y + 6)
  }
  pdf.setFontSize(9).setTextColor(dark)
  for (const [label, value] of totals) {
    pdf.text(label, 123, y).text(value, 195, y, { align: 'right' })
    y += 6
  }
  pdf.setFillColor('#EFE8FD').rect(119, y - 3, 76, 10, 'F')
  pdf.setFont('helvetica', 'bold').setTextColor(violet).text('Total', 123, y + 3).text(inr(bill.totals.total), 192, y + 3, { align: 'right' })
  if (bill.kind === 'sale') {
    pdf.setFont('helvetica', 'normal').setTextColor(muted).text('Authorized signatory', 195, Math.max(y + 26, 254), { align: 'right' })
  }
  for (let page = 1; page <= pdf.getNumberOfPages(); page++) {
    pdf.setPage(page).setFontSize(8).setTextColor(muted).text(`${bill.number}   |   ${page} / ${pdf.getNumberOfPages()}`, 195, 287, { align: 'right' })
  }
  pdf.save(bill.number + '.pdf')
}
