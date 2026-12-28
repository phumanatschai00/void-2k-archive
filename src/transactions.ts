import {z} from 'zod'
import {memberSchema,productSchema,promotionSchema,blankBag,sizes,channels,quote,collections,fingerprint,type Member,type Product,type Bag,type POSTransaction,type Promotion,type Snapshot} from './domain.ts'

export type User=Member & {bag:Bag}
export type State={products:Product[];promotions:Promotion[];users:User[];revision:number;orders:POSTransaction[]}
export function member({bag,...info}:User):Member{return info}
export const uid=()=>crypto.randomUUID().replaceAll('-','').slice(0,16).toUpperCase()
export class Problem extends Error{}
export function ensure(test:unknown,message:string):asserts test {if(!test)throw new Problem(message)}
export function snapshot(s:State,me?:User,demo=true):Snapshot{
  const admin=me?.role==='Admin'
  return {products:s.products,promotions:s.promotions.filter(p=>admin||!p.code||me?.bag.voucher===p.code),
    me:me?member(me):null, members:admin?s.users.map(member):[], orders:me?s.orders.filter(o=>admin||o.member.id===me.id):[],
    bag:me?.bag||blankBag(),revision:s.revision,demo}
}
function validateBag(bag:Bag,s:State){
  for(const item of bag.items){
    const p=s.products.find(p=>p.id===item.productId)
    ensure(p,'A product is no longer available.')
    ensure(p.stock[item.size]>=item.qty,p.name+' · '+item.size+' — '+p.stock[item.size]+' available.')
  }
}
function editStore(s:State,me:User,body:Record<string,unknown>){
  const {kind,data,id,version,remove}=body
  const table=kind==='member'?s.users:kind==='product'?s.products:kind==='promotion'?s.promotions:null
  ensure(table,'Unknown record.')
  const current=table.find(r=>r.id===id)
  if(id)ensure(current&&version===current.version,'This record changed. Reopen it to see the latest values.')
  const meta={id:current?.id||((kind==='member'?'M-':'')+uid()),version:(current?.version||0)+1}
  if(kind==='member')ensure(id!==me.id,'You cannot modify your own administrator account.')
  if(remove){
    ensure(current,'Record not found.')
    table.splice(table.findIndex(r=>r.id===id),1)
    if(kind==='product'){
      for(const u of s.users)u.bag.items=u.bag.items.filter(i=>i.productId!==id)
      s.promotions=s.promotions.filter(p=>p.scope!==id)
    }
  }else if(kind==='product'){
    const p=productSchema.parse(data)
    ensure(!s.products.some(item=>item.id!==id&&item.sku===p.sku),'SKU is already in use.')
    if(current)Object.assign(current,p,meta)
    else s.products.push({...p,...meta})
  }else if(kind==='promotion'){
    const promo=promotionSchema.parse(data)
    ensure(['Storewide',...collections,...s.products.map(p=>p.id)].includes(promo.scope),'Choose a valid scope.')
    ensure(!promo.code||!s.promotions.some(p=>p.code===promo.code&&p.id!==id),'Voucher code is already in use.')
    if(current)Object.assign(current,promo,meta)
    else s.promotions.push({...promo,...meta})
  }else{
    const info=memberSchema.parse(data)
    ensure(!s.users.some(u=>u.email===info.email&&u.id!==id),'Email is already registered.')
    if(current){
      Object.assign(current,info,meta)
    }else s.users.push({...info,...meta,bag:blankBag()})
  }
  for(const u of s.users){
    if(u.bag.voucher&&!quote(s.products,s.promotions,u.bag).voucherValid)u.bag.voucher=''
  }
}


// The caller supplies a fresh transaction snapshot. Publish only after validation succeeds.
export function transact(s:State,me:User,action:string,b:Record<string,unknown>){
      ensure(me.active&&me.id===b.actor,'Session changed. Sign in again.')
      let receiptId:string|undefined
      if(action==='admin'){
        ensure(me.role==='Admin','Administrator access required.')
        editStore(s,me,b)
      }else if(action==='bag'){
        const size=z.enum(sizes).parse(b.size)
        const delta=z.int().min(-99999).max(1).parse(b.delta)
        const p=s.products.find(p=>p.id===b.productId)
        ensure(p,'Product unavailable.')
        const item=me.bag.items.find(i=>i.productId===p.id&&i.size===size)
        const qty=(item?.qty??0)+delta
        ensure(qty>=0,'Bag changed. Check your quantities.')
        if(delta>0)ensure(qty<=p.stock[size],'Only '+p.stock[size]+' available in size '+size+'.')
        if(!qty)me.bag.items=me.bag.items.filter(i=>i!==item)
        else if(item)item.qty=qty
        else me.bag.items.push({productId:p.id,size,qty})
        if(!quote(s.products,s.promotions,me.bag).voucherValid)me.bag.voucher=''
      }else if(action==='resize'){
        const from=z.enum(sizes).parse(b.size)
        const to=z.enum(sizes).parse(b.target)
        const p=s.products.find(p=>p.id===b.productId)
        ensure(p,'Product unavailable.')
        const item=me.bag.items.find(i=>i.productId===p.id&&i.size===from)
        const existing=me.bag.items.find(i=>i.productId===p.id&&i.size===to)
        ensure(item&&item.qty===b.qty&&from!==to,'Bag changed. Check your quantities.')
        ensure(item.qty+(existing?.qty??0)<=p.stock[to],'Not enough stock in size '+to+'.')
        if(existing){
          existing.qty+=item.qty
          me.bag.items=me.bag.items.filter(i=>i!==item)
        }else item.size=to
      }else if(action==='voucher'){
        me.bag.voucher=z.string().trim().max(32).toUpperCase().parse(b.code)
        ensure(quote(s.products,s.promotions,me.bag).voucherValid,'Invalid, expired or ineligible voucher.')
      }else if(action==='checkout'){
        const summary=quote(s.products,s.promotions,me.bag)
        const channel=z.enum(channels).parse(b.channel)
        const reference=z.string().trim().min(1).max(60).parse(b.reference)
        ensure(b.confirmed===true,'Confirm your payment method.')
        if(channel===channels[2])ensure(/^[a-zA-Z0-9_-]{6,40}$/.test(reference),'Enter a valid transfer reference.')
        if(channel===channels[3])ensure(reference==='Terminal'||reference==='Cash','Select tender.')
        ensure(me.bag.items.length&&summary.voucherValid&&b.quote===fingerprint(summary),'Your bag or price changed. Review your order.')
        const cash=channel===channels[3]&&reference==='Cash'?z.number().min(summary.total).max(1e12).parse(b.cash):undefined
        if(cash!==undefined)ensure(Math.round(cash*100)/100===cash,'Enter a cash amount with up to two decimals.')
        validateBag(me.bag,s)
        for(const item of me.bag.items){
          const p=s.products.find(p=>p.id===item.productId)!
          p.stock[item.size]-=item.qty
          p.version++
        }
        receiptId='VD-'+uid()
        const {id,name,email}=me
        s.orders.unshift({...summary,id:receiptId,time:new Date().toISOString(),member:{id,name,email},channel,reference,...cash!==undefined&&{cash,change:Math.round((cash-summary.total)*100)/100}})
        me.bag=blankBag()
      }else throw new Problem('Unknown action.')

      return receiptId
}
