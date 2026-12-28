import {profiles} from './local'
import {useState,type FormEvent} from 'react'
import {ArrowRight,ArrowUpRight,ChevronRight,Minus,Plus,Printer,ShoppingBag,Trash2} from 'lucide-react'
import {QRCodeSVG} from 'qrcode.react'
import {add,cloud,close,post,set,state,toast,useShop} from './store'
import {channels,fingerprint,money,quote,sizes,type Channel,type POSTransaction,type Summary} from './domain'
import {CTA,Drawer,QuickView,Switch,Confirm} from './ui'
import {jump} from './Storefront'

const date=(value:string)=>new Date(value).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})
function Auth({register}:{register:boolean}){
  const [busy,wait]=useState(false)
  const {pending,products,adminLogin}=useShop()
  const [sent,mark]=useState(false)
  const accounts=cloud?[]:profiles()
  const preferred=accounts.find(u=>u.role===(adminLogin?'Admin':'Member'))
  const selected=products.find(p=>p.id===pending?.productId)
  const submit=async(e:FormEvent<HTMLFormElement>)=>{
    e.preventDefault()
    wait(true)
    const form=Object.fromEntries(new FormData(e.currentTarget))
    const response=await post(register?'register':'login',form)
    if(response?.checkEmail){
      mark(true)
      if(pending)try{localStorage.setItem('void-selection',JSON.stringify({...pending,email:String(form.email).trim().toLowerCase(),expires:Date.now()+3600000}))}catch{}
      set({pending:undefined})
    }else if(response){
      if(state().panel==='bag'){wait(false);return}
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

    {cloud?<p className="copy">Sign in to save your bag and access your receipts. Payments are simulated. <a className="underline underline-offset-4" href="https://phumanatschai00.github.io/void-2k-archive/" target="_blank" rel="noopener noreferrer">Try the demo without email ↗</a></p>:<p className="copy">Choose a demo profile. Orders and inventory changes stay in this browser. Use fictional details only. <a className="underline underline-offset-4" href="https://void-2k-archive.vercel.app/" target="_blank" rel="noopener noreferrer">Open the connected store ↗</a></p>}
    {selected&&<div className="mini"><img src={selected.image} alt=""/><div><b>{selected.name}</b><span className="micro">{selected.sku} / {pending?.size}</span></div></div>}
    <Switch options={['Sign in','Register']} selected={register?'Register':'Sign in'} change={v=>set({panel:v==='Register'?'register':'login'})} label="Account access"/>
    {sent?<><p role="status" className="copy">Check your email for a confirmation link. Once verified, return here to sign in.</p><button type="button" className="text-link self-start" onClick={()=>set({panel:'login'})}>Go to sign in</button></>:<>
    {cloud?<>{register&&<label>Display name<input autoComplete="nickname" name="name" required maxLength={60} pattern=".*\\S.*"/></label>}
      <label>Email<input type="email" autoComplete="email" name="email" required maxLength={180}/></label>
      <label>Password<input type="password" autoComplete={register?'new-password':'current-password'} name="password" required minLength={register?10:1} placeholder={register?'At least 10 characters':''}/></label>
    </>:<>
    {register?<label>Demo nickname<input name="name" autoComplete="off" maxLength={50} required placeholder="Choose an alias"/></label>:<label>Choose demo profile<select name="id" required defaultValue={preferred?.id??''}>{!preferred&&<option value="" disabled>Select profile</option>}{accounts.map(u=><option key={u.id} value={u.id}>{u.name} · {u.role}</option>)}</select></label>}
    </>}
    <CTA disabled={busy}>{register?(cloud?'Create account':'Create demo profile'):'Continue'} <ArrowRight/></CTA>
    {cloud&&!register&&<button type="button" className="text-link self-start" onClick={()=>set({panel:'recover'})}>Forgot password?</button>}
    </>}
  </form>
}
function Recovery({reset}:{reset:boolean}){
  const [busy,wait]=useState(false)
  const [sent,mark]=useState(false)
  if(sent)return <p role="status" className="copy">If the account exists, a password reset link will arrive in your inbox.</p>
  return <form className="stack" onSubmit={async e=>{
    e.preventDefault()
    wait(true)
    const ok=await post(reset?'password':'recover',Object.fromEntries(new FormData(e.currentTarget)))
    if(ok&&reset){toast('Password updated');set({panel:'account'})}
    else if(ok)mark(true)
    wait(false)
  }}>
    {reset?<label>New password<input required name="password" type="password" minLength={10} autoComplete="new-password"/></label>:<label>Email<input required name="email" type="email" autoComplete="email"/></label>}
    <CTA disabled={busy}>{reset?'Save password':'Send reset link'} <ArrowRight/></CTA>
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
    <div><dt>Retail subtotal</dt><dd>{money(data.subtotal)}</dd></div>
    {data.discounts.map((d,i)=><div key={i}><dt>{d.name}</dt><dd>− {money(d.amount)}</dd></div>)}
    <div><dt>Net payable</dt><dd>{money(data.total)}</dd></div>
  </dl>
}
function Bag(){
  const {bag,me,products,promotions}=useShop()
  const [code,enter]=useState('')
  const [busy,wait]=useState(false)
  const summary=quote(products,promotions,bag)
  const valid=bag.items.every(i=>products.find(p=>p.id===i.productId)?.stock[i.size]!>=i.qty)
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
          <p className="micro muted">{p.sku} · {left} left</p>
          <div className="cart-controls">
            <select aria-label={'Size for '+p.name} disabled={busy} value={item.size} onChange={async e=>{
              wait(true)
              if(await post('resize',{productId:p.id,size:item.size,qty:item.qty,target:e.target.value}))toast('Size updated')
              wait(false)
            }}>
              {sizes.map(s=>{
                const reserved=bag.items.find(i=>i.productId===p.id&&i.size===s)?.qty??0
                return <option key={s} disabled={s!==item.size&&p.stock[s]<item.qty+reserved}>{s}</option>
              })}
            </select>
          <div className="stepper">
            <button aria-label="Decrease" disabled={busy||item.qty===1} onClick={()=>adjust(-1)}><Minus/></button>{item.qty}
            <button aria-label="Increase" disabled={busy||item.qty>=left} onClick={()=>adjust(1)}><Plus/></button>
          </div>
          <button aria-label="Remove from bag" disabled={busy} onClick={()=>adjust(-item.qty)}><Trash2 size={16}/></button></div>
          <div className="line-price mono">{item.net<item.price*item.qty&&<del>{money(item.price*item.qty)}</del>} {money(item.net)}</div>
        </div>
      </div>
    })}
    <form className="voucher" onSubmit={e=>{e.preventDefault();redeem(bag.voucher?'':code.trim())}}>
      <input placeholder="Voucher code" aria-label="Voucher code" value={bag.voucher||code} readOnly={!!bag.voucher} onChange={e=>enter(e.target.value.toUpperCase())} maxLength={32}/>
      <button disabled={busy||!(bag.voucher||code.trim())}>{bag.voucher?'Remove':'Apply'}</button>
    </form>
    {!summary.voucherValid&&<p className="copy">Voucher no longer applies. Remove it to continue.</p>}
    {!valid&&<p className="copy">Stock has changed. Reduce the quantity or remove the unavailable piece.</p>}
    <Totals data={summary}/>
    <CTA disabled={busy||!valid||!summary.voucherValid} onClick={()=>set({panel:me?'checkout':'login'})}>Checkout <ArrowRight/></CTA>
    <button className="micro" onClick={close}>Continue shopping</button>
  </div>
}
function Lines({summary}:{summary:Summary}){
  return <div>{summary.lines.map(l=><div className="bill-line" key={l.productId+l.size}><div>{l.name}<p className="micro muted">{l.sku} / {l.size} × {l.qty}</p></div><span className="line-price">{l.net<l.qty*l.price&&<del>{money(l.qty*l.price)}</del>} {money(l.net)}</span></div>)}</div>
}
function Payment({summary}:{summary:Summary}){
  const cashier=useShop(s=>s.demo||s.me?.role==='Admin')
  const [channel,select]=useState<Channel>(channels[0])
  const [busy,wait]=useState(false)
  const [verified,verify]=useState(false)
  const number='4242'
  const ref='DEMO-TRANSFER'
  const [tender,choose]=useState('Cash'),[cash,amount]=useState('')
  const [qr]=useState(()=>Math.random().toString(36).slice(2,10).toUpperCase())
  const [pos,confirm]=useState(false)
  function switchMethod(c:Channel,method='Cash'){
    if(c===channel&&method===tender)return
    select(c);verify(false);confirm(false);amount('');choose(method)
  }
  const type=channels.indexOf(channel)
  const submit=async(e:FormEvent)=>{
    e.preventDefault()
    if(busy)return
    if(type===0&&!verified)return toast('Verify the demo QR payment first.')
    if(type===2&&!pos)return toast('Confirm the test transfer.')
    if(type===3&&(!pos||(tender==='Cash'&&Number(cash)<summary.total)))return toast('Confirm full payment received.')
    wait(true)
    const result=await post('checkout',{confirmed:true,quote:fingerprint(summary),channel,cash:type===3&&tender==='Cash'?Number(cash):undefined,reference:[qr,'•••• '+number.slice(-4),ref,tender][type]})
    if(result?.receiptId){openReceipt(result.receiptId);toast('Order confirmed')}
    else set({panel:state().me?'bag':'login'})
    wait(false)
  }
  return <form className="stack" onSubmit={submit}>
    <div><p className="micro muted mb-3">Payment channel</p>
      <div className="pay-options">{channels.filter(c=>cashier||c!==channels[3]).map(c=><button key={c} type="button" aria-pressed={channel===c} disabled={busy} onClick={()=>{if(channel!==c)switchMethod(c)}}>{c}</button>)}</div>
    </div>
    <p className="demo">Demo checkout · No funds will be transferred. Use test details only.</p>
    {type===0&&<div className="qr"><QRCodeSVG size={154} level="M" marginSize={3} value={'VOID-DEMO|PROMPTPAY|'+qr+'|THB|'+summary.total.toFixed(2)}/>
      <p className="micro muted">PromptPay demo · {qr} · {money(summary.total)}</p>
      {verified?<Confirm>Demo payment verified</Confirm>:<button className="text-link" type="button" onClick={()=>verify(true)}>Verify demo payment</button>}</div>}

    {type===1&&<p className="copy">Simulated test card · •••• 4242</p>}
    {type===2&&<><p className="copy">Test reference · {ref}</p>
      <label className="check"><input type="checkbox" required checked={pos} onChange={e=>confirm(e.target.checked)}/>I confirm the demo transfer</label></>}
    {type===3&&<><Switch options={['Cash','Terminal']} label="Tender" selected={tender} change={v=>switchMethod(channel,v)}/>
      {tender==='Cash'&&<><label>Cash received (THB)<input type="number" inputMode="decimal" step=".01" min={summary.total} required value={cash} onChange={e=>{amount(e.target.value);confirm(false)}}/></label>
      <p className="micro">Change due &nbsp; {money(Math.max(0,Number(cash)-summary.total))}</p></>}
      <label className="check"><input type="checkbox" required checked={pos} onChange={e=>confirm(e.target.checked)}/>{tender} payment received</label></>}
    <CTA disabled={busy||(type===0&&!verified)||(type>=2&&!pos)||(type===3&&tender==='Cash'&&(!cash||Number(cash)<summary.total))}>Confirm order <span>{money(summary.total)}</span></CTA>
  </form>
}
function Checkout(){
  const {products,promotions,bag}=useShop()
  const summary=quote(products,promotions,bag)
  const valid=summary.voucherValid&&bag.items.length>0&&bag.items.every(i=>products.find(p=>p.id===i.productId)?.stock[i.size]!>=i.qty)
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
    {o.cash!==undefined&&<dl className="totals"><div><dt>Cash received</dt><dd>{money(o.cash)}</dd></div><div><dt>Change</dt><dd>{money(o.change??0)}</dd></div></dl>}
    <CTA onClick={()=>window.print()}>Print receipt <Printer/></CTA>
    <button className="micro" onClick={close}>Done</button>
  </div>
}
export function Commerce(){
  const {panel,orders,receipt,products,focusId}=useShop()
  if(!panel)return null
  const p=products.find(p=>p.id===focusId)
  const order=orders.find(o=>o.id===receipt)
  const titles={recover:'Reset password',password:'New password',shop:'Quick shop',account:'Member profile',login:cloud?'Member access':'Demo access',register:'Join the archive',bag:'Shopping bag',checkout:'Checkout',receipt:'Digital receipt'}
  return <Drawer key={panel} title={titles[panel]} onClose={close} center={panel==='login'||panel==='register'}>
    {(panel==='recover'||panel==='password')&&<Recovery reset={panel==='password'}/>}
    {panel==='shop'&&(p?<QuickView p={p}/>:<p>Piece unavailable.</p>)}
    {panel==='account'&&<Account/>}
    {(panel==='login'||panel==='register')&&<Auth register={panel==='register'}/>}
    {panel==='bag'&&<Bag/>}
    {panel==='checkout'&&<Checkout/>}
    {panel==='receipt'&&order&&<Receipt order={order}/>}
  </Drawer>
}