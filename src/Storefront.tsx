import {Component,lazy,Suspense,useCallback,useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {ArrowDown,ArrowUp,ArrowUpRight,ChevronLeft,ChevronRight,Maximize,Minimize,Plus} from 'lucide-react'
import gsap from 'gsap'
import {ScrollTrigger} from 'gsap/ScrollTrigger'
import {useShop,quick,set,toast,refresh} from './store'
import {collections,type Product} from './domain'
import {Buy,CTA,Price,ShopLink,Specs,Switch,ProductPhoto} from './ui'
import {ArchiveType} from './Type'
import type {Motion} from './Scene'
const Scene=lazy(()=>import('./Scene'))
gsap.registerPlugin(ScrollTrigger)
class GraphicsGuard extends Component<{children:ReactNode;onError:()=>void},{failed:boolean}>{
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(){this.props.onError()}
  render(){return this.state.failed?null:this.props.children}
}
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
export function jump(id:string){
  document.getElementById(id)?.scrollIntoView({behavior:reduced()?'instant':'smooth'})
}
function GarmentStage({duo,choose,step}:{duo:Product[];choose:(id:string)=>void;step:number}){
  const motion=useRef<Motion>({x:0,y:0,step:0,u:0,v:0,hover:-1})
  const frame=useRef<HTMLDivElement>(null)
  const [gl,enable]=useState(false)
  const [ready,done]=useState(false)
  const onReady=useCallback(()=>done(true),[])
  useEffect(()=>{
    const media=matchMedia('(prefers-reduced-motion: reduce)')
    const update=()=>{
      if(media.matches||duo.length!==2||duo.some(p=>p.image.startsWith('https:'))){enable(false);done(false);return}
      const context=document.createElement('canvas').getContext('webgl2')
      if(context){enable(true);context.getExtension('WEBGL_lose_context')?.loseContext()}
    }
    update()
    media.addEventListener('change',update)
    const track=(e:PointerEvent)=>{
      if(reduced()||!frame.current||scrollY>innerHeight*3)return
      motion.current.x=(e.clientX/innerWidth-.5)*2
      motion.current.y=(e.clientY/innerHeight-.5)*2
      frame.current.closest<HTMLElement>('.studio')!.style.setProperty('--light',e.clientX+'px '+e.clientY+'px')
    }
    window.addEventListener('pointermove',track)
    return ()=>{media.removeEventListener('change',update);window.removeEventListener('pointermove',track)}
  },[])
  const isPair=duo.length===2
  return <div className={'stage '+(isPair?'':'solo')} ref={frame}>
    <div className="cast"/><div className="cast second"/>
    <div className="models">
      {(!ready||!isPair)&&duo.map(p=><img className="cutout" key={p.id} src={p.image} alt={p.name}/>)}
      {gl&&isPair&&<GraphicsGuard onError={()=>{done(false);enable(false)}}><Suspense fallback={null}><Scene motion={motion} images={duo.map(p=>p.image)} ready={onReady}/></Suspense></GraphicsGuard>}
    </div>
    {duo.map((p,i)=><button key={p.id} className={'hit hit'+i} aria-label={'Inspect '+p.name} onClick={()=>{choose(p.id);quick(p)}} onPointerMove={e=>{
      if(step===1||e.pointerType!=='mouse')return
      const b=e.currentTarget.getBoundingClientRect()
      const x=e.clientX-b.left,y=e.clientY-b.top
      const lens=e.currentTarget.firstElementChild as HTMLElement
      lens.style.visibility=(y<b.height*.28&&(x<b.width*.22||x>b.width*.78))?'hidden':'visible'
      lens.style.left=x+'px';lens.style.top=y+'px'
      lens.style.backgroundPosition=(88-(x+b.height*.05)*2.15)+'px '+(88-y*2.15)+'px'
    }}>
      <span style={{backgroundImage:'url("'+p.image+'")'}}/>
    </button>)}
  </div>
}
function Annotation({p,index,step,click}:{p:Product;index:number;step:number;click:()=>void}){
  return <button className={'annotation ann'+index} onClick={click} aria-label={'See '+p.collection+' construction'}>
    <span className="ann-inner" key={step}>
      <strong>{step===1?p.trim:step===2?p.fit:p.weight+' GSM'}</strong>
      <span>{step===1?'Hood construction':step===2?p.detail:p.fabric}</span>
      {step===2&&<span>{p.hardware}</span>}
    </span>
    <svg viewBox="0 0 180 46" preserveAspectRatio="none"><path d="M0 1 H128 L172 39" fill="none" stroke="currentColor" vectorEffect="non-scaling-stroke"/></svg>
    <i/>
  </button>
}
function Hero({duo,active,choose}:{duo:Product[];active:Product;choose:(id:string)=>void}){
  const [step,changeStep]=useState(0)
  const [full,setFull]=useState(false)
  const wrap=useRef<HTMLElement>(null)
  useLayoutEffect(()=>{
    const ctx=gsap.matchMedia(wrap)
    ctx.add('(min-height: 591px) and (prefers-reduced-motion: no-preference)',()=>{
      const tl=gsap.timeline({scrollTrigger:{trigger:wrap.current,start:'top top',end:'bottom bottom',scrub:.45,invalidateOnRefresh:true},
        onUpdate(){const t=this.progress(); changeStep(t>.66?2:t>.19?1:0)}
      })
      tl.to('.archive-title',{autoAlpha:0,yPercent:-40,duration:.26},0)
        .to('.stage',{scale:()=>innerWidth<680?1.8:2.05,yPercent:51,ease:'power2.inOut',duration:.34},0)
        .to('.stage',{scale:1,yPercent:0,duration:.34,ease:'power2.inOut'},.52)
        .to('.archive-title',{autoAlpha:.3,yPercent:0,duration:.23},.77)
      return ()=>changeStep(0)
    })
    const listener=()=>setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange',listener)
    return ()=>{ctx.revert();document.removeEventListener('fullscreenchange',listener)}
  },[])
  function next(){
    if(reduced()||innerHeight<591||step===2)return jump('lookbook')
    const node=wrap.current!
    window.scrollTo({top:node.offsetTop+(node.offsetHeight-innerHeight)*(step===0?.41:1),behavior:'smooth'})
  }
  const other=duo.find(p=>p.id!==active.id)
  return <section className="reel" id="home" ref={wrap}>
    <div className={'hero phase'+step}>
      <div className="studio">
        <ArchiveType/>
        <GarmentStage key={duo.map(p=>p.image.slice(-80)).join()} duo={duo} choose={choose} step={step}/>
        {duo.map((p,i)=><Annotation key={p.id} p={p} index={i} step={step} click={()=>{choose(p.id);quick(p)}}/>)}
        <div className="stage-actions">
          <button className="explore micro" onClick={next}><ArrowDown/>{step===0?'Scroll to explore':step===1?'Garment details':'View lookbook'}</button>
          <div className="selector">{duo.map(p=><button key={p.id} aria-pressed={active.id===p.id} onClick={()=>choose(p.id)}>{p.collection}</button>)}</div>
          {document.fullscreenEnabled&&<button className="full" title={full?'Exit fullscreen':'Fullscreen'} aria-label={full?'Exit fullscreen':'Fullscreen'} onClick={async()=>{try{await (full?document.exitFullscreen():document.documentElement.requestFullscreen())}catch{toast('Fullscreen is unavailable in this browser.')}}}>{full?<Minimize/>:<Maximize/>}</button>}
        </div>
      </div>
      <div className="product-bar">
        {other&&<div className="flex gap-2 arrows"><button aria-label="Previous item" onClick={()=>choose(other.id)}><ChevronLeft/></button><button aria-label="Next item" onClick={()=>choose(other.id)}><ChevronRight/></button></div>}
        <button key={active.id} onClick={()=>quick(active)} className="featured-label">
          <span className="micro">{active.sku}</span><h2>{active.name}</h2>
        </button>
        <Price product={active}/>
        <CTA onClick={()=>quick(active)}>Quick shop <Plus/></CTA>
      </div>
    </div>
  </section>
}
function Lookbook({duo,active,choose}:{duo:Product[];active:Product;choose:(id:string)=>void}){
  const [mode,view]=useState('Fit')
  return <section id="lookbook" className="look">
    <div className={'look-photo '+mode} key={active.id+mode}>
      {mode==='Fit'&&['ash','obsidian'].includes(active.id)&&active.image==='./'+active.id+'.webp'?<img alt={active.collection+' campaign fit'} src="./fits.webp" className={'pair '+active.id}/>:<img alt={active.name} src={active.image}/>}
      <div className="look-controls"><Switch options={['Fit','Front','Detail']} selected={mode} change={view} label="Lookbook view"/></div>
    </div>
    <div className="look-info">
      <span className="micro muted">01 &nbsp; / &nbsp; The lookbook</span>
      <h2>Garment anatomy</h2>
      <Switch label="Lookbook collection" options={duo.map(p=>p.collection)} selected={active.collection} change={v=>choose(duo.find(p=>p.collection===v)!.id)}/>
      <h3>{active.name}</h3>
      <p className="copy">{active.description}</p><Specs p={active}/>
      <ShopLink p={active}/>
    </div>
  </section>
}
function Collection({products}:{products:Product[]}){
  const [filter,select]=useState('All')
  return <section id="collection" className="floor">
    <div className="floor-header"><div><span className="micro muted">02 &nbsp; / &nbsp; Live inventory</span><h2>Collection</h2></div>
      <Switch options={['All',...collections]} label="Filter collection" selected={filter} change={select}/></div>
    <div className="catalog">{products.filter(p=>filter==='All'||p.collection===filter).map(p=>
      <article key={p.id}><ProductPhoto p={p}/>
        <div className="flex justify-between micro muted"><span>{p.collection}</span><span>{p.sku}</span></div>
        <h3><button className="text-left" onClick={()=>quick(p)}>{p.name} <ArrowUpRight className="inline"/></button></h3>
        <Price product={p}/><Buy p={p}/>
      </article>)}</div>
    {!products.some(p=>filter==='All'||p.collection===filter)&&<p className="muted">No pieces available in this collection.</p>}
  </section>
}
export function Storefront(){
  const {products,loaded,me,problem}=useShop()
  const [id,choose]=useState('')
  const duo=collections.flatMap(c=>products.find(p=>p.collection===c)??[])
  const active=duo.find(p=>p.id===id)??duo[0]
  if(!loaded&&problem)return <div className="splash"><div className="stack text-center p-5"><h3>Store unavailable</h3><p className="copy">{problem}</p><CTA onClick={()=>void refresh()}>Retry</CTA></div></div>
  if(!loaded)return <div className="splash"><img src="./mark.svg" alt="VOID"/></div>
  return <>
    {active&&<><Hero {...{duo,active,choose}}/><Lookbook {...{duo,active,choose}}/></>}
    <Collection products={products}/>
    <footer className="flex flex-wrap items-center justify-between gap-5 micro"><span>© VOID // 2K Archive · Concept demo</span>
      <button onClick={()=>me?.role==='Admin'?set({admin:true}):set({panel:me?'account':'login',adminLogin:!me})}>{me&&me.role!=='Admin'?'My account':'Admin POS'} <ArrowUpRight className="inline" size={15}/></button>
      <button onClick={()=>window.scrollTo({top:0,behavior:reduced()?'instant':'smooth'})}>Back to top <ArrowUp size={16} className="inline"/></button></footer>
  </>
}
