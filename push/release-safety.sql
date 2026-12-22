-- Meet Me release safety: additive only. No account, post, message or file is deleted.
-- Requests are collected for verified manual handling. The existing owner gate controls review.
begin;
create table if not exists public.mm_release_acceptance (
  member uuid not null references auth.users(id) on delete cascade,
  version text not null check (version='2026-12-22'),
  accepted_at timestamptz not null default now(),
  primary key(member,version)
);
alter table public.mm_release_acceptance enable row level security;
revoke all on public.mm_release_acceptance from public, anon, authenticated;
grant select on public.mm_release_acceptance to authenticated;
grant insert(member,version) on public.mm_release_acceptance to authenticated;
drop policy if exists mm_release_acceptance_read on public.mm_release_acceptance;
create policy mm_release_acceptance_read on public.mm_release_acceptance for select to authenticated using (member=(select auth.uid()));
drop policy if exists mm_release_acceptance_insert on public.mm_release_acceptance;
create policy mm_release_acceptance_insert on public.mm_release_acceptance for insert to authenticated with check (member=(select auth.uid()));

create table if not exists public.mm_release_requests (
  id uuid primary key default gen_random_uuid(),
  member uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('account_deletion','post_report','member_report','message_report','child_safety','privacy')),
  target_id uuid,
  details text not null default '' check (char_length(details)<=1000),
  status text not null default 'pending' check (status in ('pending','in_review','resolved')),
  created_at timestamptz not null default now(),
  check (category<>'account_deletion' or target_id is null)
);
create unique index if not exists mm_one_open_deletion on public.mm_release_requests(member) where category='account_deletion' and status in ('pending','in_review');
create index if not exists mm_release_requests_member_idx on public.mm_release_requests(member,created_at desc);
create index if not exists mm_release_requests_review_idx on public.mm_release_requests(status,created_at);
alter table public.mm_release_requests enable row level security;
revoke all on public.mm_release_requests from public, anon, authenticated;
grant select on public.mm_release_requests to authenticated;
grant insert(member,category,target_id,details) on public.mm_release_requests to authenticated;
grant update(status) on public.mm_release_requests to authenticated;
drop policy if exists mm_release_request_read on public.mm_release_requests;
create policy mm_release_request_read on public.mm_release_requests for select to authenticated
using (member=(select auth.uid()) or (select public.mm_owner_access()));
drop policy if exists mm_release_request_submit on public.mm_release_requests;
create policy mm_release_request_submit on public.mm_release_requests for insert to authenticated
with check (member=(select auth.uid()) and status='pending');
drop policy if exists mm_release_request_review on public.mm_release_requests;
create policy mm_release_request_review on public.mm_release_requests for update to authenticated
using ((select public.mm_owner_access())) with check ((select public.mm_owner_access()));
commit;
