onRecordCreateRequest((e)=>{
 if(!require(`${__hooks}/aitoma-lib.js`).hasRole(e.auth,['Admin','Finance']))throw new ForbiddenError('Hanya Admin dan Finance yang dapat mencatat transaksi.');
 require(`${__hooks}/aitoma-lib.js`).ensureUnlocked($app,e.record.getString('date'));
 const amount=e.record.getFloat('amount'),type=e.record.getString('type');
 if(!Number.isFinite(amount)||amount<=0)throw new BadRequestError('Nominal harus lebih besar dari nol.');
 if(e.record.getString('bill'))throw new ForbiddenError('Pembayaran tagihan harus dibuat melalui alur pembayaran tagihan.');
 if(type==='Transfer'&&e.record.getString('account')===e.record.getString('destination'))throw new BadRequestError('Akun asal dan tujuan harus berbeda.');
 e.record.set('owner',e.auth.id);
 if(type==='Pengeluaran'){const threshold=require(`${__hooks}/aitoma-lib.js`).thresholdFor($app);e.record.set('approval_threshold',threshold);e.record.set('status',amount>threshold?'Menunggu Approval':'Disetujui');}
 else if(type==='Pemasukan'&&e.record.getString('status')==='Menunggu Approval')e.record.set('status','Disetujui');
 else if(e.record.getString('status')!=='Draft')e.record.set('status','Disetujui');
 e.next();
},'transactions');

onRecordUpdateRequest((e)=>{
 if(!require(`${__hooks}/aitoma-lib.js`).hasRole(e.auth,['Admin','Finance']))throw new ForbiddenError('Hanya Admin dan Finance yang dapat mengubah transaksi.');
 const old=e.record.original(),oldStatus=old.getString('status'),newStatus=e.record.getString('status');
 require(`${__hooks}/aitoma-lib.js`).ensureUnlocked($app,old.getString('date'));
 require(`${__hooks}/aitoma-lib.js`).ensureUnlocked($app,e.record.getString('date'));
 if(!Number.isFinite(e.record.getFloat('amount'))||e.record.getFloat('amount')<=0)throw new BadRequestError('Nominal harus lebih besar dari nol.');
 if(e.record.getString('bill')!==old.getString('bill'))throw new BadRequestError('Relasi pembayaran tagihan tidak dapat diubah langsung.');
 if(newStatus==='Void'&&!e.record.getString('reason').trim())throw new BadRequestError('Alasan void wajib diisi.');
 if(oldStatus==='Menunggu Approval'){
  if((old.getFloat('amount')!==e.record.getFloat('amount')||old.getString('type')!==e.record.getString('type'))&&newStatus!=='Void')throw new BadRequestError('Transaksi menunggu approval tidak dapat mengubah tipe atau nominal. Void transaksi dengan alasan lalu buat transaksi baru.');
  if(newStatus!==oldStatus&&newStatus!=='Void')throw new BadRequestError('Gunakan alur approval resmi atau Void transaksi dengan alasan.');
 }
 if(newStatus!==oldStatus&&newStatus!=='Void'&&oldStatus!=='Menunggu Approval')throw new BadRequestError('Perubahan status hanya dapat dilakukan melalui alur approval atau Void.');
 const amountChanged=old.getFloat('amount')!==e.record.getFloat('amount'),typeChanged=old.getString('type')!==e.record.getString('type');
 if(e.record.getFloat('approval_threshold')!==old.getFloat('approval_threshold')&&!amountChanged&&!typeChanged)throw new BadRequestError('Batas approval pada transaksi tidak dapat diubah langsung.');
 if(oldStatus!=='Menunggu Approval'&&newStatus!=='Void'&&e.record.getString('type')==='Pengeluaran'&&(amountChanged||typeChanged)){
  const threshold=require(`${__hooks}/aitoma-lib.js`).thresholdFor($app);e.record.set('approval_threshold',threshold);e.record.set('status',e.record.getFloat('amount')>threshold?'Menunggu Approval':'Disetujui');
 }
 if(e.record.getString('type')==='Transfer'&&e.record.getString('account')===e.record.getString('destination'))throw new BadRequestError('Akun asal dan tujuan harus berbeda.');
 e.next();
},'transactions');

