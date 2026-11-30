import type { Route } from './+types/login';
import { seo } from '@/lib/seo';
import { LoginForm } from '@/components/finance/login-form';
export function meta({matches,location}:Route.MetaArgs){return seo({matches,location},{title:'Masuk — Aitoma Finance',description:'Masuk ke aplikasi keuangan internal Aitoma. Akses aman untuk Admin, Finance, Manager, dan Viewer dengan pendaftaran tertutup.',noindex:true});}
export default function Login(){return <LoginForm/>;}
