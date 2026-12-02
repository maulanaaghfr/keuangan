import type { RecordModel } from 'pocketbase';
export type Row = RecordModel & {name?:string;amount?:number;total?:number;paid?:number;status?:string;date?:string;due?:string;type?:string;account?:string;destination?:string;fee?:number;project?:string;category?:string;opening?:number;number?:string;contract?:number;client?:string;items?:InvoiceItem[];bank?:string;holder?:string;notes?:string;terms?:string;tax?:number;discount?:number;method?:string;created?:string;reconciled?:boolean};
export type InvoiceItem={description:string;qty:number;price:number};
export const rupiah=(v:unknown)=>'Rp '+Math.round(Number(v)||0).toLocaleString('id-ID');
export const dateLabel=(v:unknown)=>v?new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}).format(new Date(String(v).slice(0,10)+'T05:00:00Z')):'—';
export const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const effectiveStatus=(r:Row)=>r.due && r.total && Number(r.paid)<r.total && !['Draft','Dibatalkan'].includes(r.status||'') && r.due<new Date().toISOString().slice(0,10)?'Terlambat':r.status||'Aktif';
export const saldo=(account:Row,tx:Row[])=>Number(account.opening||0)+tx.filter(t=>t.status==='Disetujui').reduce((sum,t)=>sum+(t.destination===account.id?Number(t.amount):0)+(t.account===account.id?(t.type==='Pemasukan'?Number(t.amount):-Number(t.amount)-Number(t.fee||0)):0),0);
export const errorText=(e:unknown)=>{const x=e as {response?:{message?:string;data?:Record<string,{message:string}>};message?:string};return Object.values(x.response?.data||{}).map(v=>v.message).join(' · ')||x.response?.message||x.message||'Tidak dapat menyimpan. Periksa koneksi dan akses Anda.';};
export const collections=['accounts','categories','clients','vendors','projects','project_terms','transactions','recurring_transactions','invoices','bills','budgets','notifications','email_templates','email_queue','email_logs','audit_logs','period_locks','backups','settings'];

// Terbilang (Indonesian number-to-words)
const satuan=['','satu','dua','tiga','empat','lima','enam','tujuh','delapan','sembilan','sepuluh','sebelas'];
function terbilangRatus(n:number):string{
  n=Math.floor(Math.abs(n));
  if(n<12)return satuan[n];
  if(n<20)return terbilangRatus(n-10)+' belas';
  if(n<100)return terbilangRatus(Math.floor(n/10))+' puluh'+(n%10?' '+terbilangRatus(n%10):'');
  if(n<200)return 'seratus'+(n-100?' '+terbilangRatus(n-100):'');
  if(n<1000)return terbilangRatus(Math.floor(n/100))+' ratus'+(n%100?' '+terbilangRatus(n%100):'');
  if(n<2000)return 'seribu'+(n-1000?' '+terbilangRatus(n-1000):'');
  if(n<1000000)return terbilangRatus(Math.floor(n/1000))+' ribu'+(n%1000?' '+terbilangRatus(n%1000):'');
  if(n<1000000000)return terbilangRatus(Math.floor(n/1000000))+' juta'+(n%1000000?' '+terbilangRatus(n%1000000):'');
  return terbilangRatus(Math.floor(n/1000000000))+' miliar'+(n%1000000000?' '+terbilangRatus(n%1000000000):'');
}
export const terbilang=(n:number)=>{const v=Math.round(Number(n)||0);return terbilangRatus(v)+' rupiah';};

export async function exportExcel(rows:Record<string,unknown>[],name:string){const x=await import('@e965/xlsx');const book=x.utils.book_new();x.utils.book_append_sheet(book,x.utils.json_to_sheet(rows.map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,typeof v==='string'&&/^[=+@-]/.test(v)?"'"+v:typeof v==='object'?JSON.stringify(v):v])))),'Data');x.writeFile(book,name+'.xlsx');}

