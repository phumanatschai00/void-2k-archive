import {profiles} from './local'
import {useState,type FormEvent} from 'react'
import {ArrowRight,ArrowUpRight,ChevronRight,Minus,Plus,Printer,ShoppingBag,Trash2} from 'lucide-react'
import {QRCodeSVG} from 'qrcode.react'
import {add,close,post,set,state,toast,useShop} from './store'
import {channels,fingerprint,money,quote,type Channel,type POSTransaction,type Summary} from './domain'
import {CTA,Drawer,QuickView,Switch,Confirm} from './ui'
import {jump} from './Storefront'

const date=(value:string)=>new Date(value).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})
function Auth({register}:{register:boolean}){
  const [busy,wait]=useState(false)
  const {pending,products}=useShop()
  const selected=products.find(p=>p.id===pending?.productId)
  const submit=async(e:FormEvent<HTMLFormElement>)=>{
    e.preventDefault()
    wait(true)
    const form=Object.fromEntries(new FormData(e.currentTarget))
    if(await post(register?'register':'login',form)){
      if(pending){
        set({panel:'bag',pending:undefined})
        await add(pending)
      }else{
        toast(register?'Membership created':'Signed in')
        set({panel:'account'})
      }
    }
    wait(false)
  }
  return <form className="stack" onSubmit={submit}>

    <p className="copy">Explore the fictional store with a demo profile. Orders and inventory changes stay in this browser. Use fictional details only.</p>
    {selected&&<div className="mini"><img src={selected.image} alt=""/><div><b>{selected.name}</b><span className="micro">{selected.sku} / {pending?.size}</span></div></div>}
    <Switch options={['Sign in','Register']} selected={register?'Register':'Sign in'} change={v=>set({panel:v==='Register'?'register':'login'})} label="Demo profiles"/>
    {register?<label>Demo nickname<input name="name" autoComplete="off" maxLength={50} required placeholder="Choose an alias"/></label>:<label>Choose demo profile<select name="id" defaultValue="M-00002">{profiles().map(u=><option key={u.id} value={u.id}>{u.name} · {u.role}</option>)}</select></label>}
    <CTA disabled={busy}>{register?'Create demo profile':'Continue'} <ArrowRight/></CTA>
  </form>
}
function Account(){
  const {me,orders}=useShop()
  if(!me)return null
  const history=orders.filter(o=>o.member.id===me.id)
  return <div className="stack">
    <div><span className="micro muted">{me.id} / Active {me.tier} {me.role}</span>
    <h3>{me.name}</h3><p className="copy">{me.email}<br/>{me.phone}</p></div>
    {me.role==='Admin'&&<CTA onClick={()=>{close();set({admin:true})}}>Admin POS <ArrowUpRight/></CTA>}
    <div><p className="micro muted mb-4">POS order history ({history.length})</p>
      {history.map(o=><button key={o.id} className="order" onClick={()=>openReceipt(o.id)}><span>{o.id}<small>{date(o.time)}</small></span>{money(o.total)}<ChevronRight size={16}/></button>)}
      {!history.length&&<p className="copy">Your digital receipts will appear here.</p>}</div>
    <button className="text-link self-start" onClick={async()=>{if(await post('logout')){close();toast('Signed out')}}}>Sign out</button>
  </div>
}
function Totals({data}:{data:Summary}){
  return <dl className="totals">
    <div><dt>Subtotal</dt><dd>{money(data.subtotal)}</dd></div>
    {data.discounts.map((d,i)=><div key={i}><dt>{d.name}</dt><dd>− {money(d.amount)}</dd></div>)}
    <div><dt>Net payable</dt><dd>{money(data.total)}</dd></div>
  </dl>
}
function Bag(){
  const {bag,me,products,promotions}=useShop()
  const [code,enter]=useState('')
  const [busy,wait]=useState(false)
  const summary=quote(products,promotions,bag)
  const valid=bag.items.every(i=>products.find(p=>p.id===i.productId)!.stock[i.size]>=i.qty)
  async function redeem(code:string){
    wait(true)
    if(await post('voucher',{code})){enter('');toast(code?'Voucher applied':'Voucher removed')}
    wait(false)
  }
  if(!bag.items.length)return <div className="stack empty">
    <ShoppingBag size={38}/><h3>Your bag is empty</h3><p className="copy">{me?'Explore the collection to add a piece.':'Browse freely. Membership is required for purchases.'}</p>
    <CTA onClick={()=>{close();set({admin:false});requestAnimationFrame(()=>jump('collection'))}}>Shop collection <ArrowRight/></CTA>
    {!me&&<button className="text-link" onClick={()=>set({panel:'login'})}>Sign in to checkout</button>}
  </div>
  return <div className="stack">
    {summary.lines.map(item=>{
      const p=products.find(p=>p.id===item.productId)!
      const left=p.stock[item.size]
      const adjust=async(delta:number)=>{
        wait(true)
        if(await post('bag',{productId:p.id,size:item.size,delta})&&delta===-item.qty)toast('Item removed')
        wait(false)
      }
      return <div className="cart-item" key={p.id+item.size}>
        <img src={p.image} alt=""/>
        <div><b>{p.name}</b>
          <p className="micro muted">{p.sku} · Size {item.size} · {left} left</p>
          <div className="row mt-4"><div className="stepper">
            <button aria-label="Decrease" disabled={busy||item.qty===1} onClick={()=>adjust(-1)}><Minus/></button>{item.qty}
            <button aria-label="Increase" disabled={busy||item.qty>=left} onClick={()=>adjust(1)}><Plus/></button>
          </div><span className="mono">{money(item.price*item.qty)}</span>
          <button aria-label="Remove from bag" disabled={busy} onClick={()=>adjust(-item.qty)}><Trash2 size={16}/></button></div>
        </div>
      </div>
    })}
    <form className="voucher" onSubmit={e=>{e.preventDefault();redeem(bag.voucher?'':code.trim())}}>
      <input placeholder="Voucher code" aria-label="Voucher code" value={bag.voucher||code} readOnly={!!bag.voucher} onChange={e=>enter(e.target.value.toUpperCase())} maxLength={32}/>
      <button disabled={busy||!(bag.voucher||code.trim())}>{bag.voucher?'Remove':'Apply'}</button>
    </form>
    {!summary.voucherValid&&<p className="copy">Voucher expired. Remove it to continue.</p>}
    {!valid&&<p className="copy">Stock has changed. Reduce the quantity or remove the unavailable piece.</p>}
    <Totals data={summary}/>
    <CTA disabled={busy||!valid||!summary.voucherValid} onClick={()=>set({panel:me?'checkout':'login'})}>Checkout <ArrowRight/></CTA>
    <button className="micro" onClick={close}>Continue shopping</button>
  </div>
}
function Lines({summary}:{summary:Summary}){
  return <div>{summary.lines.map(l=><div className="bill-line" key={l.productId+l.size}><div>{l.name}<p className="micro muted">{l.sku} / {l.size} × {l.qty}</p></div><span>{money(l.qty*l.price)}</span></div>)}</div>
}
function Payment({summary}:{summary:Summary}){
  const [channel,select]=useState<Channel>(channels[0])
  const [busy,wait]=useState(false)
  const [verified,verify]=useState(false)
  const number='4242'
  const [ref]=useState('DEMO-TRANSFER'),[tender,choose]=useState('Cash'),[cash,amount]=useState('')
  const [qr]=useState(()=>Math.random().toString(36).slice(2,10).toUpperCase())
  const [pos,confirm]=useState(false)
  const type=channels.indexOf(channel)
  const submit=async(e:FormEvent)=>{
    e.preventDefault()
    if(type===0&&!verified)return toast('Verify the demo QR payment first.')
    if(type===2&&!/^[a-zA-Z0-9_-]{6,40}$/.test(ref.trim()))return toast('Enter a valid transfer reference.')
    if(type===3&&(!pos||(tender==='Cash'&&Number(cash)<summary.total)))return toast('Confirm full payment received.')
    wait(true)
    const result=await post('checkout',{confirmed:true,quote:fingerprint(summary),channel,reference:[qr,'•••• '+number.slice(-4),ref,tender][type]})
    if(result?.receiptId){openReceipt(result.receiptId);toast('Order confirmed')}
    else set({panel:state().me?'bag':'login'})
    wait(false)
  }
  return <form className="stack" onSubmit={submit}>
    <div><p className="micro muted mb-3">Payment channel</p>
      <div className="pay-options">{channels.map(c=><button key={c} type="button" aria-pressed={channel===c} onClick={()=>select(c)}>{c}</button>)}</div>
    </div>
    <p className="demo">Demo checkout · No funds will be transferred. Use test details only.</p>
    {type===0&&<div className="qr"><QRCodeSVG size={154} level="M" marginSize={3} value={'VOID-DEMO|PROMPTPAY|'+qr+'|THB|'+summary.total.toFixed(2)}/>
      <p className="micro muted">PromptPay demo · {qr} · {money(summary.total)}</p>
      {verified?<Confirm>Demo payment verified</Confirm>:<button className="text-link" type="button" onClick={()=>verify(true)}>Verify demo payment</button>}</div>}

    {type===1&&<p className="copy">Simulated test card · •••• 4242</p>}
    {type===2&&<><p className="copy">Test reference · {ref}</p>
      <label className="check"><input type="checkbox" required/>I confirm the demo transfer</label></>}
    {type===3&&<><Switch options={['Cash','Terminal']} label="Tender" selected={tender} change={v=>{choose(v);confirm(false)}}/>
      {tender==='Cash'&&<><label>Cash received (THB)<input type="number" step=".01" min={summary.total} required value={cash} onChange={e=>{amount(e.target.value);confirm(false)}}/></label>
      <p className="micro">Change due &nbsp; {money(Math.max(0,Number(cash)-summary.total))}</p></>}
      <label className="check"><input type="checkbox" required checked={pos} onChange={e=>confirm(e.target.checked)}/>{tender} payment received</label></>}
    <CTA disabled={busy||(type===0&&!verified)}>Confirm order <span>{money(summary.total)}</span></CTA>
  </form>
}
function Checkout(){
  const {products,promotions,bag}=useShop()
  const summary=quote(products,promotions,bag)
  const valid=summary.voucherValid&&bag.items.length>0&&bag.items.every(i=>products.find(p=>p.id===i.productId)!.stock[i.size]>=i.qty)
  return <div className="stack">
    <button className="micro muted self-start" onClick={()=>set({panel:'bag'})}>← Back to bag</button>
    <Lines summary={summary}/><Totals data={summary}/>
    {valid?<Payment key={fingerprint(summary)} summary={summary}/>:<p>Availability changed. Review your bag before checking out.</p>}
  </div>
}
export function openReceipt(id:string){set({panel:'receipt',receipt:id})}
function Receipt({order:o}:{order:POSTransaction}){
  return <div className="receipt stack">
    <div className="text-center"><img className="w-14 mx-auto" src="./mark.svg" alt=""/><h3>VOID // 2K Archive</h3><p className="micro">Demo sale · Confirmed</p></div>
    <div className="row micro"><b>{o.id}</b>{date(o.time)}</div>
    <div className="copy">{o.member.name} · {o.member.id}<br/>{o.member.email}</div>
    <Lines summary={o}/><Totals data={o}/>
    <div className="micro">Paid via {o.channel}<p className="muted mt-2">{o.reference}</p></div>
    <CTA onClick={()=>window.print()}>Print receipt <Printer/></CTA>
    <button className="micro" onClick={close}>Done</button>
  </div>
}
export function Commerce(){
  const {panel,orders,receipt,products,focusId}=useShop()
  if(!panel)return null
  const p=products.find(p=>p.id===focusId)
  const order=orders.find(o=>o.id===receipt)
  const titles={shop:'Quick shop',account:'Member profile',login:'Demo access',register:'Join the archive',bag:'Shopping bag',checkout:'Checkout',receipt:'Digital receipt'}
  return <Drawer key={panel} title={titles[panel]} onClose={close} center={panel==='login'||panel==='register'}>
    {panel==='shop'&&(p?<QuickView p={p}/>:<p>Piece unavailable.</p>)}
    {panel==='account'&&<Account/>}
    {(panel==='login'||panel==='register')&&<Auth register={panel==='register'}/>}
    {panel==='bag'&&<Bag/>}
    {panel==='checkout'&&<Checkout/>}
    {panel==='receipt'&&order&&<Receipt order={order}/>}
  </Drawer>
}