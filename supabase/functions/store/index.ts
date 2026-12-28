import {createClient} from '@supabase/supabase-js'
import {z} from 'zod'
import {blankBag,memberSchema,channels} from '../../../src/domain.ts'
import {Problem,ensure,snapshot,transact,uid,type State,type User} from '../../../src/transactions.ts'

const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
const headers={
  'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
  'Cache-Control':'no-store'
}
const send=(data:unknown,status=200)=>Response.json(data,{status,headers})
const request=z.object({
  action:z.enum(['read','bag','resize','voucher','checkout','admin']),
  body:z.record(z.string(),z.unknown()).default({})
})
type Data=State & {id:string|null;linked:boolean|null;owner:boolean}
type Identity={account:string;email:string;name:string}

async function process(action:string,body:Record<string,unknown>,identity?:Identity){
  for(let i=0;i<4;i++){
    const {data,error}=await db.rpc('archive_read',{p_account:identity?.account??null,p_email:identity?.email??null})
    if(error||!data)throw new Error('Store unavailable')
    const s=data as Data
    if(!identity)return {state:snapshot(s,undefined,false)}
    let me=s.users.find(u=>u.id===s.id)
    if(s.id&&!me?.active)return {blocked:true}
    const old=new Map(s.users.map(u=>[u.id,JSON.stringify(u)]))
    const changes:Record<string,unknown>={}
    if(!s.linked){
      if(!me){
        const profile=memberSchema.parse({email:identity.email,name:identity.name,phone:'',
          role:s.owner?'Admin':'Member',tier:s.owner?'VIP':'Archive',active:true})
        me={...profile,id:'M-'+uid(),version:1,bag:blankBag()}
        s.users.push(me)
      }else if(s.owner){me.role='Admin';me.tier='VIP'}
      changes.link=me.id
      changes.account=identity.account
    }
    ensure(me,'Account unavailable.')
    if(action==='read'&&s.linked)return {state:snapshot(s,me,false)}
    let receiptId:string|undefined
    if(action!=='read'){
      if(action==='checkout'&&body.channel===channels[3])ensure(me.role==='Admin','In-store tender requires a cashier.')
      receiptId=transact(s,me,action,body)
      if(action==='admin'&&body.kind==='member'&&body.remove)changes.remove=body.id
      if(action==='checkout'||(action==='admin'&&body.kind!=='member')){
        changes.products=s.products
        changes.promotions=s.promotions
      }
      if(receiptId)changes.receipt=s.orders[0]
    }
    changes.users=s.users.filter((u:User)=>old.get(u.id)!==JSON.stringify(u))
    const commit=await db.rpc('archive_commit',{p_revision:s.revision,p_changes:changes})
    if(commit.error){
      if(commit.error.code==='23505')throw new Problem('A record already exists. Check the email or reload.')
      throw new Error('Commit failed')
    }
    if(!commit.data)continue
    s.revision++
    // A newly linked administrator needs a fresh snapshot of the entire ledger.
    if(!s.linked&&me.role==='Admin')continue
    return {state:snapshot(s,me,false),receiptId}
  }
  throw new Problem('Another transaction changed the store. Review your bag and try again.')
}

// Public reads contain only store data. All other requests are authenticated
// with Supabase Auth. The verified account, never an input role, selects the profile.
Deno.serve(async req=>{
  if(req.method==='OPTIONS')return new Response(null,{headers})
  if(req.method!=='POST')return send({error:'Use POST.'},405)
  if(Number(req.headers.get('content-length'))>1800000)return send({error:'Request too large.'},413)
  try{
    const raw=await req.text()
    ensure(raw.length<=1800000,'Request too large.')
    const {action,body}=request.parse(JSON.parse(raw))
    const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
    let identity:Identity|undefined
    if(token){
      const {data:{user},error}=await db.auth.getUser(token)
      if(error||!user?.email||!user.email_confirmed_at||user.is_anonymous)return send({error:'Sign in with a verified email.'},401)
      const alias=user.user_metadata?.name
      identity={account:user.id,email:user.email.toLowerCase(),name:typeof alias==='string'&&alias.trim()?alias.trim().slice(0,70):user.email.split('@')[0].slice(0,70)}
    }else if(action!=='read')return send({error:'Please sign in.'},401)
    const result=await process(action,body,identity)
    if(result.blocked)return send({error:'This membership is suspended or closed.'},403)
    return send(result)
  }catch(error){
    if(error instanceof z.ZodError)return send({error:error.issues[0].message},400)
    if(error instanceof Problem)return send({error:error.message},409)
    if(error instanceof SyntaxError)return send({error:'Invalid request.'},400)
    return send({error:'Store unavailable. Please retry.'},503)
  }
})
