import fs from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const extract=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)+a.length));
const uid='11111111-1111-4111-8111-111111111111',peer='22222222-2222-4222-8222-222222222222';
const store=()=>{const map=new Map();return {get length(){return map.size},key:i=>[...map.keys()][i],getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}};
const tick=()=>new Promise(r=>setImmediate(r));
const own={id:uid,username:'fixture'};
const helpers=(storage,navigator)=>new Function('localStorage','navigator','dmRead','dmKey',extract('const mmOutboxLimit=','function dmLive(')+';return {mmReadOutbox,mmSaveOutbox,mmClearOutbox,mmOutboxValid,mmOutboxTransient,dmCommit}')(storage,navigator,r=>({type:'text',text:r.body}),m=>[...m].sort().join(','));
function harness({storage=store(),online=true,clientError=null,server=new Map()}={}){
 const nav={onLine:online},h=helpers(storage,nav),listeners=new Map(),effects=[];
 let db={users:[],rows:[]},writes=[],notice=[],state=[],calls=0;
 const document={hidden:false,addEventListener(){},removeEventListener(){}};
 const window={addEventListener:(n,fn)=>listeners.set(n,fn),removeEventListener:n=>listeners.delete(n)};
 const w={useRef:current=>({current})};
 const be={useState:v=>{const i=state.length;state.push(v);return [v,x=>{state[i]=typeof x==='function'?x(state[i]):x}]},useEffect:cb=>effects.push(cb)};
 const channel={on(){return this},subscribe(){return this}};
 const client={channel:()=>channel,removeChannel(){},from(){
  let row,filters={};
  const q={insert(x){row=x;return q},select(){return q},abortSignal(){return q},eq(k,v){filters[k]=v;return q},async single(){
   if(row){writes.push(row);calls++;
    if(clientError&&calls===1)return {error:clientError};
    if(server.has(row.id))return {error:{code:'23505'}};
    const saved={...row,created_at:new Date().toISOString()};server.set(row.id,saved);return {data:saved}
   }
   return {data:server.get(filters.id)}
  }};return q
 }};
 const code=extract('function dmLive(','function mmPendingPanel(');
 const func=new Function('be','w','Ze','document','window','navigator','mmLite','mmSlowConnection','mmOwnProfile','Sh','mmHiddenAlert','dmRead','dmPatch','dmKey','mmReadExtra','mmUnpack','mmOutboxLimit','mmReadOutbox','mmSaveOutbox','mmRemoveOutbox','mmOutboxPrefix','mmOutboxValid','mmOutboxTransient','dmCommit','mmReleaseAccepted',code+';return dmLive')(
 be,w,client,document,window,nav,true,()=>true,async()=>({data:own}),async()=>({users:[own],rows:[...server.values()]}),()=>{},r=>({type:'text',text:r.body}),(d,r)=>({...d,rows:[r,...d.rows.filter(x=>x.id!==r.id)]}),m=>[...m].sort().join(','),x=>x,x=>x,24,h.mmReadOutbox,h.mmSaveOutbox,(u,i)=>storage.removeItem('meet-outbox-v1:'+u+':'+i),'meet-outbox-v1:',h.mmOutboxValid,h.mmOutboxTransient,h.dmCommit,()=>true);
 const api=func(uid,false,db,x=>{db=typeof x==='function'?x(db):x},x=>notice.push(x));
 const stop=effects[0]();
 return {api,stop,storage,server,writes,notice,h,get db(){return db},get queue(){return state[0]},event:(name)=>{nav.onLine=name==='online';listeners.get(name)?.()}};
}
test('offline text message and text post are stored, not reported sent, and delivered on reconnect',async()=>{
 const x=harness({online:false});
 try{
  assert.equal(x.api.send('fixture message',[uid,peer]),true);
  assert.equal(x.api.post('fixture post'),true);
  assert.equal(x.writes.length,0);
  assert.equal(x.h.mmReadOutbox(uid).length,2);
  assert.ok(x.queue.every(r=>r.delivery==='waiting'));
  x.event('online');await tick();await tick();
  assert.equal(x.writes.length,2);
  assert.equal(x.server.size,2);
  assert.equal(x.h.mmReadOutbox(uid).length,0);
  assert.equal(x.db.rows.length,2);
 }finally{x.stop()}
});
test('pending text survives app recreation, remains account scoped, and is not duplicated',async()=>{
 const storage=store(),server=new Map(),a=harness({online:false,storage,server});
 assert.equal(a.api.send('persist me',[uid,peer]),true);
 const id=a.h.mmReadOutbox(uid)[0].id;a.stop();
 assert.deepEqual(a.h.mmReadOutbox(peer),[]);
 const b=harness({storage,server});
 try{await tick();await tick();assert.equal(b.writes[0].id,id);assert.equal(server.size,1);assert.equal(b.h.mmReadOutbox(uid).length,0)}finally{b.stop()}
});
test('network failure keeps exactly the same item pending; reconnect retries',async()=>{
 const x=harness({clientError:{code:'',message:'Failed to fetch'}});
 try{await tick();assert.equal(x.api.send('retry me',[uid,peer]),true);await tick();assert.equal(x.queue[0].delivery,'waiting');const id=x.queue[0].id;x.event('offline');x.event('online');await tick();await tick();assert.equal(x.writes.length,2);assert.equal(x.writes[1].id,id);assert.equal(x.server.size,1)}finally{x.stop()}
});
test('permission rejection stays failed and requires manual action',async()=>{
 const x=harness({clientError:{code:'42501',message:'row-level security permission denied'}});
 try{await tick();x.api.post('private fixture');await tick();assert.equal(x.queue[0].delivery,'failed');x.event('offline');x.event('online');await tick();assert.equal(x.writes.length,1);x.api.discard(x.queue[0].id);assert.equal(x.h.mmReadOutbox(uid).length,0)}finally{x.stop()}
});
test('signout removes only that account, and queue is bounded',()=>{
 const x=harness({online:false});
 try{for(let i=0;i<24;i++)assert.equal(x.api.post('post '+i),true);assert.equal(x.api.post('overflow'),false);assert.equal(x.h.mmReadOutbox(uid).length,24);x.h.mmClearOutbox(uid);assert.equal(x.h.mmReadOutbox(uid).length,0);assert.equal(x.writes.length,0)}finally{x.stop()}
});
test('idempotent retry accepts an existing exact server row, not another body',async()=>{
 const storage=store(),server=new Map(),a=harness({online:false,storage,server});
 try{
  a.api.post('already saved');const row=a.h.mmReadOutbox(uid)[0];
  const existing={...row};
  const makeClient=body=>({from(){let inserted=false;const q={insert(){inserted=true;return q},select(){return q},abortSignal(){return q},eq(){return q},single:async()=>inserted?{error:{code:'23505'}}:{data:{...existing,body}}};return q}});
  const signal=new AbortController().signal;
  assert.equal((await a.h.dmCommit(makeClient(row.body),row,signal)).id,row.id);
  await assert.rejects(a.h.dmCommit(makeClient('different'),row,signal),{code:'23505'});
 }finally{a.stop()}
});
test('2 GB memory hint uses Lite feed batch, not hundreds of simultaneously rendered cards',()=>{
 const declaration=html.match(/const mmLite=[^;\n]+/)[0];
 const navigator={userAgent:'Android',deviceMemory:2,hardwareConcurrency:4};
 const lite=new Function('navigator','mmSlowConnection',declaration+';return mmLite')(navigator,()=>false);
 assert.equal(lite,true);
 const rendered=[],w={Fragment:'fragment',createElement:(...a)=>a},be={useState:n=>[n,()=>{}]};
 const render=new Function('w','be','mmLite',extract('function mmPostList(','function mmGallery(')+';return mmPostList')(w,be,lite);
 render({posts:Array.from({length:600},(_,i)=>i),card:p=>rendered.push(p)});
 assert.equal(rendered.length,8);
});
