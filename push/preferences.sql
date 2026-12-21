begin;
create table if not exists public.mm_notification_preferences (
 member uuid primary key references auth.users(id) on delete cascade,
 messages boolean not null default true, calls boolean not null default true,
 reactions boolean not null default true, posts boolean not null default true,
 follows boolean not null default true, privacy boolean not null default true,
 pause_until timestamptz
);
alter table public.mm_notification_preferences enable row level security;
revoke all on public.mm_notification_preferences from public,anon,authenticated;
grant select,insert,update on public.mm_notification_preferences to authenticated;
grant select on public.mm_notification_preferences to service_role;
drop policy if exists mm_notice_preferences_own on public.mm_notification_preferences;
create policy mm_notice_preferences_own on public.mm_notification_preferences for all to authenticated using(member=(select auth.uid())) with check(member=(select auth.uid()));
do $migration$
declare f text; needle constant text := 'where\s+d\.member\s*=\s*any\(who\)\s+and\s+d\.member\s*<>\s*new\.actor::uuid';
replacement constant text := 'where d.member=any(who) and d.member<>new.actor::uuid
 and not exists (select 1 from public.mm_notification_preferences pref where pref.member=d.member and (pref.pause_until>now() or not (case topic when ''call'' then pref.calls when ''reaction'' then pref.reactions when ''follow'' then pref.follows when ''block'' then pref.privacy when ''like'' then pref.posts when ''comment'' then pref.posts else pref.messages end)))';
begin
 f:=pg_get_functiondef('public.mm_push_event()'::regprocedure);
 if position('public.mm_notification_preferences' in f)>0 then return; end if;
 if f !~ needle then raise exception 'Push trigger logic changed; review before migration'; end if;
 execute regexp_replace(f,needle,replacement);
end $migration$;
commit;
select has_table_privilege('anon','public.mm_notification_preferences','SELECT') as anonymous_can_read, position('public.mm_notification_preferences' in pg_get_functiondef('public.mm_push_event()'::regprocedure))>0 as push_filter_installed;
