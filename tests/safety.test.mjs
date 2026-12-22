import fs from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const sql=fs.readFileSync(new URL('../push/release-safety.sql',import.meta.url),'utf8');
test('public support pages contain real links and state manual review truthfully',()=>{
 for(const path of ['privacy','community-guidelines','delete-account']){
  const page=fs.readFileSync(new URL('../'+path+'/index.html',import.meta.url),'utf8');
  assert.ok(page.includes('https://meetme-community.pages.dev/'+path+'/'));
  assert.ok(page.includes('Meet Me Community'));
 }
 const deletion=fs.readFileSync(new URL('../delete-account/index.html',import.meta.url),'utf8');
 assert.match(deletion,/href="..\/#delete-account"/);assert.match(deletion,/not an immediate deletion/);
 assert.match(html,/location.hash==="#delete-account"/);
 assert.match(html,/function mmSafetyCenter/);
});
test('request tables have RLS, restricted role grants, owner-only status changes and no deletion command',()=>{
 assert.match(sql,/mm_release_requests enable row level security/);assert.match(sql,/mm_release_acceptance enable row level security/);
 assert.match(sql,/grant insert\(member,category,target_id,details\)/);assert.match(sql,/grant update\(status\)/);
 assert.match(sql,/with check \(member=\(select auth.uid\(\)\) and status='pending'\)/);
 assert.match(sql,/for update to authenticated\s+using \(\(select public.mm_owner_access\(\)\)\)/);
 assert.doesNotMatch(sql,/delete from|truncate table|drop table/i);
});
test('policy acknowledgement scoped to accounts; sharing is gated and read-only startup is not',()=>{
 assert.match(html,/const mmPolicyVersion='2026-12-22'/);assert.match(html,/localStorage.getItem\('meet-policy:'\+uid\)/);
 assert.match(html,/mmRequirePolicy\(g\)/);assert.match(html,/flushRunning\|\|navigator.onLine===false\|\|document.hidden\|\|!mmReleaseAccepted\(uid\)/);
 assert.match(html,/!f&&\(S==="Home"\|\|S==="Settings"\)&&w.createElement\(mmConsentPanel/);
});
test('reports contain only user-entered details and reported IDs, owner review cannot automatically delete accounts',()=>{
 assert.match(html,/mmReportSafety\(id,'message_report',current.id,notice\)/);
 assert.match(html,/row.category!=='account_deletion'&&h\('button'/);
 assert.match(html,/does not delete an account/);
});

test('server-side write gate checks authenticated member acknowledgement and leaves existing records intact',()=>{
 const gate=fs.readFileSync(new URL('../push/release-terms-enforcement.sql',import.meta.url),'utf8');
 assert.match(gate,/viewer uuid:=auth.uid\(\)/);
 assert.match(gate,/a.member=viewer and a.version='2026-12-22'/);
 assert.match(gate,/using errcode='42501'/);
 assert.match(gate,/before insert or update on public.mm_activity/);
 assert.match(gate,/before insert or update on public.mm_extras/);
 assert.doesNotMatch(gate,/delete from|truncate table|drop table/i);
});
