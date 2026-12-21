// Supabase Edge Function "meet-push". Use verify_jwt = false.
// Device requests verify Supabase Auth here. The database webhook uses a separate secret.
import {createClient} from "npm:@supabase/supabase-js@2"
import webpush from "npm:web-push@3.6.7"
const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}})
const origin="https://meetme-community.pages.dev"
const allowed=[origin,"https://yogesh-dev02.github.io",...(Deno.env.get("MEET_WEB_ORIGINS")||"").split(",").map(x=>x.trim()).filter(Boolean)]
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store"}

function valid(endpoint:string){
 if(typeof endpoint!=="string"||endpoint.length>2048)return false
 try{
  const url=new URL(endpoint)
  if(url.protocol!=="https:"||url.username||url.password||url.port||url.hash)return false
  const h=url.hostname
  return h==="fcm.googleapis.com"||h==="updates.push.services.mozilla.com"||h==="web.push.apple.com"||h.endsWith(".push.apple.com")||h.endsWith(".notify.windows.com")||h.endsWith(".notify.windows.net")
 }catch{return false}
}
async function send(device:{endpoint:string,subscription_keys:any},keys:{publicKey:string,privateKey:string},topic:string,notice?:{sender?:string,preview?:string}){
 const endpoint=device.endpoint
 if(!valid(endpoint))throw new Error("Invalid push provider")
 const sub=device.subscription_keys
 const payload={topic,
  ...((topic==="message"||topic==="call")&&notice?{
   sender:typeof notice.sender==="string"?notice.sender.slice(0,60):"",
   preview:typeof notice.preview==="string"?notice.preview.slice(0,140):""
  }:{})
 }
 const options={TTL:topic==="call"?35:3600,urgency:"high" as const,vapidDetails:{subject:origin+"/",publicKey:keys.publicKey,privateKey:keys.privateKey}}
 const packet=webpush.generateRequestDetails({endpoint,keys:sub||undefined},sub?JSON.stringify(payload):null,options)
 const headers=new Headers(packet.headers as Record<string,string>)
 headers.delete("content-length")
 const result=await fetch(endpoint,{method:"POST",headers,body:packet.body?new Uint8Array(packet.body):new Uint8Array(),redirect:"error",signal:AbortSignal.timeout(8000)})
 await result.body?.cancel()
 if(result.status===404||result.status===410){await db.from("mm_push_devices").delete().eq("endpoint",endpoint);throw new Error("Subscription expired")}
 else if(!result.ok)throw new Error("Delivery failed")
}
// Android FCM uses the same private device table and existing database trigger.
const nativePrefix="native-fcm:"
function validNative(token:unknown):token is string{
 return typeof token==="string"&&/^[A-Za-z0-9_:-]{30,2000}$/.test(token)
}
function base64url(bytes:Uint8Array){
 return btoa(String.fromCharCode(...bytes)).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_")
}
const encode=(value:unknown)=>base64url(new TextEncoder().encode(JSON.stringify(value)))
let fcmCache:{token:string,project:string,expires:number}|null=null
let fcmPending:Promise<{token:string,project:string,expires:number}>|null=null
async function fcmAuth(){
 if(fcmCache&&fcmCache.expires>Date.now()+60000)return fcmCache
 if(fcmPending)return await fcmPending
 fcmPending=(async()=>{
  const raw=Deno.env.get("MEET_FCM_SERVICE_ACCOUNT")
  if(!raw)throw new Error("FCM not configured")
  const service=JSON.parse(raw)
  if(typeof service.project_id!=="string"||!/^[a-z0-9][a-z0-9-]{4,61}[a-z0-9]$/.test(service.project_id)||typeof service.client_email!=="string"||typeof service.private_key!=="string")throw new Error("Invalid FCM config")
  const key=Uint8Array.from(atob(service.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,"")),c=>c.charCodeAt(0))
  const privateKey=await crypto.subtle.importKey("pkcs8",key,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"])
  const now=Math.floor(Date.now()/1000),unsigned=encode({alg:"RS256",typ:"JWT"})+"."+encode({iss:service.client_email,scope:"https://www.googleapis.com/auth/firebase.messaging",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600})
  const signature=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",privateKey,new TextEncoder().encode(unsigned))
  const assertion=unsigned+"."+base64url(new Uint8Array(signature))
  const result=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion}),redirect:"error",signal:AbortSignal.timeout(8000)})
  if(!result.ok){await result.body?.cancel();throw new Error("FCM OAuth failed")}
  const data=await result.json()
  if(typeof data.access_token!=="string")throw new Error("FCM OAuth token missing")
  return {token:data.access_token,project:service.project_id,expires:Date.now()+Math.min(3600,Number(data.expires_in)||3600)*1000}
 })()
 try{fcmCache=await fcmPending;return fcmCache}finally{fcmPending=null}
}
const nativeTopics=new Set(["message","photo","video","music","file","call","reaction","like","comment","follow","block","test","activity"])
async function sendNative(device:{endpoint:string,member:string},topic:string){
 const token=device.endpoint.slice(nativePrefix.length)
 if(!device.endpoint.startsWith(nativePrefix)||!validNative(token))throw new Error("Invalid device")
 const auth=await fcmAuth(),kind=nativeTopics.has(topic)?topic:"activity"
 // Data-only notification; recipient and generic category only, no private text or names.
 const reply=await fetch("https://fcm.googleapis.com/v1/projects/"+auth.project+"/messages:send",{method:"POST",headers:{Authorization:"Bearer "+auth.token,"Content-Type":"application/json"},body:JSON.stringify({message:{token,data:{member:device.member,topic:kind},android:{priority:"HIGH",ttl:kind==="call"?"35s":"3600s"}}}),redirect:"error",signal:AbortSignal.timeout(8000)})
 if(!reply.ok){
  const data=await reply.json().catch(()=>null)
  if(data?.error?.details?.some((detail:any)=>detail.errorCode==="UNREGISTERED"))await db.from("mm_push_devices").delete().eq("endpoint",device.endpoint).eq("member",device.member)
  if(reply.status===401)fcmCache=null
  throw new Error("FCM delivery failed")
 }
 await reply.body?.cancel()
}
Deno.serve(async(req)=>{
 const requestOrigin=req.headers.get("origin")
 const responseHeaders={...headers,"Access-Control-Allow-Origin":requestOrigin&&allowed.includes(requestOrigin)?requestOrigin:origin,"Vary":"Origin"}
 const reply=(data:object,status=200)=>Response.json(data,{headers:responseHeaders,status})
 if(requestOrigin&&!allowed.includes(requestOrigin))return reply({},403)
 if(req.method==="OPTIONS")return new Response(null,{headers:responseHeaders})
 if(req.method!=="POST")return reply({},405)
 try{
  const hook=req.headers.get("x-mm-hook")
  const body=await req.json()
  if(!hook&&body.action==="login"){
   const name=body.username
   if(typeof name!=="string"||!/^[a-z0-9_][a-z0-9_.]{1,38}[a-z0-9_]$/.test(name)||typeof body.password!=="string"||body.password.length>4096)return reply({},400)
   const {data:profile,error:lookup}=await db.from("profiles").select("id").eq("username",name).maybeSingle()
   if(lookup)return reply({},503)
   let email="unknown-"+crypto.randomUUID()+"@example.invalid"
   if(profile){
    const {data}=await db.auth.admin.getUserById(profile.id)
    if(data?.user?.email)email=data.user.email
   }
   const login=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}})
   const {data,error}=await login.auth.signInWithPassword({email,password:body.password})
   if(error?.status===429)return reply({},429)
   if(error||!data.session||data.user?.id!==profile?.id)return reply({},401)
   return reply({access_token:data.session.access_token,refresh_token:data.session.refresh_token})
  }
  let uid=""
  if(!hook){
   const token=req.headers.get("Authorization")?.replace(/^Bearer /i,"")
   if(!token)return reply({},401)
   const {data,error}=await db.auth.getUser(token)
   if(error||!data.user)return reply({},401)
   uid=data.user.id
  }
  if(!hook&&body.action==="turn"){
 const id=Deno.env.get('TURN_KEY_ID'),token=Deno.env.get('TURN_KEY_API_TOKEN')
 if(!id||!token)return reply({},503)
 try{
 const r=await fetch('https://rtc.live.cloudflare.com/v1/turn/keys/'+encodeURIComponent(id)+'/credentials/generate-ice-servers',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({ttl:3600}),signal:AbortSignal.timeout(4500)})
 if(!r.ok)return reply({},502)
 const result=await r.json()
 if(!Array.isArray(result.iceServers))return reply({},502)
 return reply({iceServers:result.iceServers})
 }catch{return reply({},502)}
  }
  if(!hook&&["native_add","native_remove","native_test"].includes(body.action)){
   if(!validNative(body.token))return reply({},400)
   const endpoint=nativePrefix+body.token
   if(body.action==="native_remove"){
    const {error}=await db.from("mm_push_devices").delete().eq("member",uid).eq("endpoint",endpoint)
    return reply({ok:!error},error?503:200)
   }
   if(!Deno.env.get("MEET_FCM_SERVICE_ACCOUNT"))return reply({error:"native_push_unconfigured"},503)
   if(body.action==="native_test"){
    const {data}=await db.from("mm_push_devices").select("endpoint,member").eq("member",uid).eq("endpoint",endpoint).maybeSingle()
    if(!data)return reply({},404)
    await sendNative(data,"test")
    return reply({ok:true})
   }
   const {count,error:countErr}=await db.from("mm_push_devices").select("*",{count:"exact",head:true}).eq("member",uid)
   if(countErr)return reply({},503)
   if(Number(count)>=10){const {data}=await db.from("mm_push_devices").select("endpoint").eq("member",uid).eq("endpoint",endpoint).maybeSingle();if(!data)return reply({},429)}
   const {error}=await db.from("mm_push_devices").upsert({endpoint,member:uid,subscription_keys:null,touched:new Date().toISOString()})
   return reply({ok:!error,member:uid},error?503:200)
  }
  const {data:config,error}=await db.from("mm_push_settings").select("*").eq("id",1).single()
  if(error||!config)return reply({},503)
  if(hook&&config.hook!==hook)return reply({},403)
  let keys=config.vapid
  if(!keys){
   await db.from("mm_push_settings").update({vapid:webpush.generateVAPIDKeys()}).eq("id",1).is("vapid",null)
   const {data}=await db.from("mm_push_settings").select("vapid").eq("id",1).single()
   keys=data?.vapid
   if(!keys)return reply({},503)
  }
  if(hook){
   if(!Array.isArray(body.members))return reply({},400)
   const {data,error}=await db.from("mm_push_devices").select("endpoint,subscription_keys,member").in("member",body.members)
   if(error)return reply({},503)
   const notice={sender:typeof body.sender==="string"?body.sender.slice(0,60):"",preview:typeof body.preview==="string"?body.preview.slice(0,140):""}
   const results=await Promise.allSettled(data.map(d=>d.endpoint.startsWith(nativePrefix)
    ?sendNative(d,body.topic||"activity")
    :send(d,keys,body.topic||"activity",notice)))
   return reply({failed:results.filter(r=>r.status==="rejected").length})
  }
  if(body.action==="key")return reply({key:keys.publicKey})
  const endpoint=body.endpoint
  if(!valid(endpoint))return reply({error:"unsupported_push_host"},400)
  if(body.action==="test"){
   const {data}=await db.from("mm_push_devices").select("endpoint,subscription_keys").eq("member",uid).eq("endpoint",endpoint).maybeSingle()
   if(!data)return reply({},404)
   await send(data,keys,"test")
   return reply({ok:true})
  }
  if(body.action==="remove"){
    const {error}=await db.from("mm_push_devices").delete().eq("member",uid).eq("endpoint",endpoint)
    return reply({ok:!error},error?503:200)
  }
  if(body.action!=="add")return reply({},400)
  const {count,error:countErr}=await db.from("mm_push_devices").select("*",{count:"exact",head:true}).eq("member",uid)
  if(countErr)return reply({},503)
  if(Number(count)>=10){const {data}=await db.from("mm_push_devices").select("endpoint").eq("member",uid).eq("endpoint",endpoint).maybeSingle();if(!data)return reply({},429)}
  const {error:writeErr}=await db.from("mm_push_devices").upsert({endpoint,member:uid,subscription_keys:body.keys&&/^[a-zA-Z0-9_-]{87}$/.test(body.keys.p256dh)&&/^[a-zA-Z0-9_-]{22}$/.test(body.keys.auth)?{p256dh:body.keys.p256dh,auth:body.keys.auth}:null,touched:new Date().toISOString()})
  return reply({ok:!writeErr},writeErr?503:200)
 }catch{return reply({},500)}
})
