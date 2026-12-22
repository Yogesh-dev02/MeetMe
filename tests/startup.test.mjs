import fs from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const isolated=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)+a.length));
const makeHarness=(uid='member-a')=>{
 let db={users:[],rows:[]},cleanup,profileResolve,feedResolve;
 let fullStarted=0,queryCount=0;const changes=[];
 const effects=[];
 const ref=x=>({current:x});
 const be={useState:v=>[v,()=>{}],useEffect:cb=>effects.push(cb)};
 const w={useRef:ref};
 const channel={on(){return this},subscribe(){return this}};
 const Ze={channel:()=>channel,removeChannel:()=>{}};
 const doc={hidden:false,addEventListener(){},removeEventListener(){}};
 const win={addEventListener(){},removeEventListener(){}};
 const own=()=>{queryCount++;return new Promise(r=>profileResolve=r)};
 const full=()=>{fullStarted++;return new Promise(r=>feedResolve=r)};
 const dm=new Function('be','w','Ze','document','window','navigator','mmLite','mmSlowConnection','mmOwnProfile','Sh','mmHiddenAlert','dmRead','dmPatch','dmKey','dmCommit','mmReadExtra','mmReadOutbox','mmRemoveOutbox','mmReleaseAccepted',
 isolated('function dmLive(','function mmStartupStatus(')+';return dmLive')(be,w,Ze,doc,win,{onLine:true},true,()=>true,own,full,()=>{},r=>r,(d,r)=>d,()=>'',()=>{},x=>x,()=>[],()=>{},()=>true);
 dm(uid,false,db,next=>{db=typeof next==='function'?next(db):next;changes.push(db)},()=>{});
 cleanup=effects[0]();
 return {get db(){return db},changes,get fullStarted(){return fullStarted},get queryCount(){return queryCount},resolveOwn:r=>profileResolve(r),resolveFull:r=>feedResolve(r),stop:cleanup};
};
const tick=()=>new Promise(r=>setImmediate(r));
test('own profile arrives and renders before the full community query finishes',async()=>{
 const h=makeHarness();
 try{
  assert.equal(h.queryCount,1);assert.equal(h.fullStarted,0);
  const own={id:'member-a',username:'member'};
  h.resolveOwn({data:own,error:null});await tick();
  assert.deepEqual(h.db,{users:[own],rows:[]});assert.equal(h.fullStarted,1);
  h.resolveFull({users:[own],rows:[{id:'p'}]});await tick();
  assert.equal(h.db.rows.length,1);
 }finally{h.stop()}
});
test('old profile requests cannot populate data after sign-out or account switch',async()=>{
 const h=makeHarness();h.stop();
 h.resolveOwn({data:{id:'member-a',username:'member'},error:null});await tick();
 assert.equal(h.fullStarted,0);assert.equal(h.changes.length,0);
});
test('own profile request is scoped to signed-in member and abortable',()=>{
 const fields='id,username,full_name,avatar,bio,location';
 const fn=new Function('mmProfileFields',isolated('function mmOwnProfile(','async function Sh(')+';return mmOwnProfile')(fields);
 const calls=[],signal=new AbortController().signal;
 const q={select(a){calls.push(['select',a]);return this},eq(a,b){calls.push(['eq',a,b]);return this},abortSignal(a){calls.push(['signal',a]);return this},maybeSingle(){return 'result'}};
 assert.equal(fn({from(a){calls.push(['table',a]);return q}},'member-a',signal),'result');
 assert.deepEqual(calls,[['table','profiles'],['select',fields],['eq','id','member-a'],['signal',signal]]);
});
test('slow-network detection and startup screen are designed for nonblocking use',()=>{
 const detect=connection=>new Function('navigator',isolated('function mmSlowConnection(','function mmOwnProfile(')+';return mmSlowConnection')({connection})();
 assert.equal(detect({effectiveType:'2g'}),true);
 assert.equal(detect({effectiveType:'4g',downlink:12}),false);
 assert.equal(detect({saveData:true}),true);
 assert.ok(!html.includes('Loading your profile…'));
 assert.ok(html.includes('w.createElement(mmStartupShell'));
 assert.ok(html.includes('sessionUID.current!==next'));
});
test('offline cache intercepts public app navigation, not API, APK, or arbitrary paths',()=>{
 const worker=fs.readFileSync(new URL('../media-worker.js',import.meta.url),'utf8');
 const extract=worker.slice(worker.indexOf('function mmShellRequest('),worker.indexOf('async function mmFetchShell('));
 const allowed=(scope,url,mode='navigate',method='GET')=>new Function('mmShellRoot',extract+';return mmShellRequest')(new URL(scope))({url,mode,method});
 const root='https://meetme-community.pages.dev/';
 assert.equal(allowed(root,root),true);
 assert.equal(allowed(root,root+'index.html'),true);
 assert.equal(allowed(root,root+'release.json'),false);
 assert.equal(allowed(root,root+'Meet-Me-1.3.apk'),false);
 assert.equal(allowed(root,root+'?code=anything'),false);
 assert.equal(allowed(root,root,'cors'),false);
 assert.equal(allowed(root,'https://example.com/'),false);
 assert.equal(allowed('https://example.com/meet-me/','https://example.com/meet-me/'),true);
});
