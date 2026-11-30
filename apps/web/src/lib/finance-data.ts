import { pocketbaseClient as pb } from '@/lib/pocketbase-client';
import { collections, type Row } from '@/lib/finance';
export type FinanceData=Record<string,Row[]>;
export async function loadFinanceData(role:string):Promise<FinanceData>{const names=role==='Viewer'?['accounts','categories','projects','transactions','invoices','bills','budgets','clients','settings']:collections.filter(n=>role==='Admin'||!['audit_logs','backups','period_locks'].includes(n));const entries=await Promise.all(names.map(async name=>[name,(await pb.collection(name).getList<Row>(1,500,{sort:'-created',requestKey:'finance-'+name})).items] as const));return Object.fromEntries(entries);}
