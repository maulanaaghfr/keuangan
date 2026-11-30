import { Link } from 'react-router';
import type { Route } from './+types/home';
import { seo } from '@/lib/seo';
import { pocketbasePublic } from '@/lib/pocketbase-public.server';
import { Dashboard } from '@/components/finance/dashboard';
import type { FinanceData } from '@/lib/finance-data';
export function meta({matches,location}:Route.MetaArgs){return seo({matches,location},{title:'Aitoma Finance — Keuangan yang Lebih Terarah',description:'Aplikasi pencatatan keuangan internal Aitoma. Kelola kas, transaksi, proyek, invoice, approval, anggaran, dan laporan dalam satu ruang kerja.',image:'https://images.hostinger.com/cc3c6e9d-f7e6-4606-a514-79ce8ca3eeda/980fdcee-1257-4a86-9589-fca151b0819d.png',jsonLd:[{'@context':'https://schema.org','@type':'WebSite',name:'Aitoma Finance'},{'@context':'https://schema.org','@type':'Organization',name:'Aitoma'}]});}
export async function loader({request}:Route.LoaderArgs){const pb=pocketbasePublic(request);const result=await pb.listRecords<{data:FinanceData}>('finance_demo',{perPage:1});return {data:result.items[0]?.data||{}};}
export default function Home({loaderData}:Route.ComponentProps){return <><div className="flex flex-wrap items-center justify-between gap-2 border-b bg-secondary px-8 py-2.5 text-[11px]"><span><b>Pratinjau data contoh</b><span className="muted"> · Bukan data operasional. Masuk untuk mengelola keuangan perusahaan.</span></span><Link className="font-semibold text-primary" to="/login">Masuk ke ruang kerja →</Link></div><Dashboard data={loaderData.data} role="Viewer"/></>;}
