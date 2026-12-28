import {localPost,localState} from './local'
import {create} from 'zustand'
import {blankBag,type Snapshot,type Size,type Product} from './domain'

type Panel='bag'|'login'|'register'|'checkout'|'account'|'receipt'|'shop'|null
type Selection={productId:string;size:Size}
interface Shop extends Snapshot{
  panel:Panel; admin:boolean; pending?:Selection; receipt?:string; focusId?:string; message:string; loaded:boolean
  set:(data:Partial<Shop>)=>void
}
export const useShop=create<Shop>(set=>({
  products:[],orders:[],members:[],promotions:[],bag:blankBag(),me:null,revision:0,demo:false,
  admin:false,panel:null,message:'',loaded:false,set
}))
export const state=useShop.getState
export const set=useShop.setState
let timer=0
export function toast(message:string){
  set({message})
  clearTimeout(timer)
  timer=window.setTimeout(()=>set({message:''}),3200)
}
function sync(data:Snapshot){
  const current=state()
  if(data.revision<current.revision)return
  const lost=!!current.me&&data.me?.id!==current.me.id
  set({...data,loaded:true,...lost&&{panel:null,pending:undefined},...data.me?.role!=='Admin'&&{admin:false}})
}

export function listen(){
  const refresh=()=>sync(localState())
  refresh()
  window.addEventListener('storage',refresh)
  const ticker=setInterval(()=>set({promotions:[...state().promotions]}),5000)
  return ()=>{window.removeEventListener('storage',refresh);clearInterval(ticker)}
}
export async function post(action:string,body:object={}):Promise<{receiptId?:string}|null>{
  try{
    const result=await localPost(action,{...body,actor:state().me?.id})
    sync(result.state)
    return result
  }catch(error){
    toast(error instanceof Error?error.message:'Could not update demo')
    sync(localState())
    return null
  }
}
export function quick(p:Product){set({focusId:p.id,panel:'shop'})}
export async function add(selection:Selection){
  if(!state().me){
    set({panel:'login',pending:selection})
    toast('Selection saved · Sign in to add to bag')
    return
  }
  if(await post('bag',{...selection,delta:1})){
    set({panel:'bag',pending:undefined})
    toast('Added to bag')
  }
}
export function close(){set({panel:null,pending:undefined})}
