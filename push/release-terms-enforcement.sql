-- Deploy only AFTER the new web client with the consent panel is live.
-- Existing records are unchanged. A signed-in member must accept the rules before new UGC writes.
begin;
create or replace function public.mm_require_release_policy() returns trigger
language plpgsql security definer set search_path='' as $$
declare viewer uuid:=auth.uid();
begin
 if viewer is null or new.kind not in ('post','story','comment','message','reshare','note') then return new; end if;
 if not exists(select 1 from public.mm_release_acceptance a where a.member=viewer and a.version='2026-12-22') then
   raise exception 'Accept the Meet Me community rules on Home or Settings, then try again.' using errcode='42501';
 end if;
 return new;
end $$;
revoke all on function public.mm_require_release_policy() from public,anon,authenticated;
drop trigger if exists mm_ugc_policy on public.mm_activity;
create trigger mm_ugc_policy before insert or update on public.mm_activity for each row execute function public.mm_require_release_policy();
drop trigger if exists mm_ugc_policy on public.mm_extras;
create trigger mm_ugc_policy before insert or update on public.mm_extras for each row execute function public.mm_require_release_policy();
commit;
