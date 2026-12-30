import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const code=html.slice(html.indexOf('async function mmLoadQuickFeed('),html.indexOf('function mmQuickFeed('));
const uid='11111111-1111-4111-8111-111111111111';
const follower='22222222-2222-4222-8222-222222222222';
const blocked='33333333-3333-4333-8333-333333333333';
const stranger='44444444-4444-4444-8444-444444444444';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const load=new Function('mmUUID','mmUnpack','mmProfileFields',code+';return mmLoadQuickFeed')(uuid,row=>row,'id,username,full_name,avatar,bio,location');
const relation=[{kind:'follow',actor:follower,target:uid},{kind:'follow',actor:blocked,target:uid},{kind:'block',actor:blocked,target:uid},{kind:'follow',actor:uid,target:stranger}];
const post=actor=>({kind:'post',id:actor,actor,body:'fixture'});
function mock({edges=relation,count=edges.length,rows=[post(uid),post(follower),post(blocked),post(stranger)],error=null}={}){
 const calls=[];let n=0;
 const client={from(table){
  const index=n++;const chain={};
  for(const method of ['select','in','or','limit','order','eq'])chain[method]=(...args)=>{calls.push({table,method,args});return chain};
  chain.abortSignal=()=>Promise.resolve(index===0?{data:edges,count,error}:index===1?{data:rows,error:null}:{data:[{id:uid},{id:follower},{id:stranger}],error:null});
  return chain;
 }};
 return {client,calls};
}
test('fast feed only requests and renders the existing allowed audience',async()=>{
 const {client,calls}=mock();
 const result=await load(client,uid,new AbortController().signal);
 assert.deepEqual(result.posts.map(x=>x.actor),[uid,follower]);
 assert.deepEqual(result.people.map(x=>x.id),[uid,follower]);
 assert.deepEqual(calls.find(x=>x.method==='in'&&x.args[0]==='actor').args[1],[uid,follower]);
 assert.equal(calls.find(x=>x.method==='limit'&&x.args[0]===6).args[0],6);
 assert.ok(calls.some(x=>x.method==='or'&&x.args[0].includes(uid)));
});
test('preview fails closed if any relationships are missing',async()=>{
 const {client,calls}=mock({count:relation.length+1});
 const result=await load(client,uid,new AbortController().signal);
 assert.deepEqual(result,{posts:[],people:[]});
 assert.ok(!calls.some(x=>x.method==='eq'&&x.args[0]==='kind'));
});
test('invalid viewer or aborted request cannot load posts',async()=>{
 const {client,calls}=mock();const controller=new AbortController();controller.abort();
 assert.deepEqual(await load(client,uid,controller.signal),{posts:[],people:[]});
 assert.deepEqual(await load(client,'invalid',new AbortController().signal),{posts:[],people:[]});
 assert.equal(calls.length,0);
});
test('relationship errors never fetch posts',async()=>{
 const {client,calls}=mock({error:Error('offline')});
 await assert.rejects(load(client,uid,new AbortController().signal),/offline/);
 assert.ok(!calls.some(x=>x.method==='eq'&&x.args[0]==='kind'));
});
test('home preview is independent of complete sync and account scoped',()=>{
 assert.match(html,/preview\?\.viewer!==uid/);
 assert.match(html,/quickFeed=mmQuickFeed\(g,f,authReady&&!!g&&G!=='New password'&&!fast\.loaded\)/);
 assert.match(html,/S==='Home'&&V==='For you'&&quickFeed\?\.posts\.length/);
});
