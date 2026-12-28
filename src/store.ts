import {key,localPost,localState} from './local'
import {create} from 'zustand'
import {blankBag,sizes,type Snapshot,type Size,type Product} from './domain'

export const cloud=!!(import.meta.env.VITE_SUPABASE_URL||import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
const remote=cloud?import('./remote'):null
type Panel='bag'|'login'|'register'|'recover'|'password'|'checkout'|'account'|'receipt'|'shop'|null
type Selection={productId:string;size:Size}
interface Shop extends Snapshot{
  panel:Panel; admin:boolean; pending?:Selection; receipt?:string; focusId?:string; message:string; loaded:boolean
  adminLogin?:boolean; problem?:string
}
export const useShop=create<Shop>(()=>({
  products:[],orders:[],members:[],promotions:[],bag:blankBag(),me:null,revision:0,demo:!cloud,
  admin:false,panel:null,message:'',loaded:false
}))
export const state=useShop.getState
export const set=useShop.setState
let timer=0,expiry=0,serial=0
export function toast(message:string){
  set({message})
  clearTimeout(timer)
  timer=window.setTimeout(()=>set({message:''}),3600)
}
function schedule(){
  clearTimeout(expiry)
  const now=Date.now()
  const dates=state().promotions.filter(p=>p.active).flatMap(p=>[Date.parse(p.start),Date.parse(p.end)]).filter(t=>t>now)
  if(dates.length)expiry=window.setTimeout(()=>{
    set({promotions:[...state().promotions]})
    schedule()
  },Math.min(2147483647,Math.min(...dates)-now+10))
}
function sync(data:Snapshot){
  const current=state()
  if(cloud&&data.revision<current.revision)return
  const lost=!!current.me&&data.me?.id!==current.me.id
  set({...data,loaded:true,problem:undefined,...lost&&{panel:null,pending:undefined},...data.me?.role!=='Admin'&&{admin:false}})
  schedule()
  if(cloud&&data.me&&!current.me){
    try{
      const saved=localStorage.getItem('void-selection')
      if(!saved)return
      const item=JSON.parse(saved)
      if(item.email!==data.me.email)return
      localStorage.removeItem('void-selection')
      if(item.expires>Date.now()&&sizes.includes(item.size)&&data.products.some(p=>p.id===item.productId)){
        set({pending:undefined,panel:'bag'})
        void add({size:item.size,productId:item.productId})
      }
    }catch{}
  }
}
export async function refresh(){
  const ticket=++serial
  try{
    const data=remote?(await (await remote).request('read')).state:localState()
    if(ticket===serial)sync(data)
  }catch(err){
    if(ticket!==serial)return
    const message=err instanceof Error?err.message:'Store unavailable.'
    if(!state().loaded)set({problem:message})
    else if(!state().problem){set({problem:message});toast(message)}
  }
}
function clearSession(){
  serial++
  set({me:null,admin:false,bag:blankBag(),orders:[],members:[],panel:null,receipt:undefined,pending:undefined,
    promotions:state().promotions.filter(p=>!p.code)})
}
export function listen(){
  let off:(()=>void)|undefined
  const storage=(event:StorageEvent)=>{if(event.key===key||event.key===null)void refresh()}
  const visible=()=>{if(!document.hidden)void refresh()}
  if(remote){
    remote.then(api=>{off=api.subscribe(visible,()=>set({panel:'password'}),clearSession)}).catch(()=>{})
  }else window.addEventListener('storage',storage)
  void refresh()
  // Resync on resume and during a temporary Realtime outage.
  const check=remote?window.setInterval(visible,90000):0
  document.addEventListener('visibilitychange',visible)
  return ()=>{off?.();window.removeEventListener('storage',storage);document.removeEventListener('visibilitychange',visible);clearTimeout(expiry);clearInterval(check)}
}
export async function post(action:string,body:object={}):Promise<{receiptId?:string;checkEmail?:boolean}|null>{
  try{
    const payload={...body,actor:state().me?.id}
    const result=remote?await (await remote).remotePost(action,payload):await localPost(action,payload)
    serial++
    sync(result.state)
    return result
  }catch(error){
    toast(error instanceof Error?error.message:'Could not update the store')
    await refresh()
    return null
  }
}
export function quick(p:Product){set({focusId:p.id,panel:'shop'})}
export async function add(selection:Selection){
  if(!state().me){
    set({panel:'login',pending:selection,adminLogin:false})
    toast('Selection saved · Sign in to add to bag')
    return
  }
  if(await post('bag',{...selection,delta:1})){
    set({panel:'bag',pending:undefined})
    toast('Added to bag')
  }
}
export function close(){set({panel:null,pending:undefined,adminLogin:false})}
