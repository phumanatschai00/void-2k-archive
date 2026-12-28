import {test} from 'node:test'
import assert from 'node:assert/strict'
import {quote,fingerprint,blankBag,channels} from '../src/domain.ts'
import {products,promotions} from '../src/seed.ts'
import {snapshot,transact} from '../src/transactions.ts'

function fixture(){
  const member={id:'m',name:'Sample',active:true,role:'Member',bag:blankBag(),email:'member@example.invalid'}
  const staff={...member,id:'admin',role:'Admin',bag:blankBag()}
  const s={...structuredClone({products,promotions}),revision:1,orders:[],users:[member,staff]}
  const act=(action,fields={})=>transact(s,member,action,{actor:member.id,...fields})
  const price=()=>quote(s.products,s.promotions,member.bag)
  const add=(size='M',productId='obsidian')=>act('bag',{size,productId,delta:1})
  const payment=()=>({confirmed:true,channel:channels[0],reference:'TEST',quote:fingerprint(price())})
  return {s,member,staff,act,price,add,payment}
}

test('auto markdown then voucher, checkout exactly once and retain receipt prices',()=>{
  const {s,member,act,price,add,payment}=fixture()
  add()
  act('voucher',{code:' void10 '})
  assert.equal(price().total,3304.8)
  const charge=payment()
  act('checkout',charge)
  assert.equal(s.products[1].stock.M,9)
  assert.deepEqual(member.bag,blankBag())
  assert.throws(()=>act('checkout',charge),/changed/)
  s.products[1].price=1000
  assert.equal(s.orders[0].total,3304.8)
  assert.equal(s.orders.length,1)
})
test('sale and fixed campaign apply once per eligible basket within the validity window',()=>{
  const {s,member,add}=fixture()
  s.products[0].sale=4000
  add('M','ash');add('M','ash');add()
  const d={...s.promotions[0],type:'Fixed',scope:'Menswear',value:501,start:'2026-01-01T00:00:00Z',end:'2026-01-02T00:00:00Z'}
  const at=t=>quote(s.products,[d],member.bag,Date.parse(t))
  assert.equal(at(d.start).total,12089)
  assert.equal(at(d.end).total,12590)
})
test('a changed price or stock on one line prevents every deduction',()=>{
  const {s,act,add,payment}=fixture()
  add('S','ash');add('XL')
  const charge=payment()
  s.products[0].price++
  assert.throws(()=>act('checkout',charge),/changed/)
  s.products[1].stock.XL=0
  assert.throws(()=>act('checkout',payment()),/available/)
  assert.equal(s.products[0].stock.S,4)
  assert.equal(s.orders.length,0)
})
test('merge variants only if the destination can hold every unit',()=>{
  const {act,add,member}=fixture()
  add('M');add('XL')
  const input={productId:'obsidian',qty:1}
  assert.throws(()=>act('resize',{...input,size:'M',target:'XL'}),/stock/)
  assert.equal(member.bag.items.length,2)
  act('resize',{...input,size:'XL',target:'M'})
  assert.deepEqual(member.bag.items,[{productId:'obsidian',size:'M',qty:2}])
})
test('insufficient or fractional-satang cash cannot issue a receipt',()=>{
  const {act,add,payment,s}=fixture()
  add('S','ash')
  const charge={...payment(),channel:channels[3],reference:'Cash'}
  for(const cash of [0,3991.99,4000.001])assert.throws(()=>act('checkout',{...charge,cash}))
  act('checkout',{...charge,cash:4000})
  assert.equal(s.orders[0].change,8)
})
test('role, suspension, stale admin edits, receipt access and hidden vouchers',()=>{
  const {s,member,staff,act,add,payment}=fixture()
  assert.throws(()=>act('admin'),/Administrator/)
  assert.equal(snapshot(s).promotions.length,1)
  add();act('checkout',payment())
  assert.deepEqual(snapshot(s).orders,[])
  assert.deepEqual(snapshot(s,{...member,id:'other'}).orders,[])
  assert.equal(snapshot(s,staff).orders.length,1)
  assert.throws(()=>transact(s,staff,'admin',{actor:staff.id,kind:'product',id:'obsidian',version:1,remove:true}),/changed/)
  member.active=false
  assert.throws(()=>add(),/Session/)
})
