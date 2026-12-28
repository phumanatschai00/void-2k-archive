import {useState,type FormEvent} from 'react'
import {Plus,Minus,ArrowUpRight} from 'lucide-react'
import {collections,sizes,inWindow,money,sum,unit,type Member,type Product,type Promotion} from './domain'
import {post,set,toast,useShop} from './store'
import {openReceipt} from './Commerce'
import {CTA,Drawer,Switch} from './ui'
import './admin.css'

const tabs=['Sales ledger','Members','Products','Inventory','Promotions']
type Item=Product|Member|Promotion
type Edit={item?:Item;tab:string}
function Editor({edit:{item,tab},close}:{edit:Edit;close:()=>void}){
  const {products,demo}=useShop()
  const product=item as Product|undefined
  const [stock,change]=useState(product?.stock??{S:0,M:0,L:0,XL:0})
  const [image,photo]=useState(product?.image||'')
  const [busy,wait]=useState(false)
  const [deleting,remove]=useState(false)
  const kind=tab==='Members'?'member':tab==='Promotions'?'promotion':'product'
  const value=(key:string)=>String(item?.[key as keyof Item]??'')
  function field(key:string,title:string,type='text',optional=false,initial=''){
    let v=value(key)||initial
    if(type==='datetime-local'&&v)v=new Date(+new Date(v)-new Date(v).getTimezoneOffset()*60000).toISOString().slice(0,16)
    return <label>{title}<input name={key} type={type} min={type==='number'?0:undefined} defaultValue={v} required={!optional}/></label>
  }
  function select(key:string,title:string,values:readonly string[]){
    return <label>{title}<select name={key} defaultValue={value(key)||values[0]}>{values.map(v=><option key={v} value={v}>{products.find(p=>p.id===v)?.sku||v}</option>)}</select></label>
  }
  const save=async(e:FormEvent<HTMLFormElement>)=>{
    e.preventDefault()
    const f=Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>
    const data=tab==='Inventory'?{...product,stock,threshold:Number(f.threshold)}:kind==='product'?{...item,...f,stock,image,price:Number(f.price),sale:f.sale?Number(f.sale):null,weight:Number(f.weight),threshold:Number(f.threshold)}:
      kind==='member'?{...f,active:!!f.active}:{...f,active:!!f.active,value:Number(f.value),start:f.start?new Date(f.start).toISOString():'',end:f.end?new Date(f.end).toISOString():''}
    wait(true)
    const ok=await post('admin',{kind,id:item?.id,version:item?.version,data,remove:deleting})
    wait(false)
    if(ok){close();toast(deleting?'Record deleted':'Changes saved')}
  }
  const active=<label className="check"><input type="checkbox" name="active" defaultChecked={!item||value('active')==='true'}/>Active</label>
  return <Drawer title={tab==='Inventory'?'Edit inventory':(item?'Edit ':'Add ')+kind} onClose={close}>
    <form className="stack" onSubmit={save}>
      {deleting&&<p>Delete {item?.name}? This cannot be undone. {kind==='product'?'Linked campaigns and bag items will be removed.':''}</p>}
      <fieldset className="stack" hidden={deleting} disabled={deleting}>
      {kind==='member'&&<>
        {!demo&&!item&&<p className="copy">Use the email the member will verify. Access starts after registration and confirmation.</p>}
        {field('name','Full name')}{field('email','Email','email')}{field('phone','Phone','tel',true)}
        <div className="two">{select('role','Role',['Member','Admin'])}{select('tier','Tier',['Archive','VIP'])}</div>{active}
      </>}
      {kind==='promotion'&&<>
        {field('name','Campaign name')}{field('code','Voucher code · leave blank for automatic','text',true)}
        <div className="two">{select('type','Discount',['Percent','Fixed'])}{field('value','Value · % or THB','number')}</div>
        {select('scope','Scope',['Storewide',...collections,...products.map(p=>p.id)])}
        {field('start','Starts · local time (optional)','datetime-local',true)}
        {field('end','Ends · local time (optional)','datetime-local',true)}
        {active}
      </>}
      {kind==='product'&&<>
        {tab==='Inventory'&&<p>{item?.name}</p>}
        <div className="row"><span className="micro">Available units</span><button className="text-link" type="button" onClick={()=>change({S:0,M:0,L:0,XL:0})}>Reset all to zero</button></div>
        <div className="stock-grid">{sizes.map(s=><div key={s}><label>{s}<input type="number" min="0" max="99999" required value={stock[s]} onFocus={e=>e.target.select()} onChange={e=>change({...stock,[s]:+e.target.value})}/></label>
        <div className="row"><button type="button" aria-label={'Decrease '+s} onClick={()=>change({...stock,[s]:Math.max(0,stock[s]-1)})}><Minus/></button><button type="button" aria-label={'Increase '+s} onClick={()=>change({...stock,[s]:stock[s]+1})}><Plus/></button></div></div>)}</div>
        {field('threshold','Low stock threshold','number',false,'3')}
        {tab!=='Inventory'&&<><div className="two">{field('price','Retail THB','number')}{field('sale','Sale THB (optional)','number',true)}</div>
        {field('name','Product name')}
        <div className="two">{field('sku','SKU')}{select('collection','Collection',collections)}</div>
        <label>Description<textarea name="description" defaultValue={product?.description} required/></label>
        <label>Image URL or upload<input placeholder="https://…" value={image.startsWith('data:')?'Uploaded photo':image} onChange={e=>photo(e.target.value)} required/></label>
        <input aria-label="Upload garment image" type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{
          const file=e.target.files?.[0]
          if(!file)return
          const url=URL.createObjectURL(file),img=new Image()
          img.onload=()=>{
            const c=document.createElement('canvas'),scale=Math.min(1,1200/Math.max(img.width,img.height))
            c.width=img.width*scale;c.height=img.height*scale
            c.getContext('2d')!.drawImage(img,0,0,c.width,c.height)
            photo(c.toDataURL('image/webp',.87));URL.revokeObjectURL(url)
          }
          img.onerror=()=>{URL.revokeObjectURL(url);toast('Invalid photo')}
          img.src=url
        }}/>
        {image&&<img src={image} className="w-20" alt="Garment preview"/>}
        <div className="two">{field('weight','GSM','number',false,'420')}{field('fabric','Textile','text',false,'Cotton fleece')}</div>
        {field('fit','Fit','text',false,'Regular')}{field('trim','Hood trim','text',false,'Faux fur')}{field('detail','Detail','text',false,'Tonal stitching')}{field('hardware','Hardware','text',false,'Metal zip')}
        </>}
      </>}
      </fieldset>
      <CTA disabled={busy}>{deleting?'Confirm deletion':'Save changes'}<ArrowUpRight/></CTA>
      {item&&tab!=='Inventory'&&<button className="micro" type="button" onClick={()=>remove(!deleting)}>{deleting?'Cancel':'Delete '+kind}</button>}
    </form>
  </Drawer>
}
export default function Admin(){
  const {products,orders,members,me,promotions}=useShop()
  const [tab,select]=useState(tabs[0])
  const [search,query]=useState('')
  const [status,filter]=useState('All')
  const [edit,open]=useState<Edit|null>(null)
  const matches=(...values:string[])=>values.join(' ').toLowerCase().includes(search.toLowerCase().trim())
  const low=products.reduce((count,p)=>count+sizes.filter(s=>p.stock[s]<=p.threshold).length,0)
  const action=(item:Item)=><button className="text-link" onClick={()=>open({item,tab})}>Edit</button>
  const toggle=async(item:Member|Promotion)=>{
    if(await post('admin',{kind:tab==='Members'?'member':'promotion',id:item.id,version:item.version,data:{...item,active:!item.active}}))toast('Status updated')
  }
  const index=tabs.indexOf(tab)
  const cols=[['Order','Timestamp','Member','Channel','Total',''],['Member','Contact','Role / tier','Orders','Status',''],['Product','Collection','Retail','Sale','Live · 1 pc',''],['Product',...sizes,'Alert at',''],['Campaign','Scope','Discount','Voucher','Status','']][index]
  const rows=index===0?orders.filter(o=>matches(o.id,o.member.name,o.member.email,o.channel)).map(o=><tr key={o.id}><td>{o.id}</td><td>{new Date(o.time).toLocaleString()}</td><td>{o.member.name}</td><td>{o.channel}</td><td>{money(o.total)}</td><td><button className="text-link" onClick={()=>openReceipt(o.id)}>Receipt</button></td></tr>):
    index===1?members.filter(u=>matches(u.id,u.email,u.name,u.phone)&&(status==='All'||u.active===(status==='Active'))).map(u=><tr key={u.id}><td>{u.name}<small>{u.id}</small></td><td>{u.email}<small>{u.phone}</small></td><td>{u.role} / {u.tier}</td><td>{orders.filter(o=>o.member.id===u.id).length}</td><td><button disabled={u.id===me?.id} onClick={()=>toggle(u)}>{u.active?'Active':'Suspended'} {u.id!==me?.id&&(u.active?'· Suspend':'· Activate')}</button></td><td>{u.id!==me?.id?action(u):'You'}</td></tr>):
    index===4?promotions.filter(p=>matches(p.code,p.name,p.scope,products.find(x=>x.id===p.scope)?.sku??'')).map(p=><tr key={p.id}><td>{p.name}<small>{p.active&&!inWindow(p)?'Outside validity window':''}</small></td><td>{products.find(x=>x.id===p.scope)?.sku||p.scope}</td><td>{p.type==='Percent'?p.value+'%':money(p.value)}</td><td>{p.code||'Automatic'}</td><td><button onClick={()=>toggle(p)}>{p.active?'Active · Pause':'Inactive · Enable'}</button></td><td>{action(p)}</td></tr>):
    products.filter(p=>matches(p.name,p.sku,p.collection)).map(p=><tr key={p.id}><td><img src={p.image} alt=""/>{p.name}<small>{p.sku}</small></td>
      {index===2?<><td>{p.collection}</td><td>{money(p.price)}</td><td>{p.sale?money(p.sale):'—'}</td><td>{money(unit(p,promotions))}</td></>:<>{sizes.map(s=><td data-label={s} key={s}>{p.stock[s]} {p.stock[s]<=p.threshold&&<span className="promo">{p.stock[s]?'Low':'Out'}</span>}</td>)}<td>{p.threshold}</td></>}
      <td>{action(p)}</td></tr>)
  return <section className="admin">
    <p className="micro muted">VOID // 2K Archive &nbsp; / &nbsp; {me?.name}</p>
    <div className="row"><h1>Admin POS</h1><CTA onClick={()=>{set({admin:false});requestAnimationFrame(()=>document.getElementById('collection')?.scrollIntoView())}}>New sale <Plus/></CTA></div>
    <div className="kpis">{['Revenue','Completed orders','Registered members','Low-stock sizes'].map((l,i)=><div key={l}><span className="micro muted">{l}</span><b>{[money(sum(orders.map(o=>o.total))),orders.length,members.filter(m=>m.role==='Member').length,low][i]}</b></div>)}</div>
    <Switch label="POS sections" options={tabs} selected={tab} change={v=>{select(v);query('');filter('All')}}/>
    <div className="tools"><input type="search" aria-label="Search" placeholder={'Search '+tab.toLowerCase()} value={search} onChange={e=>query(e.target.value)}/>
    {index===1&&<select aria-label="Status" value={status} onChange={e=>filter(e.target.value)}><option>All</option><option>Active</option><option>Suspended</option></select>}
    {index!==0&&<CTA onClick={()=>open({tab:index===3?'Products':tab})}>Add {index===1?'member':index===4?'promotion':'product'} <Plus/></CTA>}</div>
    <div className="ledger" data-tab={index}><table aria-label={tab}><thead><tr>{cols.map(c=><th scope="col" key={c}>{c}</th>)}</tr></thead><tbody>{rows}</tbody></table>
    {!rows.length&&<p className="copy py-10 text-center">{search||status!=='All'?'No matching records.':'No records yet.'}</p>}</div>
    {edit&&<Editor edit={edit} close={()=>open(null)}/>}
  </section>
}
