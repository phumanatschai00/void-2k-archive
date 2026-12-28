import {createClient} from '@supabase/supabase-js'
import type {Snapshot} from './domain'

const url=import.meta.env.VITE_SUPABASE_URL
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const client=createClient(url,key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}})
const redirect=location.origin+location.pathname
type Result={state:Snapshot;receiptId?:string;checkEmail?:boolean}
export async function request(action:string,body:Record<string,unknown>={}):Promise<Result>{
  const {data:{session}}=await client.auth.getSession()
  const response=await fetch(url+'/functions/v1/store',{
    method:'POST',headers:{apikey:key,'Content-Type':'application/json',
      ...session&&{Authorization:'Bearer '+session.access_token}},
    body:JSON.stringify({action,body}),signal:AbortSignal.timeout(18000)
  })
  const result=await response.json()
  if(!response.ok){
    if([401,403].includes(response.status)&&session)await client.auth.signOut({scope:'local'})
    throw new Error(result.error||'Could not reach the store.')
  }
  return result
}

export async function remotePost(action:string,b:Record<string,unknown>):Promise<Result>{
  const email=String(b.email||'').trim().toLowerCase()
  const password=String(b.password||'')
  if(action==='login'||action==='register'){
    const auth=action==='login'?await client.auth.signInWithPassword({email,password}):
      await client.auth.signUp({email,password,options:{emailRedirectTo:redirect,data:{name:String(b.name).trim()}}})
    if(auth.error){
      if(auth.error.code==='email_address_not_authorized')throw new Error('Email delivery is limited to the Supabase team until SMTP is connected.')
      throw new Error(auth.error.message)
    }
    const result=await request('read')
    return {...result,checkEmail:!auth.data.session}
  }
  if(action==='logout'){
    const {error}=await client.auth.signOut({scope:'local'})
    if(error)throw new Error(error.message)
    return request('read')
  }
  if(action==='recover'){
    const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:redirect})
    if(error)throw new Error(error.message)
    return {...await request('read'),checkEmail:true}
  }
  if(action==='password'){
    const {error}=await client.auth.updateUser({password})
    if(error)throw new Error(error.message)
    return request('read')
  }
  return request(action,b)
}

export function subscribe(refresh:()=>void,recover:()=>void,clear:()=>void){
  const {data:{subscription}}=client.auth.onAuthStateChange(event=>{
    if(event==='SIGNED_OUT')clear()
    if(event==='PASSWORD_RECOVERY')setTimeout(recover,0)
    if(event==='SIGNED_IN'||event==='SIGNED_OUT')setTimeout(refresh,0)
  })
  const feed=client.channel('archive_inventory').on('postgres_changes',
    {event:'UPDATE',schema:'public',table:'archive_revision'},refresh).subscribe(status=>{
      if(status==='SUBSCRIBED')refresh()
    })
  return ()=>{subscription.unsubscribe();void client.removeChannel(feed)}
}
