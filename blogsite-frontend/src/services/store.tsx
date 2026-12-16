import { createContext, useContext, useState, type ReactNode } from 'react'
import { seed } from '../mocks/seed'
import type { Audit, Role, State } from '../types/domain'
export interface DemoRepository { read(): State; write(state:State):void }
const key='ojt-journey-v1'
export const repository:DemoRepository = {
  read(){try {const v=localStorage.getItem(key);return v?JSON.parse(v):seed()}catch{return seed()}},
  write(state){localStorage.setItem(key,JSON.stringify(state))}
}
type Update = (apply:(state:State)=>State, event?:Omit<Audit,'id'|'date'|'actor'>)=>void
type Session = {role:Role; invited?:boolean}
const Ctx=createContext<{state:State; update:Update; role:Role|null; signIn:(role:Role,invited?:boolean)=>void; signOut:()=>void; dark:boolean; toggleTheme:()=>void} | null>(null)
export function RootStore({children}:{children:ReactNode}) {
  const [state,setState]=useState(repository.read)
  const [session,setSession]=useState<Session|null>(()=>{try{return JSON.parse(localStorage.getItem('ojt-session')||'null')}catch{return null}})
  const [dark,setDark]=useState(()=>localStorage.getItem('ojt-theme')==='dark')
  document.documentElement.classList.toggle('dark',dark)
  const role=session?.invited && state.invitation?.status!=='Accepted'?null:session?.role??null
  const update:Update=(apply,event)=>{
    const next=apply(repository.read())
    if(event) {
      if(role!=='student') throw Error('This action is available to the student only.')
      next.audit=[{...event,id:crypto.randomUUID(),date:new Date().toISOString(),actor:state.profile.student},...next.audit]
    }
    repository.write(next)
    setState(next)
  }
  return <Ctx.Provider value={{state,update,role,dark,toggleTheme:()=>{localStorage.setItem('ojt-theme',dark?'light':'dark');setDark(!dark)},signIn:(role,invited)=>{const s={role,invited};localStorage.setItem('ojt-session',JSON.stringify(s));setSession(s)},signOut:()=>{localStorage.removeItem('ojt-session');setSession(null)}}}>{children}</Ctx.Provider>
}
export function useStore(){const v=useContext(Ctx);if(!v)throw Error('Missing store');return v}
