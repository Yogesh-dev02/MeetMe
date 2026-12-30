import fs from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'

const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8')
const worker=fs.readFileSync(new URL('../media-worker.js',import.meta.url),'utf8')
const code=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i);return html.slice(i,j)}
const id=n=>String(n).padStart(8,'0')+'-1111-4111-8111-111111111111'
const uid=id(1),peer=id(2)
const post=(n,actor=uid)=>({id:id(n),actor,kind:'post',body:'Caption '+n,created_at:new Date(10000*n).toISOString()})
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
const moduleText=code('const mmHomeKey=', 'function mmPrivateSrc(')+code('function mmQuickFeed(','function mmQuickFeedCards(')
function setup(){
 const map=new Map(),effects=[],storage={getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
 const be={useMemo:fn=>fn(),useState:v=>[v,()=>{}],useEffect:fn=>effects.push(fn)}
 let requests=0,complete
 const mmVault={createSignedUrl:()=>{requests++;return Promise.resolve({data:{signedUrl:'one-use-fixture'}})}}
 const context={createElement:()=>({getContext:()=>({drawImage(){}}),toDataURL:()=>'data:image/jpeg;base64,AABB'})}
 const load=()=>new Promise(resolve=>{complete=resolve})
 const api=new Function('mmUUID','localStorage','mmVault','be','navigator','Ze','mmLoadQuickFeed','document','Hh','mmSlowConnection',moduleText+
  ';return {login:mmHomeLogin,read:mmHomeRead,write:mmHomeWrite,thumb:mmHomeThumbnail,render:mmQuickFeed,sign:mmFeedSign,key:mmHomeKey}')(uuid,storage,mmVault,be,{onLine:true},{},load,context,'photos/',()=>false)
 return {...api,storage,map,effects,get requests(){return requests},finish:x=>complete(x)}
}
test('authenticated Home has actual own content on its first render with no network result',()=>{
 const a=setup();a.login(uid);a.write(uid,[post(3),post(9),post(7),post(4)])
 const result=a.render(uid,false,true)
 assert.equal(result.cached,true);assert.deepEqual(result.posts.map(x=>x.id),[id(9),id(7),id(4)])
 assert.equal(a.requests,0)
 assert.equal(a.render(uid,true,true),null)
 assert.equal(a.render(uid,false,false),null)
 assert.equal(a.render(peer,false,true),null)
})
test('only small author excerpts and thumbnails survive, never other members, messages, songs, or links',()=>{
 const a=setup();a.login(uid)
 a.write(uid,[{...post(7),body:'x'.repeat(2000),media:'photos/'+uid+'/private/file.jpeg',song:{path:'track.wav'}},post(8,peer),{...post(9),kind:'message',body:'private message'},{...post(5),kind:'story'}])
 a.thumb(id(7),'photos/'+peer+'/private/file.jpeg',{naturalWidth:1280,naturalHeight:720})
 assert.equal(a.read(uid).posts[0].thumb,'')
 a.thumb(id(7),'photos/'+uid+'/private/file.jpeg',{naturalWidth:1280,naturalHeight:720})
 assert.equal(a.read(uid).posts[0].thumb,'data:image/jpeg;base64,AABB')
 assert.equal(a.read(uid).posts[0].body.length,320)
 assert.equal(a.read(uid).posts.length,1)
 assert.doesNotMatch(a.map.get(a.key),/track.wav|private|Caption 8|story|signedUrl/)
 a.write(uid,[]);assert.equal(a.read(uid),null)
})
test('session switch, expired snapshot, invalid data and disabled storage return no cache',()=>{
 const a=setup();a.login(uid);a.write(uid,[post(3)])
 a.login(peer);assert.equal(a.read(peer),null);assert(!a.map.has(a.key))
 a.login(uid);a.write(uid,[post(5)]);a.login(null);assert(!a.map.has(a.key))
 a.login(uid);a.write(uid,[post(3)])
 const bad=JSON.parse(a.map.get(a.key));bad.at=Date.now()-7*3600000;a.map.set(a.key,JSON.stringify(bad))
 assert.equal(a.read(uid),null);a.map.set(a.key,'{broken');assert.equal(a.read(uid),null)
 a.storage.getItem=()=>{throw Error('blocked')};a.storage.setItem=()=>{throw Error('quota')}
 a.login(uid);a.write(uid,[post(8)]);assert.equal(a.read(uid),null)
})
test('delayed response from previous viewer cannot repopulate storage',async()=>{
 const a=setup();a.login(uid);a.render(uid,false,true)
 const clean=a.effects[0]();clean();a.login(peer);a.finish({posts:[post(4)],people:[]})
 await new Promise(r=>setImmediate(r))
 assert(!a.map.has(a.key))
})
test('private image signs once during handover, and signs again on user change',async()=>{
 const a=setup();a.login(uid);await Promise.all([a.sign('p'),a.sign('p')]);assert.equal(a.requests,1)
 a.login(peer);await a.sign('p');assert.equal(a.requests,2)
})
test('first eligible post is available before profile enrichment finishes',async()=>{
 const loader=new Function('mmUUID','mmUnpack',code('async function mmLoadQuickFeed(','function mmQuickFeed(')+';return mmLoadQuickFeed')(uuid,x=>x)
 let resolve,early
 const steps=[{data:[{actor:peer,kind:'block',target:uid}],count:1},{data:[post(3),post(5,peer)]},new Promise(r=>{resolve=r})]
 const client={from(){const q={abortSignal:()=>steps.shift()};for(const method of ['select','in','or','order','limit','eq'])q[method]=()=>q;return q}}
 const request=loader(client,uid,new AbortController().signal,x=>early=x)
 await new Promise(r=>setImmediate(r));assert.deepEqual(early.posts,[post(3)]);assert.deepEqual(early.people,[])
 resolve({data:[{id:uid}]});assert.deepEqual((await request).people,[{id:uid}])
})
test('cached public shell resolves before a stalled refresh, uncached and private requests never receive it',async()=>{
 const source=worker.slice(worker.lastIndexOf("self.addEventListener('fetch'"))
 let listener,refresh,requests=0
 const network=new Promise(r=>{refresh=r})
 const self={addEventListener:(_,fn)=>listener=fn}
 new Function('self','mmShellRequest','mmFetchShell','caches','mmShellCache','mmShellRoot',source)(self,x=>x==='home',()=>{requests++;return network},{open:async()=>({match:async()=>'cached HTML'})},'cache',{href:'/'})
 let page
 const event={request:'api',waitUntil(){},respondWith:p=>page=p}
 listener(event);assert.equal(requests,0);assert.equal(page,undefined)
 listener({...event,request:'home'})
 assert.equal(await Promise.race([page,new Promise(r=>setImmediate(()=>r('delayed')))]),'cached HTML')
 assert.equal(requests,1);refresh('new HTML')
})
test('previous feed IDs and access rules return together before the latest query completes',async()=>{
 const loader=new Function('mmUUID','mmUnpack',code('async function mmLoadQuickFeed(','function mmQuickFeed(')+';return mmLoadQuickFeed')(uuid,x=>x)
 const blocked=id(8),stranger=id(6)
 const rows=[{kind:'follow',actor:peer,target:uid},{kind:'follow',actor:blocked,target:uid},{kind:'block',actor:uid,target:blocked},post(8,blocked),post(6,stranger),post(2,peer),post(4,peer)]
 const hints=[id(2),id(6),id(8),'bad)']
 for(const complete of [true,false]){
  let resolve,early,query
  const steps=[{data:rows,count:rows.length+(complete?0:1)},new Promise(r=>{resolve=r})]
  const client={from(){const q={abortSignal:()=>steps.shift(),or:s=>{query=s;return q}};for(const method of ['select','in','order','limit','eq'])q[method]=()=>q;return q}}
  const request=loader(client,uid,new AbortController().signal,x=>early=x,hints)
  await new Promise(r=>setImmediate(r))
  assert(!query.includes('bad)'));assert(query.includes('kind.in.(follow,block)')&&query.includes('kind.eq.post'))
  assert.deepEqual(early?.posts,complete?[post(2,peer)]:undefined)
  resolve({data:[]});assert.deepEqual((await request).posts,[])
 }
})
test('post ID hints exclude text and links and clear on logout',()=>{
 const storage=new Map()
 const api=new Function('mmUUID','localStorage',code('const mmHomeKey=','function mmPrivateSrc(')+';return {login:mmHomeLogin,remember:mmRememberIds,recent:mmRecentIds}')(uuid,{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)})
 api.login(uid);api.remember(uid,[{...post(3,peer),media:'secret-media'},post(4),{...post(6),kind:'message'}])
 assert.deepEqual(api.recent(uid),[id(3),id(4)])
 assert.doesNotMatch(JSON.stringify([...storage]),/secret-media|Caption/)
 api.login(peer);assert.deepEqual(api.recent(peer),[])
 api.login(null);assert.equal(storage.size,0)
})
test('private previews share a single batch and fall back if a path is missing',async()=>{
 const urls=['a.jpg','b.jpeg','c.png'].map(name=>peer+'/private/'+name)
 let batches=0,singles=0
 const vault={createSignedUrls:async paths=>{batches++;return {data:[{path:paths[1],signedUrl:'B'},{path:paths[0],signedUrl:'A'}]}},createSignedUrl:async()=>{singles++;return {data:{signedUrl:'C'}}}}
 const api=new Function('mmUUID','mmVault','mmLocked','Kh','Hh',code('const mmHomeKey=','function mmPrivateSrc(')+';mmHomeViewer="'+uid+'";return {prime:mmPrimeFeedImages,sign:mmFeedSign}')(uuid,vault,()=>true,()=>false,'photos/')
 const posts=urls.map((p,i)=>({...post(i+1,peer),media:'photos/'+p}))
 api.prime(uid,posts);api.prime(uid,posts)
 const results=await Promise.all(urls.map(api.sign));assert.deepEqual(results.map(r=>r.data.signedUrl),['A','B','C'])
 assert.equal(batches,1);assert.equal(singles,1)
})
