import { z } from 'zod'

export const sizes = ['S','M','L','XL'] as const
export type Size = typeof sizes[number]
export const collections = ['Menswear','Womenswear'] as const
export type Collection = typeof collections[number]
export const channels = ['PromptPay QR','Credit / Debit Card','Mobile Banking / E-Wallet','In-Store POS'] as const
export type Channel = typeof channels[number]
const label = z.string().trim().min(1).max(100)
const quantity = z.int().min(0).max(99999)
const inventorySchema = z.object({S:quantity,M:quantity,L:quantity,XL:quantity})
export type SizeInventory = z.infer<typeof inventorySchema>
const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,32}$/,'Use 2–32 letters, numbers, dashes or underscores.')
const price = z.int().min(1).max(9999999)
export const productSchema = z.object({
  sku:code, name:label, collection:z.enum(collections), price,
  sale: price.nullable(), image:z.string().max(1500000).regex(/^(?:\.?\/(?!\/)[\w./-]+|https:\/\/\S+|data:image\/(?:webp|jpeg|png);base64,[a-zA-Z0-9+/=]+)$/,'Choose a photo or use an HTTPS image URL.'),
  description:z.string().trim().min(1).max(1200), weight:z.int().min(1).max(3000),
  fabric:label, fit:label, trim:label, detail:label, hardware:label,
  stock:inventorySchema, threshold:quantity
}).refine(p=>p.sale===null||p.sale<p.price,'Sale price must be below retail.')
export const memberSchema = z.object({
  name:label,email:z.email().max(180).toLowerCase(),phone:z.string().trim().regex(/^(?:[+()\d .-]{7,22})?$/,'Enter a valid phone number.'),
  role:z.enum(['Member','Admin']),tier:z.enum(['Archive','VIP']),active:z.boolean()
})
export const promotionSchema = z.object({
  name:label,code:z.union([z.literal(''),code]),scope:label,
  type:z.enum(['Percent','Fixed']),value:price,active:z.boolean(),
  start:z.iso.datetime().or(z.literal('')),end:z.iso.datetime().or(z.literal(''))
}).refine(p=>p.type!=='Percent'||p.value<=100,'Percentage cannot exceed 100.')
.refine(p=>!p.end||!p.start||p.start<p.end,'End must follow start.')
export interface RecordKey {id:string; version:number}
export type Product = z.infer<typeof productSchema> & RecordKey
export type Member = z.infer<typeof memberSchema> & RecordKey
export type Promotion = z.infer<typeof promotionSchema> & RecordKey
export interface CartItem {productId:string; size: Size; qty:number}
export type Bag = {items:CartItem[]; voucher:string}
export type Line = CartItem & Pick<Product,'sku'|'name'|'price'> & {net:number}
export interface Discount {name:string;amount:number}
export interface Summary {lines:Line[];discounts:Discount[];subtotal:number;total:number;voucherValid:boolean}
export interface POSTransaction extends Summary {
  id:string; time:string; member:Pick<Member,'id'|'email'|'name'>; channel:Channel; reference:string; cash?:number; change?:number
}
export interface Snapshot {
  products:Product[];promotions:Promotion[];members:Member[];orders:POSTransaction[]
  me:Member|null;bag:Bag;revision:number; demo:boolean
}
export const blankBag=():Bag=>({items:[],voucher:''})
export const money=(n:number)=>'฿'+n.toLocaleString('en-US',{maximumFractionDigits:2,minimumFractionDigits:Number.isInteger(n)?0:2})
export const sum=(list:number[])=>Math.round(list.reduce((a,b)=>a+b,0)*100)/100
export const inWindow=(p:Promotion,time=Date.now())=>p.active&&(!p.start||Date.parse(p.start)<=time)&&(!p.end||Date.parse(p.end)>time)
export const applies=(p:Promotion,product:Product)=>[product.id,product.collection,'Storewide'].includes(p.scope)
export function quote(products:Product[],promos:Promotion[],bag:Bag,time=Date.now()):Summary {
  const discounts:Discount[]=[]
  const lines:Line[]=bag.items.flatMap(item=>{
    const p=products.find(product=>product.id===item.productId)
    return p?[{...item,name:p.name,sku:p.sku,price:p.price,net:(p.sale??p.price)*item.qty}]:[]
  })
  const subtotal=sum(lines.map(l=>l.price*l.qty))
  const sale=subtotal-sum(lines.map(l=>l.net))
  if(sale>0) discounts.push({name:'Sale markdown',amount:sale})
  let voucherValid=!bag.voucher
  // Automatic campaigns run in creation order. Fixed discounts apply once
  // per basket, allocated across eligible lines in integer satang.
  for(const promo of promos.filter(p=>inWindow(p,time)&&(!p.code||p.code===bag.voucher)).sort((a,b)=>Number(!!a.code)-Number(!!b.code))){
    const eligible=lines.filter(l=>l.net>0&&applies(promo,products.find(p=>p.id===l.productId)!))
    let base=Math.round(sum(eligible.map(l=>l.net))*100)
    if(!base)continue
    let remaining=promo.type==='Percent'?Math.round(base*promo.value/100):Math.min(base,promo.value*100)
    if(!remaining)continue
    if(promo.code)voucherValid=true
    discounts.push({name:promo.code||promo.name,amount:remaining/100})
    for(const line of eligible){
      const before=Math.round(line.net*100)
      const share=before===base?remaining:Math.round(remaining*(before/base))
      line.net=(before-share)/100
      base-=before
      remaining-=share
    }
  }
  return {lines,discounts,subtotal,total:sum(lines.map(l=>l.net)),voucherValid}
}
export function unit(p:Product,promos:Promotion[]) {
  return quote([p],promos,{items:[{productId:p.id,size:'S',qty:1}],voucher:''}).total
}
export const fingerprint=(s:Summary)=>JSON.stringify([s.lines.map(l=>[l.productId,l.size,l.qty,l.sku,l.name,l.price,l.net]),s.discounts.map(d=>[d.name,d.amount]),s.total])
