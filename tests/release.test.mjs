import fs from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {stripTypeScriptTypes} from 'node:module';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const getCode=ua=>new Function('navigator',html.slice(html.indexOf('function mmReleaseInfo('),html.indexOf('function mmAndroidDownload('))+'return {mmReleaseInfo,mmInstalledCode}')({userAgent:ua});
const current=JSON.parse(fs.readFileSync(new URL('../release.json',import.meta.url),'utf8'));
const next={schema:1,versionName:'1.4',versionCode:5,apk:'Meet-Me-1.4.apk',channel:'release'};
test('release gate only promotes a newer valid APK',()=>{
 const legacy=getCode('MeetMeAndroid/1.3'),candidate=getCode('MeetMeAndroid/1.4 MeetMeCode/5');
 assert.equal(legacy.mmInstalledCode(),4);
 assert.equal(legacy.mmReleaseInfo(current).versionCode,4);
 assert.equal(current.versionCode>legacy.mmInstalledCode(),false);
 assert.equal(legacy.mmReleaseInfo(next).versionCode>legacy.mmInstalledCode(),true);
 assert.equal(candidate.mmReleaseInfo(next).versionCode>candidate.mmInstalledCode(),false);
 assert.equal(getCode('Chrome').mmInstalledCode(),null);
 for(const apk of ['https://example.org/a.apk','../Meet-Me-1.4.apk','Meet-Me-1.4.apk?x','Meet-Me-1.4.exe']) assert.equal(legacy.mmReleaseInfo({...next,apk}),null);
 assert.equal(legacy.mmReleaseInfo({...next,versionCode:'5'}),null);
 assert.ok(fs.existsSync(new URL('../'+current.apk,import.meta.url)));
});
test('Edge Function parses as TypeScript',()=>{
 const code=fs.readFileSync(new URL('../push/index.ts',import.meta.url),'utf8');
 assert.ok(stripTypeScriptTypes(code,{mode:'transform'}).includes('sendNative'));
});

test('notification categories honor pause and category choices',()=>{
 const start=html.indexOf('const mmNoticeDefaults='),end=html.indexOf('function mmNoticeCache(',start);
 const prefs=JSON.stringify({messages:false,calls:true,pause_until:null});
 let value=prefs;
 const {mmNoticeAllowed}=new Function('localStorage','dmRead',html.slice(start,end)+'return {mmNoticeAllowed}')({getItem:()=>value},r=>r.data||{});
 assert.equal(mmNoticeAllowed('a',{kind:'message'}),false);
 assert.equal(mmNoticeAllowed('a',{kind:'message',data:{type:'call'}}),true);
 assert.equal(mmNoticeAllowed('a',{kind:'follow'}),true);
 value=JSON.stringify({pause_until:new Date(Date.now()+60000).toISOString()});
 assert.equal(mmNoticeAllowed('a',{kind:'follow'}),false);
 value=JSON.stringify({pause_until:'2000-01-01T00:00:00.000Z'});
 assert.equal(mmNoticeAllowed('a',{kind:'follow'}),true);
});
test('public post music is label-free and post image saves are removed',()=>{
 const media=html.slice(html.indexOf('function mmPicture('),html.indexOf('function mmPostList('));
 assert.equal(media.includes('mmKeepPhoto'),false);
 assert.ok(html.includes('mmSongPlayer,{song:_.song,privateLabel:true}'));
 assert.ok(html.includes("privateLabel?'Play music'"));
 assert.ok(html.includes('authLoaded(true)'));
});