// Invoice PDF — logo, company, client, items table, discount/tax, terbilang, bank, status badge
export async function createPdf(invoice:Row,clientName:string,company='Aitoma',bank='',account='',logoUrl?:string){
  const {jsPDF}=await import('jspdf');
  const pdf=new jsPDF();
  const W=210;
  // Header band
  pdf.setFillColor(30,58,138);pdf.rect(0,0,W,28,'F');
  if(logoUrl){try{const ext=logoUrl.split('.').pop()?.toLowerCase();const fmt=ext==='png'?'PNG':'JPEG';pdf.addImage(logoUrl,fmt,14,8,14,14);}catch{ /* logo load fail */ }}
  pdf.setTextColor(255,255,255);pdf.setFontSize(22);pdf.setFont('helvetica','bold');pdf.text(String(company).toUpperCase(),logoUrl?32:14,18);
  pdf.setFontSize(8);pdf.setFont('helvetica','normal');pdf.text('FINANCE · INVOICE',logoUrl?32:14,24);
  // Status badge
  const lunas=Number(invoice.paid)>=Number(invoice.total);
  pdf.setFillColor(lunas?5:150,150,150);pdf.roundedRect(W-54,9,40,12,3,3,'F');
  pdf.setTextColor(255,255,255);pdf.setFontSize(9);pdf.setFont('helvetica','bold');
  pdf.text(lunas?'LUNAS':'BELUM LUNAS',W-34,16.5,{align:'center'});
  // Invoice meta
  pdf.setTextColor(15,23,42);pdf.setFontSize(13);pdf.setFont('helvetica','bold');pdf.text(String(invoice.number||'Invoice'),14,42);
  pdf.setFontSize(9);pdf.setFont('helvetica','normal');
  pdf.text('Terbit: '+dateLabel(invoice.date),14,50);pdf.text('Jatuh tempo: '+dateLabel(invoice.due),14,56);
  pdf.text('Yth. '+clientName,14,68);
  // Items table
  let y=80;
  pdf.setFillColor(238,242,255);pdf.rect(14,y-6,W-28,9,'F');
  pdf.setTextColor(30,58,138);pdf.setFont('helvetica','bold');pdf.setFontSize(9);
  pdf.text('Deskripsi',17,y);pdf.text('Qty',120,y);pdf.text('Harga',140,y);pdf.text('Subtotal',W-17,y,{align:'right'});
  y+=8;pdf.setTextColor(15,23,42);pdf.setFont('helvetica','normal');
  (invoice.items||[]).forEach(item=>{if(y>250){pdf.addPage();y=20;}pdf.text(pdf.splitTextToSize(item.description,95),17,y);pdf.text(String(item.qty),120,y);pdf.text(rupiah(item.price),140,y);pdf.text(rupiah(item.qty*item.price),W-17,y,{align:'right'});y+=9;});
  pdf.setDrawColor(226,232,240);pdf.line(14,y,W-14,y);y+=8;
  const subtotal=(invoice.items||[]).reduce((s,i)=>s+i.qty*i.price,0);
  const discount=Number(invoice.discount||0);const tax=Number(invoice.tax||0);
  const rows=[['Subtotal',subtotal],['Diskon',-discount],['PPN ('+tax+'%)',Math.round((subtotal-discount)*tax/100)]];
  rows.forEach(([l,v])=>{pdf.text(String(l),W-60,y);pdf.text(rupiah(v),W-17,y,{align:'right'});y+=7;});
  pdf.setFillColor(238,242,255);pdf.rect(W-64,y-2,50,10,'F');
  pdf.setFont('helvetica','bold');pdf.text('Total',W-60,y+5);pdf.text(rupiah(invoice.total),W-17,y+5,{align:'right'});y+=14;
  pdf.setFont('helvetica','normal');pdf.setFontSize(8);pdf.setTextColor(100,116,139);
  pdf.text('Terbilang: '+terbilang(Number(invoice.total)),14,y);y+=10;
  // Bank + notes
  pdf.setTextColor(15,23,42);pdf.setFontSize(9);
  if(bank||account){pdf.text('Pembayaran:',14,y);pdf.text(String(bank||'')+'  '+String(account||''),14,y+6);y+=14;}
  pdf.setFontSize(8);pdf.setTextColor(100,116,139);
  pdf.text(pdf.splitTextToSize(String(invoice.notes||'Terima kasih atas kerja sama Anda.'),180),14,y);
  pdf.setFontSize(7);pdf.text('Dokumen ini dihasilkan oleh Aitoma Finance',14,288);
  return pdf;
}