onRecordDeleteRequest((e)=>{
 if(e.record.getString('status')==='Menunggu Approval')throw new BadRequestError('Pengeluaran menunggu approval tidak dapat dihapus. Void dengan alasan jika transaksi harus dibatalkan.');
 require(`${__hooks}/aitoma-lib.js`).ensureUnlocked($app,e.record.getString('date'));
 e.next();
},'transactions');
onRecordCreateRequest((e)=>{
 if(!require(`${__hooks}/aitoma-lib.js`).hasRole(e.auth,['Admin','Finance']))throw new ForbiddenError('Hanya Admin dan Finance yang dapat membuat invoice.');
 require(`${__hooks}/aitoma-lib.js`).ensureUnlocked($app,e.record.getString('date'));
 if(e.record.getFloat('paid')!==0)throw new BadRequestError('Pembayaran invoice hanya dapat dicatat melalui alur pembayaran.');
 if(['Draft','Terkirim'].indexOf(e.record.getString('status'))<0)throw new BadRequestError('Status invoice awal tidak valid.');
 e.next();
},'invoices');
onRecordUpdateRequest((e)=>{
 if(!require(`${__hooks}/aitoma-lib.js`).hasRole(e.auth,['Admin','Finance']))throw new ForbiddenError('Hanya Admin dan Finance yang dapat mengubah invoice.');
 const old=e.record.original();
 require(`${__hooks}/aitoma-lib.js`).ensureUnlocked($app,old.getString('date'));require(`${__hooks}/aitoma-lib.js`).ensureUnlocked($app,e.record.getString('date'));
 if(e.record.getFloat('paid')!==old.getFloat('paid'))throw new BadRequestError('Pembayaran invoice hanya dapat dicatat melalui alur pembayaran.');
 if(e.record.getFloat('total')<old.getFloat('paid'))throw new BadRequestError('Total invoice tidak boleh lebih kecil dari pembayaran.');
 if(e.record.getString('status')!==old.getString('status')&&(['Draft','Terkirim','Dibatalkan'].indexOf(e.record.getString('status'))<0||old.getFloat('paid')>0))throw new BadRequestError('Status pembayaran invoice dikelola oleh alur pembayaran.');
 e.next();
},'invoices');
onRecordDeleteRequest((e)=>{
 if(e.record.getFloat('paid')>0)throw new BadRequestError('Invoice yang sudah menerima pembayaran tidak dapat dihapus.');
 require(`${__hooks}/aitoma-lib.js`).ensureUnlocked($app,e.record.getString('date'));e.next();
},'invoices');
onRecordCreateRequest((e)=>{
 if(!require(`${__hooks}/aitoma-lib.js`).hasRole(e.auth,['Admin','Finance']))throw new ForbiddenError('Hanya Admin dan Finance yang dapat membuat tagihan.');
 if(e.record.getFloat('paid')!==0)throw new BadRequestError('Pembayaran tagihan hanya dapat dicatat melalui alur pembayaran.');
 if(!e.record.getString('status'))e.record.set('status','Belum Bayar');
 e.next();
},'bills');
onRecordUpdateRequest((e)=>{
 if(!require(`${__hooks}/aitoma-lib.js`).hasRole(e.auth,['Admin','Finance']))throw new ForbiddenError('Hanya Admin dan Finance yang dapat mengubah tagihan.');
 const old=e.record.original();
 if(e.record.getFloat('paid')!==old.getFloat('paid')||e.record.getString('status')!==old.getString('status'))throw new BadRequestError('Status pembayaran tagihan dikelola oleh alur pembayaran.');
 if(e.record.getFloat('amount')<old.getFloat('paid'))throw new BadRequestError('Nominal tagihan tidak boleh lebih kecil dari pembayaran.');
 e.next();
},'bills');
onRecordDeleteRequest((e)=>{if(e.record.getFloat('paid')>0)throw new BadRequestError('Tagihan yang sudah dibayar tidak dapat dihapus.');e.next();},'bills');
onRecordUpdateRequest((e)=>{
 if(!require(`${__hooks}/aitoma-lib.js`).hasRole(e.auth,['Admin']))throw new ForbiddenError('Hanya Admin yang dapat mengubah pengaturan.');
 const threshold=e.record.getFloat('threshold');
 if(!Number.isFinite(threshold)||threshold<=0)throw new BadRequestError('Batas approval harus lebih besar dari nol.');
 e.next();
},'settings');
routerAdd('POST','/aitoma/approve',(e)=>{
 if(!require(`${__hooks}/aitoma-lib.js`).hasRole(e.auth,['Admin','Manager']))throw new ForbiddenError('Hanya Admin dan Manager dapat menyetujui.');
 const d=e.requestInfo().body;
 if(typeof d.id!=='string'||!d.id)throw new BadRequestError('Transaksi tidak valid.');
 const tx=$app.findRecordById('transactions',d.id);
 if(tx.getString('status')!=='Menunggu Approval')throw new BadRequestError('Transaksi tidak berada dalam antrean.');
 if(['Disetujui','Ditolak'].indexOf(d.status)<0)throw new BadRequestError('Status tidak valid.');
 if(typeof d.notes!=='string'||!d.notes.trim())throw new BadRequestError('Catatan keputusan wajib diisi.');
 const approvalThreshold=tx.getFloat('approval_threshold')||require(`${__hooks}/aitoma-lib.js`).thresholdFor($app);
 if(tx.getString('type')!=='Pengeluaran'||tx.getFloat('amount')<=approvalThreshold)throw new BadRequestError('Hanya pengeluaran di atas batas approval saat transaksi dibuat yang dapat diputuskan.');
 if(e.auth.getString('role')==='Manager'){
  if(tx.getString('owner')===e.auth.id)throw new ForbiddenError('Pembuat transaksi tidak dapat menyetujui transaksinya sendiri.');
 }else if(tx.getString('owner')===e.auth.id){
  const managers=$app.findRecordsByFilter('users','role = {:role} && disabled = false','',1,0,{role:'Manager'});
  if(managers.length)throw new ForbiddenError('Admin tidak dapat menyetujui transaksinya sendiri selama Manager aktif tersedia.');
 }
 require(`${__hooks}/aitoma-lib.js`).ensureUnlocked($app,tx.getString('date'));
 $app.runInTransaction((app)=>{
  const current=app.findRecordById('transactions',tx.id);
  if(current.getString('status')!=='Menunggu Approval')throw new BadRequestError('Transaksi tidak berada dalam antrean.');
  const before=current.publicExport();
  current.set('status',d.status);current.set('reason',d.notes.trim());app.save(current);
  if(d.status==='Disetujui'&&current.getString('bill')){
   const bill=app.findRecordById('bills',current.getString('bill'));
   const paid=bill.getFloat('paid')+current.getFloat('amount');
   if(paid>bill.getFloat('amount'))throw new BadRequestError('Pembayaran melebihi sisa tagihan.');
   bill.set('paid',paid);bill.set('status',paid>=bill.getFloat('amount')?'Lunas':'Sebagian');app.save(bill);
  }
  const a=new Record(app.findCollectionByNameOrId('approvals'));a.load({transaction:current.id,reviewer:e.auth.id,status:d.status,notes:d.notes.trim()});app.save(a);
  const n=new Record(app.findCollectionByNameOrId('notifications'));n.load({owner:current.getString('owner'),title:'Pengeluaran '+d.status.toLowerCase(),message:current.getString('number')+' — '+d.notes.trim(),type:'Approval',read:false});app.save(n);
  require(`${__hooks}/aitoma-lib.js`).addAudit(app,current,e.auth.getString('role')==='Admin'&&current.getString('owner')===e.auth.id?'Override maker-checker':'Keputusan approval',before,current.publicExport(),e.auth.id);
 });
 return e.json(200,{ok:true});
});
routerAdd('POST','/aitoma/pay',(e)=>{
 if(!require(`${__hooks}/aitoma-lib.js`).hasRole(e.auth,['Admin','Finance']))throw new ForbiddenError('Akses ditolak.');
 const d=e.requestInfo().body,amount=Number(d.amount);
 if(!Number.isFinite(amount)||amount<=0||typeof d.date!=='string'||! /^\d{4}-\d{2}-\d{2}$/.test(d.date)||typeof d.account!=='string')throw new BadRequestError('Data pembayaran tidak valid.');
 require(`${__hooks}/aitoma-lib.js`).ensureUnlocked($app,d.date);
 $app.runInTransaction((app)=>{
  const inv=app.findRecordById('invoices',d.id);
  if(amount>inv.getFloat('total')-inv.getFloat('paid')||inv.getString('status')==='Dibatalkan'||inv.getString('status')==='Draft')throw new BadRequestError('Nominal pembayaran tidak valid.');
  app.findRecordById('accounts',d.account);
  require(`${__hooks}/aitoma-lib.js`).ensureUnlocked(app,d.date);
  const t=new Record(app.findCollectionByNameOrId('transactions'));t.load({number:'PAY-'+$security.randomString(8),date:d.date,type:'Pemasukan',account:d.account,project:inv.getString('project'),client:inv.getString('client'),amount,status:'Disetujui',owner:e.auth.id,description:'Pembayaran '+inv.getString('number')});app.save(t);
  const p=new Record(app.findCollectionByNameOrId('payments'));p.load({invoice:inv.id,date:d.date,amount,account:d.account,method:String(d.method||''),transaction:t.id});app.save(p);
  inv.set('paid',inv.getFloat('paid')+amount);inv.set('status',inv.getFloat('paid')>=inv.getFloat('total')?'Lunas':'Sebagian');app.save(inv);
  const client=app.findRecordById('clients',inv.getString('client')),lunas=inv.getFloat('paid')>=inv.getFloat('total');
  const q=new Record(app.findCollectionByNameOrId('email_queue'));q.load({invoice:inv.id,recipient:client.getString('email'),subject:(lunas?'Kuitansi ':'Pembayaran Sebagian ')+inv.getString('number'),body:'Yth. '+client.getString('name')+', pembayaran '+(lunas?'lunas':'sebagian')+' Anda telah dicatat sebesar Rp '+amount+'. Sisa tagihan: Rp '+(inv.getFloat('total')-inv.getFloat('paid'))+'. Terima kasih.',status:'Antri',kind:lunas?'Kuitansi':'Pembayaran Sebagian'});app.save(q);
 });
 return e.json(200,{ok:true});
});
routerAdd('POST','/aitoma/bill-pay',(e)=>{
 if(!require(`${__hooks}/aitoma-lib.js`).hasRole(e.auth,['Admin','Finance']))throw new ForbiddenError('Akses ditolak.');
 const d=e.requestInfo().body,amount=Number(d.amount);
 if(!Number.isFinite(amount)||amount<=0||typeof d.date!=='string'||! /^\d{4}-\d{2}-\d{2}$/.test(d.date)||typeof d.account!=='string')throw new BadRequestError('Data pembayaran tidak valid.');
 require(`${__hooks}/aitoma-lib.js`).ensureUnlocked($app,d.date);
 let approvalRequired=false;
 $app.runInTransaction(app=>{
  const bill=app.findRecordById('bills',d.id);
  if(amount>bill.getFloat('amount')-bill.getFloat('paid'))throw new BadRequestError('Nominal pembayaran tidak valid.');
  app.findRecordById('accounts',d.account);
  require(`${__hooks}/aitoma-lib.js`).ensureUnlocked(app,d.date);
  const threshold=require(`${__hooks}/aitoma-lib.js`).thresholdFor(app),approved=amount<=threshold;
  const t=new Record(app.findCollectionByNameOrId('transactions'));t.load({number:'BILL-PAY-'+$security.randomString(8),date:d.date,type:'Pengeluaran',vendor:bill.getString('vendor'),account:d.account,amount,approval_threshold:threshold,status:approved?'Disetujui':'Menunggu Approval',owner:e.auth.id,bill:bill.id,description:'Pembayaran '+bill.getString('number')});app.save(t);
  if(approved){bill.set('paid',bill.getFloat('paid')+amount);bill.set('status',bill.getFloat('paid')>=bill.getFloat('amount')?'Lunas':'Sebagian');app.save(bill);}
  else{approvalRequired=true;require(`${__hooks}/aitoma-lib.js`).notifyApprovalRoles(app,t);}
 });
 return e.json(200,{ok:true,status:approvalRequired?'Menunggu Approval':'Disetujui'});
});
routerAdd('GET','/aitoma/config',(e)=>{
 if(!require(`${__hooks}/aitoma-lib.js`).hasRole(e.auth,['Admin','Finance','Manager']))throw new ForbiddenError('Akses ditolak.');
 const rows=$app.findRecordsByFilter('settings','','',1);
 if(!rows.length)return e.json(200,{});
 const s=rows[0];
 return e.json(200,{id:s.id,collectionId:s.collection().id,collectionName:'settings',company:s.getString('company'),threshold:s.getFloat('threshold'),tax:s.getFloat('tax'),invoiceNotes:s.getString('invoiceNotes'),logo:s.getString('logo')});
});
routerAdd('POST','/aitoma/send-invoice',(e)=>{
 if(!require(`${__hooks}/aitoma-lib.js`).hasRole(e.auth,['Admin','Finance']))throw new ForbiddenError('Hanya Admin dan Finance yang dapat mengirim invoice.');
 const d=e.requestInfo().body;
 if(typeof d.id!=='string'||!d.id)throw new BadRequestError('Invoice tidak valid.');
 let queuedId='';
 $app.runInTransaction(app=>{
  const inv=app.findRecordById('invoices',d.id);
  if(['Draft','Dibatalkan'].indexOf(inv.getString('status'))>=0)throw new BadRequestError('Invoice Draft atau Dibatalkan tidak dapat dikirim.');
  const client=app.findRecordById('clients',inv.getString('client'));
  if(!client.getString('email'))throw new BadRequestError('Klien belum memiliki alamat email.');
  const settings=app.findRecordsByFilter('settings','','',1);
  const company=settings.length?settings[0].getString('company'):'Aitoma';
  const note=typeof d.note==='string'?d.note.trim().slice(0,1000):'';
  const q=new Record(app.findCollectionByNameOrId('email_queue'));
  q.load({invoice:inv.id,recipient:client.getString('email'),subject:'Invoice '+inv.getString('number')+' — '+company,body:'Yth. '+client.getString('name')+', invoice '+inv.getString('number')+' sebesar Rp '+Math.round(inv.getFloat('total'))+' jatuh tempo '+inv.getString('due')+'. '+note,status:'Antri',kind:'Invoice Baru'});
  app.save(q);queuedId=q.id;
 });
 return e.json(200,{ok:true,id:queuedId});
});
routerAdd('GET','/aitoma/viewer-dashboard',(e)=>{
 if(!require(`${__hooks}/aitoma-lib.js`).hasRole(e.auth,['Viewer']))throw new ForbiddenError('Endpoint ini hanya tersedia untuk Viewer.');
 return e.json(200,require(`${__hooks}/aitoma-lib.js`).viewerDashboard($app));
});
routerAdd('POST','/aitoma/viewer-report',(e)=>{
 if(!require(`${__hooks}/aitoma-lib.js`).hasRole(e.auth,['Viewer']))throw new ForbiddenError('Endpoint ini hanya tersedia untuk Viewer.');
 const d=e.requestInfo().body,from=String(d.from||''),to=String(d.to||'');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to)||from>to)throw new BadRequestError('Rentang tanggal laporan tidak valid.');
 const transactions=$app.findRecordsByFilter('transactions','status = {:s} && date >= {:from} && date <= {:to}','date',5000,0,{s:'Disetujui',from,to}),income=transactions.filter(t=>t.getString('type')==='Pemasukan').reduce((s,t)=>s+t.getFloat('amount'),0),expense=transactions.filter(t=>t.getString('type')==='Pengeluaran').reduce((s,t)=>s+t.getFloat('amount')+t.getFloat('fee'),0);
 const report=String(d.report||'Arus Kas');
 if(report==='Piutang (Aging)')return e.json(200,{rows:require(`${__hooks}/aitoma-lib.js`).viewerDashboard($app).aging.map(r=>({Nama:r.bucket,Tagihan:r.count,Nominal:r.amount})),income,expense});
 if(report==='Hutang (Aging)'){
  const today=new Date(to+'T00:00:00Z'),buckets={'Belum jatuh tempo':{count:0,amount:0},'1–30 hari':{count:0,amount:0},'31–60 hari':{count:0,amount:0},'61–90 hari':{count:0,amount:0},'>90 hari':{count:0,amount:0}};
  $app.findRecordsByFilter('bills','paid < amount','',5000).forEach(b=>{const days=Math.floor((today-new Date(b.getString('due')+'T00:00:00Z'))/86400000),key=days<=0?'Belum jatuh tempo':days<=30?'1–30 hari':days<=60?'31–60 hari':days<=90?'61–90 hari':'>90 hari';buckets[key].count++;buckets[key].amount+=b.getFloat('amount')-b.getFloat('paid');});
  return e.json(200,{rows:Object.keys(buckets).map(k=>({Nama:k,Tagihan:buckets[k].count,Nominal:buckets[k].amount})),income,expense});
 }
 if(report==='Per Kategori'){
  const names={};$app.findRecordsByFilter('categories','','',500).forEach(c=>{names[c.id]=c.getString('name');});
  const totals={};transactions.filter(t=>t.getString('type')==='Pengeluaran').forEach(t=>{const id=t.getString('category')||'other';totals[id]=(totals[id]||0)+t.getFloat('amount')+t.getFloat('fee');});
  return e.json(200,{rows:Object.keys(totals).map(id=>({Nama:names[id]||'Lainnya',Pengeluaran:totals[id]})),income,expense});
 }
 if(report==='Per Proyek'){
  const projects={};$app.findRecordsByFilter('projects','','',500).forEach(p=>{projects[p.id]={name:p.getString('name'),income:0,expense:0};});
  transactions.forEach(t=>{const p=projects[t.getString('project')];if(!p)return;if(t.getString('type')==='Pemasukan')p.income+=t.getFloat('amount');if(t.getString('type')==='Pengeluaran')p.expense+=t.getFloat('amount')+t.getFloat('fee');});
  return e.json(200,{rows:Object.keys(projects).map(id=>({Nama:projects[id].name,Pemasukan:projects[id].income,Pengeluaran:projects[id].expense,Profit:projects[id].income-projects[id].expense})),income,expense});
 }
 return e.json(200,{rows:transactions.map(t=>({Tanggal:t.getString('date'),Pemasukan:t.getString('type')==='Pemasukan'?t.getFloat('amount'):0,Pengeluaran:t.getString('type')==='Pengeluaran'?t.getFloat('amount')+t.getFloat('fee'):0})),income,expense});
});
routerAdd('GET','/aitoma/manager-insights',(e)=>{
 if(!require(`${__hooks}/aitoma-lib.js`).hasRole(e.auth,['Admin','Manager']))throw new ForbiddenError('Hanya Admin dan Manager yang dapat melihat tinjauan approval.');
 const threshold=require(`${__hooks}/aitoma-lib.js`).thresholdFor($app),today=new Date().toISOString().slice(0,10),monthStart=today.slice(0,7)+'-01',cutoff=new Date(Date.now()-7*86400000).toISOString().slice(0,10);
 const belowRows=$app.findRecordsByFilter('transactions','type = {:type} && status = {:status} && date >= {:from} && date <= {:to} && amount <= {:threshold}','date',2000,0,{type:'Pengeluaran',status:'Disetujui',from:monthStart,to:today,threshold});
 const belowThreshold={count:belowRows.length,total:belowRows.reduce((sum,t)=>sum+t.getFloat('amount')+t.getFloat('fee'),0)};
 const recent=$app.findRecordsByFilter('transactions','type = {:type} && date >= {:date} && (status = {:approved} || status = {:pending}) && amount <= {:threshold}','date',2000,0,{type:'Pengeluaran',date:cutoff,approved:'Disetujui',pending:'Menunggu Approval',threshold});
 const vendors={};$app.findRecordsByFilter('vendors','','',500).forEach(v=>{vendors[v.id]=v.getString('name');});
 const grouped={};recent.forEach(t=>{const vendor=t.getString('vendor');if(!vendor)return;if(!grouped[vendor])grouped[vendor]=[];grouped[vendor].push(t);});
 const splitRisks=[];
 Object.keys(grouped).forEach(key=>{
  const rows=grouped[key].sort((a,b)=>a.getString('date').localeCompare(b.getString('date')));
  for(let end=0;end<rows.length;end++){
   let start=end,total=0;
   while(start>=0&&new Date(rows[end].getString('date')+'T00:00:00Z')-new Date(rows[start].getString('date')+'T00:00:00Z')<=7*86400000){total+=rows[start].getFloat('amount');start--;}
   const first=start+1;
   if(end-first>=1&&total>threshold){const sample=rows.slice(first,end+1);splitRisks.push({vendor:vendors[key]||'Vendor',count:sample.length,total,numbers:sample.map(t=>t.getString('number')),from:sample[0].getString('date'),to:sample[sample.length-1].getString('date')});break;}
  }
 });
 return e.json(200,{threshold,belowThreshold,splitRisks:splitRisks.slice(0,10)});
});
routerAdd('POST','/aitoma/restore',(e)=>{
 if(!e.auth || e.auth.getString('role')!=='Admin' || e.auth.getBool('disabled'))throw new ForbiddenError('Hanya Admin.');
 const input=e.requestInfo().body.collections;const allowed=['accounts','categories','clients','vendors','projects','project_terms','transactions','recurring_transactions','invoices','bills','budgets','email_templates'];
 if(!input || typeof input!=='object')throw new BadRequestError('Backup tidak valid.');
 $app.runInTransaction(app=>{allowed.forEach(name=>{(input[name]||[]).forEach(raw=>{if(!/^[a-z0-9]{15}$/.test(raw.id))throw new BadRequestError('ID tidak valid.');if(name==='transactions' && app.findRecordsByFilter('period_locks','month = {:m}','',1,0,{m:String(raw.date).slice(0,7)}).length)throw new BadRequestError('Backup menyentuh periode terkunci.');let r;try{r=app.findRecordById(name,raw.id);}catch{r=new Record(app.findCollectionByNameOrId(name));r.set('id',raw.id);}const copy=JSON.parse(JSON.stringify(raw));['id','collectionId','collectionName','expand','proof','created','updated'].forEach(k=>delete copy[k]);r.load(copy);app.save(r);});});});return e.json(200,{ok:true});
});
routerAdd('POST','/aitoma/read',(e)=>{if(!require(`${__hooks}/aitoma-lib.js`).hasRole(e.auth,['Admin','Finance']))throw new ForbiddenError('Hanya Admin dan Finance dapat menandai notifikasi dibaca.');const d=e.requestInfo().body;const rows=d.id?[$app.findRecordById('notifications',d.id)]:$app.findRecordsByFilter('notifications','owner = {:id} || owner = ""','',500,0,{id:e.auth.id});rows.forEach(r=>{if(r.getString('owner')&&r.getString('owner')!==e.auth.id)throw new ForbiddenError('Akses ditolak.');r.set('read',true);$app.save(r);});return e.json(200,{ok:true});});
// public-route: invoice hanya dapat dibaca oleh pemegang token unik yang dibagikan kepada klien.
routerAdd('GET','/aitoma/public/{token}',(e)=>{
 const rows=$app.findRecordsByFilter('invoices','token = {:token}','',1,0,{token:e.request.pathValue('token')});if(!rows.length)throw new NotFoundError('Invoice tidak ditemukan.');const r=rows[0];const c=$app.findRecordById('clients',r.getString('client'));const a=$app.findRecordById('accounts',r.getString('account'));return e.json(200,{number:r.getString('number'),date:r.getString('date'),due:r.getString('due'),total:r.getFloat('total'),paid:r.getFloat('paid'),status:r.getString('status'),notes:r.getString('notes'),items:JSON.parse(r.getString('items')||'[]'),client:c.getString('name'),bank:a.getString('name'),account:a.getString('number'),holder:a.getString('holder')});
});
routerAdd('GET','/aitoma/track/{id}',(e)=>{try{const r=$app.findRecordById('email_queue',e.request.pathValue('id'));if(!r.getBool('opened')){r.set('opened',true);r.set('opened_at',new Date().toISOString());$app.save(r);}}catch(err){}return e.json(200,{ok:true});});
cronAdd('aitoma-approval-escalation','0 * * * *',()=>{
 const now=new Date(),managerRows=$app.findRecordsByFilter('users','role = {:role} && disabled = false','',500,0,{role:'Manager'}),adminRows=$app.findRecordsByFilter('users','role = {:role} && disabled = false','',500,0,{role:'Admin'}),pending=$app.findRecordsByFilter('transactions','status = {:status} && type = {:type}','date',500,0,{status:'Menunggu Approval',type:'Pengeluaran'});
 pending.forEach(tx=>{
  const ageHours=(now.getTime()-new Date(tx.getString('created')).getTime())/3600000;
  if(ageHours<24)return;
  const message='Transaksi '+tx.getString('number')+' masih menunggu keputusan approval.';
  const targets=ageHours>=48||!managerRows.length?adminRows:managerRows;
  targets.forEach(user=>{
   const since=new Date(now.getTime()-24*3600000).toISOString();
   if($app.findRecordsByFilter('notifications','owner = {:owner} && title = {:title} && message = {:message} && created >= {:since}','',1,0,{owner:user.id,title:'Eskalasi approval',message,since}).length)return;
   const n=new Record($app.findCollectionByNameOrId('notifications'));n.load({owner:user.id,title:'Eskalasi approval',message:message+' Umur antrean: '+Math.floor(ageHours)+' jam.',type:'Approval',read:false});$app.save(n);
  });
 });
});
cronAdd('aitoma-email','*/5 * * * *',()=>{
 const settings=$app.findRecordsByFilter('settings','','',1)[0];const rows=$app.findRecordsByFilter('email_queue','status = "Antri" || (status = "Gagal" && attempts < 3)','created',20);
 rows.forEach(r=>{try{r.set('attempts',r.getInt('attempts')+1);if(!settings || settings.getString('mode')!=='Aktif'){r.set('status','Simulasi');r.set('reason','Simulasi tercatat. Aktifkan mailer bawaan di Pengaturan Email untuk pengiriman nyata.');}else{const appURL=$app.settings().meta.appURL.replace(/\/hcgi\/platform\/?$/,'');const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');const inv=r.getString('invoice')?$app.findRecordById('invoices',r.getString('invoice')):null;const client=inv&&inv.getString('client')?$app.findRecordById('clients',inv.getString('client')):null;const tplRows=$app.findRecordsByFilter('email_templates','name = {:k}','',1,0,{k:r.getString('kind')});let bodyText=r.getString('body');if(tplRows.length){const vars={nama_klien:client?client.getString('name'):'',nomor_invoice:inv?inv.getString('number'):'',total:'Rp '+inv.getFloat('total'),sisa:'Rp '+(inv.getFloat('total')-inv.getFloat('paid')),jatuh_tempo:inv?inv.getString('due'):'',link_invoice:inv?appURL+'/invoice/'+inv.getString('token'):'',nama_perusahaan:settings.getString('company')};bodyText=tplRows[0].getString('body').replace(/\{(\w+)\}/g,(_,k)=>vars[k]!==undefined?vars[k]:'{'+k+'}');}const html='<div style="background:#f8fafc;padding:32px;font-family:Arial;color:#0f172a"><div style="max-width:580px;margin:auto;background:white;padding:32px;border:1px solid #e2e8f0;border-radius:12px"><h2 style="color:#1e3a8a">AITOMA <small>FINANCE</small></h2><p>'+esc(bodyText).replace(/\n/g,'<br>')+'</p>'+(inv?'<div style="background:#f8fafc;padding:24px;border-radius:8px"><b>'+esc(inv.getString('number'))+'</b><p>Jatuh tempo: '+esc(inv.getString('due'))+'</p><p>Total: Rp '+inv.getFloat('total')+'</p><p>Sisa: Rp '+(inv.getFloat('total')-inv.getFloat('paid'))+'</p></div><p style="margin-top:16px"><a style="background:#1e3a8a;color:white;padding:12px 20px;display:inline-block;border-radius:6px;text-decoration:none" href="'+esc(appURL+'/invoice/'+inv.getString('token'))+'">Lihat Invoice</a></p>':'')+'<hr style="border:0;border-top:1px solid #e2e8f0;margin-top:24px"><small>'+esc(settings.getString('company'))+' · '+esc(settings.getString('address'))+'</small></div></div><img src="'+esc(appURL+'/aitoma/track/'+r.id)+'" width="1" height="1" alt=""/>';const msg=new MailerMessage({from:{name:settings.getString('sender')||'Aitoma Finance',address:settings.getString('sender_address')||''},to:[{address:r.getString('recipient')}],cc:r.getString('cc').split(',').filter(Boolean).map(x=>({address:x.trim()})),bcc:r.getString('bcc').split(',').filter(Boolean).map(x=>({address:x.trim()})),subject:r.getString('subject'),html});const fs=$app.newFilesystem();const readers={};try{const pdf=r.getString('pdf');if(pdf)readers[pdf]=fs.getReader(r.baseFilesPath()+'/'+pdf);msg.attachments=readers;$app.newMailClient().send(msg);}finally{Object.keys(readers).forEach(k=>readers[k].close());fs.close();}r.set('status','Terkirim');r.set('reason','Diterima oleh layanan email; bukan konfirmasi dibuka.');}}catch(err){r.set('status','Gagal');r.set('reason',String(err));} $app.save(r);const log=new Record($app.findCollectionByNameOrId('email_logs'));log.load({invoice:r.getString('invoice'),recipient:r.getString('recipient'),subject:r.getString('subject'),status:r.getString('status'),reason:r.getString('reason'),kind:r.getString('kind')});$app.save(log);});
});
cronAdd('aitoma-recurring','10 0 * * *',()=>{const today=new Date().toISOString().slice(0,10);const rows=$app.findRecordsByFilter('recurring_transactions','status = "Aktif" && next <= {:d}','',100,0,{d:today});rows.forEach(r=>{if(r.getString('end') && r.getString('next')>r.getString('end')){r.set('status','Selesai');$app.save(r);return;}const date=r.getString('next');if($app.findRecordsByFilter('period_locks','month = {:m}','',1,0,{m:date.slice(0,7)}).length)return;const p=JSON.parse(r.getString('payload')||'{}');const settings=$app.findRecordsByFilter('settings','','',1)[0];$app.runInTransaction(app=>{const t=new Record(app.findCollectionByNameOrId('transactions'));t.load(p);t.set('date',date);t.set('number','REC-'+r.id+'-'+date);t.set('status',p.type==='Pengeluaran' && p.amount>(settings?settings.getFloat('threshold'):5000000)?'Menunggu Approval':'Disetujui');app.save(t);const n=new Date(date+'T00:00:00Z');switch(r.getString('frequency')){case 'Harian':n.setUTCDate(n.getUTCDate()+1);break;case 'Mingguan':n.setUTCDate(n.getUTCDate()+7);break;case 'Tahunan':n.setUTCFullYear(n.getUTCFullYear()+1);break;default:n.setUTCMonth(n.getUTCMonth()+1);}r.set('next',n.toISOString().slice(0,10));app.save(r);});});});
cronAdd('aitoma-reminders','0 1 * * *',()=>{const today=new Date().toISOString().slice(0,10);const settings=$app.findRecordsByFilter('settings','','',1)[0];const invoices=$app.findRecordsByFilter('invoices','status != "Draft" && status != "Dibatalkan" && paid < total','',500);invoices.forEach(inv=>{const days=Math.round((new Date(inv.getString('due')+'T00:00:00Z')-new Date(today+'T00:00:00Z'))/86400000);if(days<0){inv.set('status','Terlambat');$app.save(inv);}const logs=$app.findRecordsByFilter('email_queue','invoice = {:i} && kind = "Pengingat"','',100,0,{i:inv.id});if(settings && settings.getBool('reminder_enabled')===false)return;const rdays=(settings&&settings.getString('reminder_days')?settings.getString('reminder_days'):'3,1,0').split(',').map(Number);const rint=settings&&settings.getInt('reminder_interval')?settings.getInt('reminder_interval'):3;if(rdays.indexOf(days)<0 && !(days<0 && days%rint===0))return;if(logs.length>=(settings?settings.getInt('reminderMax'):5) || logs.some(q=>q.getString('created').slice(0,10)===today))return;const client=$app.findRecordById('clients',inv.getString('client'));const q=new Record($app.findCollectionByNameOrId('email_queue'));q.load({invoice:inv.id,recipient:client.getString('email'),subject:'Pengingat '+inv.getString('number'),body:'Yth. '+client.getString('name')+', invoice '+inv.getString('number')+' jatuh tempo '+inv.getString('due')+'. Mohon melakukan pembayaran. Terima kasih.',status:'Antri',kind:'Pengingat'});$app.save(q);});});
onRecordAfterCreateSuccess((e)=>{if(e.record.getString('module')==='audit_logs'){e.next();return;}if(e.record.collection().name==='transactions'&&e.record.getString('status')==='Menunggu Approval')require(`${__hooks}/aitoma-lib.js`).notifyApprovalRoles($app,e.record);const log=new Record($app.findCollectionByNameOrId('audit_logs'));log.load({module:e.record.collection().name,action:'Tambah',record:e.record.id,after:e.record.publicExport()});$app.save(log);e.next();},'transactions','invoices','clients','projects','accounts','payments');
onRecordAfterUpdateSuccess((e)=>{const before=e.record.original();if(e.record.collection().name==='transactions'&&e.record.getString('status')==='Menunggu Approval'&&before.getString('status')!=='Menunggu Approval')require(`${__hooks}/aitoma-lib.js`).notifyApprovalRoles($app,e.record);const log=new Record($app.findCollectionByNameOrId('audit_logs'));log.load({module:e.record.collection().name,action:'Ubah',record:e.record.id,before:before.publicExport(),after:e.record.publicExport()});$app.save(log);e.next();},'transactions','invoices','accounts','users','settings');
onRecordAfterUpdateSuccess((e)=>{const before=e.record.original();if(before.getFloat('threshold')!==e.record.getFloat('threshold')){const log=new Record($app.findCollectionByNameOrId('audit_logs'));log.load({module:'settings',action:'Ubah batas approval',record:e.record.id,before:{threshold:before.getFloat('threshold')},after:{threshold:e.record.getFloat('threshold')}});$app.save(log);}e.next();},'settings');
