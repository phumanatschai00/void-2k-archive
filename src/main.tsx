import {createRoot} from 'react-dom/client'
import {lazy,Suspense,useEffect,useState} from 'react'
import {UserRound,ShoppingBag,Menu,X} from 'lucide-react'
import {listen,useShop,set} from './store'
import {Storefront,jump} from './Storefront'
import {Toast} from './ui'
import {Commerce} from './Commerce'
import '@fontsource/anton/latin-400.css'
import '@fontsource-variable/inter'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import './style.css'
import './drawers.css'
const Admin=lazy(()=>import('./Admin'))
function App(){
  const {bag,me,admin}=useShop()
  const [menu,toggle]=useState(false)
  useEffect(listen,[])
  useEffect(()=>{window.scrollTo(0,0);toggle(false)},[admin])
  const nav=(id:string)=>{toggle(false);set({admin:false});requestAnimationFrame(()=>jump(id))}
  return <>
    <header>
      <button className="brand" aria-label="VOID home" onClick={()=>nav('home')}><img src="./mark.svg" alt=""/><b>VOID</b><sup>®</sup></button>
      <nav className={menu?'open':''}>{admin?<button onClick={()=>nav('home')}>← Storefront</button>:<>
        <button onClick={()=>nav('collection')}>Collection</button><button onClick={()=>nav('lookbook')}>Lookbook</button>
        {me?.role==='Admin'&&<button onClick={()=>set({admin:true})}>Admin POS</button>}</>}</nav>
      <div className="account-links">
        <button aria-label={me?'My account':'Member sign in'} onClick={()=>{toggle(false);set({panel:me?'account':'login'})}}><UserRound/><span>{me?'Account':'Member'}</span></button>
        <i/><button aria-label="Open bag" onClick={()=>{toggle(false);set({panel:'bag'})}}><ShoppingBag/><span>Bag</span> ({bag.items.reduce((a,i)=>a+i.qty,0)})</button>
        <button className="hamb" onClick={()=>toggle(!menu)} aria-label="Navigation menu">{menu?<X/>:<Menu/>}</button>
      </div>
    </header>
    <main>{admin&&me?.role==='Admin'?<Suspense><Admin/></Suspense>:<Storefront/>}</main>
    <Commerce/><Toast/>
  </>
}
createRoot(document.getElementById('root')!).render(<App/>)
