import assert from 'node:assert/strict'
import {test} from 'node:test'
import fs from 'node:fs'

const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8')
const slice=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i);return html.slice(i,j)}
const w={createElement:(tag,props,...children)=>({tag,props,children}),Fragment:'fragment',useRef:current=>({current})}
const tick=()=>new Promise(resolve=>setImmediate(resolve))
const text=node=>typeof node==='string'?node:node?.children?.map(text).join('')||''

function statusHarness(){
 const navigator={onLine:true}
 let delayed=false,effect,deps,dispose,clock=0
 const timers=new Map()
 const be={
  useState:()=>[delayed,x=>{delayed=x}],
  useEffect:(fn,[key])=>{if(key!==deps){deps=key;effect=fn}}
 }
 const timeout=(fn,ms)=>{timers.set(fn,clock+ms);return fn}
 const Status=new Function('w','be','navigator','setTimeout','clearTimeout',
  slice('function mmStartupStatus(','// A small, read-only feed preview')+';return mmStartupStatus')(
   w,be,navigator,timeout,fn=>timers.delete(fn))
 const render=(props={})=>{
  const node=Status({status:'loading',retry:()=>{},...props})
  if(effect){dispose?.();dispose=effect();effect=null}
  return node
 }
 return {navigator,render,get timers(){return timers.size},unmount:()=>dispose?.(),advance(ms){
  clock+=ms
  for(const [fn,at] of timers)if(at<=clock){timers.delete(fn);fn()}
 }}
}

test('ordinary auth and Home loads never show warnings, Retry or Sign out',()=>{
 assert.doesNotMatch(html,/New activity will appear shortly|Syncing likes and comments|Restoring session…/)
 for(const auth of [false,true]){
  const h=statusHarness()
  assert.equal(h.render({auth,logout:()=>{}}),null)
  h.advance(1500)
  assert.equal(h.render({auth,logout:()=>{}}),null)
  h.unmount()
  assert.equal(h.timers,0)
 }
})

test('slow feedback has a 6 second grace period and does not survive recovery',()=>{
 const h=statusHarness()
 let retried=0
 h.render()
 h.advance(5999)
 assert.equal(h.render(),null)
 h.advance(1)
 const view=h.render({retry:()=>retried++,logout:()=>{}})
 assert.match(text(view),/longer than usual.*Retry.*Sign out/)
 view.children.find(node=>text(node)==='Retry').props.onClick()
 assert.equal(retried,1)
 assert.equal(h.render({status:'ready'}),null)
 assert.equal(h.render(),null)
 h.unmount()
 assert.equal(h.timers,0)
})

test('genuine errors are actionable immediately, even with posts already loaded',()=>{
 const h=statusHarness()
 h.render()
 for(const [state,expected] of [
  [{status:'offline'},/Offline.*Retry/],
  [{status:'offline',loaded:true},/Showing last loaded data.*Retry/],
  [{profile:'missing'},/profile is temporarily unavailable.*Retry/],
  [{profile:'retry'},/interrupted.*Retry/],
  [{status:'retry'},/interrupted.*Retry/],
 ]){
  const view=h.render(state)
  assert.equal(view.props.role,'status')
  assert.match(text(view),expected)
  assert.equal(h.timers,0)
 }
 h.navigator.onLine=false
 assert.match(text(h.render({auth:true})),/Offline/)
})

test('Home prioritizes only the signed-in viewer’s preview and labels cached content',()=>{
 const render=new Function('w','bu','Oh',[
  'const e_=0,Qb=0,a_=0,Sy=0,h_=0,l_=0,Ch=0,mmTheme=0,mmPendingPanel=0,mmStartupStatus=0;',
  slice('function mmQuickFeedCards(','function GS(){'),
  'return {shell:mmStartupShell,placeholder:mmFeedPlaceholder,cards:mmQuickFeedCards}'
 ].join('\n'))(w,()=>'',()=>{})
 const preview={viewer:'owner',posts:[{id:'1',actor:'owner',body:'My recent post'}],people:[]}
 const select=(uid,page='Home')=>render.shell({uid,page,preview,status:'loading'}).children[1].children[1].children[2]
 assert.equal(select('owner').tag,render.cards)
 assert.equal(select('other').tag,render.placeholder)
 assert.equal(select(null).tag,render.placeholder)
 assert.equal(select('owner','Messages').tag,render.placeholder)
 assert.equal(render.placeholder({home:true}).props['aria-busy'],true)
 assert.doesNotMatch(text(render.cards({preview})),/Syncing|Updating|Retry|Your recent posts/)
 assert.match(text(render.cards({preview:{...preview,cached:true}})),/Your recent posts.*My recent post/)
})

function stalled(at){
 const uid='member-a',own={id:uid,username:'member'},effects=[],reads=[],writes=[],requests=[]
 let db={users:[],rows:[]}
 const be={useState:x=>[x,()=>{}],useEffect:fn=>effects.push(fn)}
 const channel={on(){return this},subscribe(){return this}}
 const client={channel:()=>channel,removeChannel(){}}
 const target={addEventListener(){},removeEventListener(){},hidden:false}
 const read=(kind,signal,data)=>{
  reads.push(kind)
  if(kind!==at||requests.length)return Promise.resolve(data)
  requests.push(signal)
  return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('retry')),{once:true}))
 }
 const dm=new Function('be','w','Ze','document','window','navigator','mmLite','mmSlowConnection',
  'mmOwnProfile','Sh','mmReadOutbox','mmReleaseAccepted',
  slice('function dmLive(','function mmPendingPanel(')+';return dmLive')(
   be,w,client,target,target,{onLine:true},false,()=>false,
   (_,__,signal)=>read('profile',signal,{data:own}),signal=>read('feed',signal,{users:[own],rows:[{id:'post'}]}),
   ()=>[],()=>true)
 const api=dm(uid,false,db,next=>{db=typeof next==='function'?next(db):next;writes.push(db)},()=>{})
 const stop=effects[0]()
 return {api,reads,requests,writes,stop,get db(){return db}}
}

for(const step of ['profile','feed']) test('manual retry cancels a stalled '+step+' read and starts one fresh sync',async()=>{
 const h=stalled(step)
 try{
  await tick()
  h.api.retryLoad()
  h.api.retryLoad()
  assert.equal(h.requests[0].aborted,true)
  await tick()
  await new Promise(r=>setTimeout(r,20))
  assert.deepEqual(h.reads,step==='profile'?['profile','profile','feed']:['profile','feed','feed'])
  assert.deepEqual(h.db.rows,[{id:'post'}])
 }finally{h.stop()}
})
test('no queued manual retry can write data after sign-out',async()=>{
 const h=stalled('profile')
 h.api.retryLoad()
 h.stop()
 await tick()
 assert.deepEqual(h.writes,[])
 assert.deepEqual(h.reads,['profile'])
})