// Report PDF with autotable
export async function createReportPdf(title:string,from:string,to:string,rows:Record<string,unknown>[],company='Aitoma',logoUrl?:string){
  const {jsPDF}=await import('jspdf');
  const autoTable=(await import('jspdf-autotable')).default;
  const pdf=new jsPDF({orientation:'landscape'});
  pdf.setFillColor(30,58,138);pdf.rect(0,0,297,22,'F');
  if(logoUrl){try{const ext=logoUrl.split('.').pop()?.toLowerCase();pdf.addImage(logoUrl,ext==='png'?'PNG':'JPEG',14,6,12,12);}catch{}}
  pdf.setTextColor(255,255,255);pdf.setFontSize(16);pdf.setFont('helvetica','bold');pdf.text(String(company)+' — '+title,logoUrl?30:14,14);
  pdf.setFontSize(9);pdf.setFont('helvetica','normal');pdf.text(dateLabel(from)+' – '+dateLabel(to),14,28);
  const head=[Object.keys(rows[0]||{Data:''})];
  const body=rows.map(r=>Object.values(r).map(v=>typeof v==='number'?rupiah(v):String(v||'—')));
  autoTable(pdf,{head,body,startY:34,theme:'grid',headStyles:{fillColor:[30,58,138],textColor:255,fontSize:8},bodyStyles:{fontSize:7},columnStyles:Object.fromEntries(Object.keys(rows[0]||{}).map((k,i)=>[i,{cellWidth:'auto',halign:typeof (rows[0]&&rows[0][k])==='number'?'right':'left'}])),didDrawPage:(d)=>{pdf.setFontSize(7);pdf.setTextColor(100,116,139);pdf.text('Halaman '+d.pageNumber,290,205,{align:'right'});}});
  return pdf;
}

// Receipt PDF for a payment
export async function createReceiptPdf(payment:{number?:string;date?:string;amount?:number;method?:string},invoice:Row,clientName:string,company='Aitoma'){
  const {jsPDF}=await import('jspdf');
  const pdf=new jsPDF();
  pdf.setFillColor(30,58,138);pdf.rect(0,0,210,24,'F');
  pdf.setTextColor(255,255,255);pdf.setFontSize(18);pdf.setFont('helvetica','bold');pdf.text(String(company).toUpperCase(),14,16);
  pdf.setFontSize(8);pdf.setFont('helvetica','normal');pdf.text('KUITANSI PEMBAYARAN',14,21);
  pdf.setTextColor(15,23,42);pdf.setFontSize(11);pdf.setFont('helvetica','bold');
  pdf.text('No. '+String(payment.number||invoice.number),14,38);
  pdf.setFont('helvetica','normal');pdf.setFontSize(9);
  pdf.text('Diterima dari: '+clientName,14,48);pdf.text('Tanggal: '+dateLabel(payment.date),14,54);
  pdf.text('Untuk invoice: '+String(invoice.number),14,60);pdf.text('Metode: '+String(payment.method||'—'),14,66);
  pdf.setFillColor(238,242,255);pdf.rect(14,74,182,18,'F');
  pdf.setFontSize(13);pdf.setFont('helvetica','bold');pdf.text('Jumlah diterima',18,82);pdf.text(rupiah(payment.amount),190,82,{align:'right'});
  pdf.setFont('helvetica','normal');pdf.setFontSize(8);pdf.setTextColor(100,116,139);pdf.text('Terbilang: '+terbilang(Number(payment.amount||0)),18,88);
  pdf.setTextColor(15,23,42);pdf.setFontSize(9);pdf.text('Sisa tagihan: '+rupiah(Number(invoice.total)-Number(invoice.paid||0)),14,104);
  pdf.setFontSize(8);pdf.setTextColor(100,116,139);pdf.text('Tanda tangan otorisasi',140,130);pdf.line(140,150,195,150);
  pdf.text('Kuitansi ini sah tanpa stempel basah.',14,160);
  return pdf;
}
