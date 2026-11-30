import type { Route } from './+types/public-invoice';
import { pocketbaseClient as pb } from '@/lib/pocketbase-client';
import { PublicInvoice } from '@/components/finance/public-invoice';
import { seo } from '@/lib/seo';
import type { Row } from '@/lib/finance';
export function meta({matches,location}:Route.MetaArgs){return seo({matches,location},{title:'Invoice — Aitoma Finance',description:'Dokumen invoice privat Aitoma yang dibagikan kepada penerima melalui tautan unik. Lihat rincian tagihan dan informasi pembayaran.',noindex:true});}
export async function clientLoader({params}:Route.ClientLoaderArgs){return {invoice:await pb.send<Row>('/aitoma/public/'+params.token,{method:'GET'})};}
clientLoader.hydrate=true as const;
export function HydrateFallback(){return <main className="mx-auto max-w-3xl p-12"><div className="skeleton h-96"/><p className="mt-4 muted">Memuat invoice...</p></main>;}
export default function InvoicePage({loaderData}:Route.ComponentProps){return <PublicInvoice invoice={loaderData.invoice}/>;}
