import {z} from 'zod'
import {products,promotions} from './seed.ts'
import {memberSchema,blankBag} from './domain.ts'
import {type State,member,ensure,uid,Problem,snapshot,transact} from './transactions.ts'

// Keep existing demo inventories and receipts. Active profiles are scoped to the tab.
export const key='void-archive-demo:v1:'+location.pathname.replace(/index\.html$/,'')
const sessionKey=key+':profile'
let active:string|undefined
const initial:State={revision:1,products,promotions,orders:[],users:[
  {id:'M-00001',version:1,name:'Archive Admin',email:'admin@example.invalid',phone:'',active:true,tier:'VIP',role:'Admin',bag:blankBag()},
  {id:'M-00002',version:1,name:'Archive Member',email:'member@example.invalid',phone:'',active:true,tier:'Archive',role:'Member',bag:blankBag()}
]}
let fallback:string|undefined
function read():State{
  try{active=sessionStorage.getItem(sessionKey)??active}catch{}
  try{
    const data=localStorage.getItem(key)
    if(data){
      const s=JSON.parse(data)
      if(!s||!['products','promotions','users','orders'].every(k=>Array.isArray(s[k])))throw new Problem('Invalid demo data.')
      if(active===undefined&&s.active){
        active=s.active
        try{sessionStorage.setItem(sessionKey,s.active)}catch{}
      }
      delete s.active
      return s
    }
  }catch(err){if(err instanceof Problem||err instanceof SyntaxError)throw new Problem('Could not read saved demo data. Check browser storage.')}
  return fallback?JSON.parse(fallback):structuredClone(initial)
}
function save(s:State){
  const value=JSON.stringify(s)
  try{localStorage.setItem(key,value)}
  catch(err){
    if(err instanceof DOMException&&err.name==='QuotaExceededError')throw new Problem('Local storage is full. Try a smaller image.')
    fallback=value
  }
}
const user=(s:State)=>s.users.find(u=>u.active&&u.id===active)
export function localState(){
  const s=read()
  return snapshot(s,user(s))
}
export function profiles(){return read().users.filter(u=>u.active).map(member)}
function mutate(action:string,b:Record<string,unknown>){
    const s=read()
    let me=user(s)
    let receiptId:string|undefined
    if(action==='login'||action==='register'){
      if(action==='register'){
        const id='M-'+uid()
        const details=memberSchema.parse({name:b.name,phone:'',email:id+'@example.invalid',role:'Member',active:true,tier:'Archive'})
        me={...details,version:1,id,bag:blankBag()}
        s.users.push(me)
      }else{
        me=s.users.find(u=>u.id===b.id&&u.active)
        ensure(me,'Select an active demo profile.')
      }
    }else if(action==='logout'){
      me=undefined
    }else{
      ensure(me,'Session changed. Sign in again.')
      receiptId=transact(s,me,action,b)
    }
    if(!['login','logout'].includes(action)){
      s.revision++
      save(s)
    }
    active=me?.id
    try{sessionStorage.setItem(sessionKey,active??'')}catch{}
    return {state:snapshot(s,me),receiptId}
}
export async function localPost(action:string,b:Record<string,unknown>){
  const run=()=>mutate(action,b)
  try{return navigator.locks?await navigator.locks.request(key,run):run()}
  catch(err){
    if(err instanceof z.ZodError)throw new Error(err.issues[0].message)
    throw err
  }
}
