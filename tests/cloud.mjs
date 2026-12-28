import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox','--disable-webgl']})
const url=process.env.TEST_URL||'http://localhost:3321/cloud/'
try{
 const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
 const issues=[]
 p.setDefaultTimeout(28000)
 p.on('pageerror',e=>issues.push(e.message))
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,190))})
 const response=p.waitForResponse(r=>r.url().endsWith('/functions/v1/store')&&r.request().method()==='POST')
 await p.goto(url)
 const res=await response
 assert.equal(res.status(),200)
 const {state}=await res.json()
 assert.equal(state.demo,false)
 assert.deepEqual(state.members,[])
 assert.deepEqual(state.orders,[])
 assert.equal(state.me,null)
 assert(!state.promotions.some(p=>p.code))
 await p.waitForSelector('.product-bar')
 await p.click('.selector button:last-child')
 await p.click('.product-bar .cta')
 await p.click('.drawer .sizes button:nth-child(2)')
 await p.click('.drawer .cta')
 await p.waitForSelector('.drawer input[type=email]')
 assert.equal(await p.locator('.drawer select').count(),0)
 assert.match(await p.locator('.drawer .mini').innerText(),/OBS.*M/i)
 await p.getByRole('button',{name:'Register',exact:true}).click()
 await p.waitForSelector('input[name=name]')
 assert.equal(await p.locator('input[type=password]').getAttribute('minlength'),'10')
 assert.deepEqual(issues,[])
 console.log('Passed live public catalog, private data filter, size selection and account gate',state.revision)
}finally{await browser.close()}
