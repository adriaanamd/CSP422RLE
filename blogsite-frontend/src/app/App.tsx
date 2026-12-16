import { useEffect } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, Link, Outlet, RouterProvider, useLocation, useNavigation } from 'react-router'
import { RootStore } from '../services/store'
import { About, Article, Home, Missing, PublicLayout, Vlog } from '../features/vlog/Public'
import { Guard, Login, Register } from '../features/auth/Auth'
import { DayDetail, Ledger } from '../features/attendance/Ledger'
import { Account, Company } from '../features/company/Settings'
import Invitation from '../features/adviser/Invitation'
import Audit from '../features/audit/Audit'
import { btn, Notice } from '../components/ui'
const queryClient=new QueryClient({defaultOptions:{queries:{retry:1,staleTime:60000}}})
function Root(){
  const {pathname}=useLocation();const nav=useNavigation()
  useEffect(()=>{window.scrollTo(0,0)},[pathname])
  return <>{nav.state!=='idle'&&<div className="fixed inset-x-0 top-0 z-[60] bg-tint p-2 text-center" role="status">Loading page…</div>}<Outlet/></>
}
function RouteError(){return <main className="mx-auto max-w-xl p-6"><h1 className="mb-4 text-3xl font-bold">This page couldn’t load</h1><Notice>Your browser might have blocked storage, or a local record could not be read.</Notice><Link to="/" className={`${btn()} mt-4`}>Back to home</Link></main>}
function RouteLoading(){return <main className="mx-auto max-w-xl p-6"><Notice>Loading workspace…</Notice></main>}
const router=createBrowserRouter([{Component:Root,ErrorBoundary:RouteError,HydrateFallback:RouteLoading,children:[
  {Component:PublicLayout,children:[{index:true,Component:Home},{path:'about',Component:About},{path:'vlog',Component:Vlog},{path:'vlog/:slug',Component:Article},{path:'login',Component:Login},{path:'register',Component:Register},{path:'*',Component:Missing}]},
  {path:'dashboard',Component:Guard,children:[{lazy:async()=>({Component:(await import('../features/dashboard/Dashboard')).WorkLayout}),children:[
    {index:true,lazy:async()=>({Component:(await import('../features/dashboard/Dashboard')).Dashboard})},{path:'ledger',Component:Ledger},{path:'ledger/:id',Component:DayDetail},{path:'reports',lazy:async()=>({Component:(await import('../features/reports/Reports')).default})},{path:'settings/account',Component:Account},
    {element:<Guard owner/>,children:[{path:'settings/company',Component:Company},{path:'settings/adviser',Component:Invitation},{path:'vlog',lazy:async()=>({Component:(await import('../features/cms/Cms')).Cms})},{path:'vlog/new',lazy:async()=>({Component:(await import('../features/cms/Cms')).Editor})},{path:'vlog/:id/edit',lazy:async()=>({Component:(await import('../features/cms/Cms')).Editor})},{path:'vlog/:id/analytics',lazy:async()=>({Component:(await import('../features/cms/Cms')).Analytics})},{path:'vlog/analytics',lazy:async()=>({Component:(await import('../features/cms/Cms')).Analytics})},{path:'vlog/comments',lazy:async()=>({Component:(await import('../features/cms/Cms')).Comments})},{path:'audit',Component:Audit}]},
    {path:'*',Component:Missing}
  ]}]}
]}])
export default function App(){return <QueryClientProvider client={queryClient}><RootStore><RouterProvider router={router}/></RootStore></QueryClientProvider>}
