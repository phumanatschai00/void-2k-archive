import {useEffect,useState,type ButtonHTMLAttributes,type ReactNode} from 'react'
import {ArrowUpRight,Check,Plus,X} from 'lucide-react'
import {createPortal} from 'react-dom'
import {useShop,quick,add} from './store'
import {sizes,unit,money,applies,inWindow,type Product,type Size} from './domain'

export function CTA({children,className='',...props}:ButtonHTMLAttributes<HTMLButtonElement>){
  return <button className={'cta '+className} onPointerMove={e=>{
    if(e.pointerType!=='mouse'||matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const b=e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.transform='translate('+((e.clientX-b.left-b.width*.5)*.04)+'px,'+((e.clientY-b.top-b.height*.5)*.1)+'px)'
  }} onPointerLeave={e=>e.currentTarget.style.transform=''} {...props}>{children}</button>
}

export function Price({product:p}:{product:Product}){
  const promos=useShop(s=>s.promotions)
  const price=unit(p,promos)
  const fixed=promos.some(d=>!d.code&&d.type==='Fixed'&&inWindow(d)&&applies(d,p))
  return <div className="price flex items-center gap-3">
    {price<p.price&&<><span className="promo">{fixed?'1 PC':Number(((1-price/p.price)*100).toFixed(2))+'% OFF'}</span><del>{money(p.price)}</del></>}
    <strong>{money(price)}</strong>
  </div>
}
export function Switch({options,selected,change,label}:{options:readonly string[];selected:string;change:(val:string)=>void;label:string}){
  return <div role="group" aria-label={label} className="switch">{options.map(opt=><button type="button" key={opt} aria-pressed={selected===opt} onClick={()=>change(opt)}>{opt}</button>)}</div>
}
export function Buy({p}:{p:Product}){
  const items=useShop(s=>s.bag.items)
  const inBag=(size:Size)=>items.find(i=>i.productId===p.id&&i.size===size)?.qty??0
  const [size,select]=useState<Size>(sizes.find(s=>p.stock[s]>inBag(s))||sizes.find(s=>p.stock[s]>0)||'M')
  const count=p.stock[size], maxed=count>0&&inBag(size)>=count
  const [sending,busy]=useState(false)
  return <div className="buy">
    <div className="flex items-center justify-between micro"><span>Select size</span><span className="stock">{maxed?'All '+count+' in bag':count>0?(count<=p.threshold?'Only '+count+' left':count+' in stock'):'Out of stock'}</span></div>
    <div className="sizes">{sizes.map(s=><button key={s} aria-pressed={size===s} onClick={()=>select(s)} disabled={!p.stock[s]}>{s}<small>{p.stock[s]||'OUT'}</small></button>)}</div>
    <CTA disabled={!count||maxed||sending} onClick={async()=>{busy(true);await add({size,productId:p.id});busy(false)}}>{maxed?'Limit reached':count?'Add to bag':'Sold out'}<Plus/></CTA>
  </div>
}
export function Drawer({title,children,onClose,center=false}:{title:string;children:ReactNode;onClose:()=>void;center?:boolean}){
  useEffect(()=>{
    const active=document.activeElement as HTMLElement|null
    const root=document.getElementById('root')!
    root.inert=true
    const el=document.querySelector('.drawer') as HTMLElement
    el.focus({preventScroll:true})
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape')onClose()
      if(e.key==='Tab'){
        const range=Array.from(el.querySelectorAll<HTMLElement>('button,input,select,textarea,a[href]')).filter(node=>!node.matches(':disabled')&&node.getClientRects().length)
        const first=range[0],last=range[range.length-1]
        if(e.shiftKey&&(document.activeElement===first||el===document.activeElement)){last.focus();e.preventDefault()}
        else if(!e.shiftKey&&document.activeElement===last){first.focus();e.preventDefault()}
      }
    }
    document.addEventListener('keydown',key)
    return ()=>{root.inert=false;active?.focus({preventScroll:true});document.removeEventListener('keydown',key)}
  },[])
  return createPortal(<div className={'cover '+(center?'center':'')} onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
    <section role="dialog" aria-modal="true" aria-label={title} className="drawer" tabIndex={-1}>
      <div className="drawer-head"><h2>{title}</h2><button className="icon" aria-label="Close" onClick={onClose}><X/></button></div>
      <div className="drawer-body">{children}</div>
    </section></div>,document.body)
}
export function Toast(){
  const message=useShop(s=>s.message)
  return createPortal(<div aria-live="polite">{message&&<div className="toast" key={message}><span>✦</span>{message}</div>}</div>,document.body)
}
export function ProductPhoto({p}:{p:Product}){
  const [zoom,setZoom]=useState(false)
  return <button className={'product-photo '+(zoom?'zoom':'')} onPointerDown={point} onPointerMove={point} onClick={()=>setZoom(!zoom)} aria-label="Toggle fabric zoom" aria-pressed={zoom}>
    <img src={p.image} alt={p.name}/><span className="micro">{zoom?'− Zoom out':'+ Inspect'}</span>
  </button>
  function point(e:React.PointerEvent<HTMLButtonElement>){
    const b=e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--origin',(e.clientX-b.left)/b.width*100+'% '+(e.clientY-b.top)/b.height*100+'%')
  }
}
export function Specs({p}:{p:Product}){
  return <dl className="specs">{[['Material',p.weight+' GSM '+p.fabric],['Cut',p.fit],['Hood',p.trim],['Signature',p.detail],['Hardware',p.hardware]].map(([a,b])=><div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
}
export function QuickView({p}:{p:Product}){
  return <div className="stack"><ProductPhoto p={p}/><div><p className="micro muted">{p.collection} &nbsp; / &nbsp; {p.sku}</p><h3>{p.name}</h3><Price product={p}/></div>
    <Buy p={p}/><p className="copy">{p.description}</p><Specs p={p}/></div>
}
export function ShopLink({p}:{p:Product}){
  return <button className="text-link" onClick={()=>quick(p)}>Quick shop <ArrowUpRight size={16}/></button>
}
export function Confirm({children}:{children:ReactNode}){
  return <div className="confirmed"><Check size={16}/>{children}</div>
}
