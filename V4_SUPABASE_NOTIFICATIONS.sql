-- Optional additive notification backend. Run after backing up the existing project.
-- No change to shared-state payload or existing rows. No service-role key in browser.
begin;
create or replace function public.oq4_role() returns text language sql stable security definer set search_path='' as $$select role from public.oq_members where email=lower(auth.jwt()->>'email') limit 1$$;
revoke all on function public.oq4_role() from public,anon; grant execute on function public.oq4_role() to authenticated;
create table if not exists public.oq4_notifications(id bigint generated always as identity primary key, recipient text not null check(recipient in ('matthew','beth')), kind text not null, title text not null, event_key text not null unique, created_at timestamptz not null default now(), read_at timestamptz, delivered_at timestamptz);
create index if not exists oq4_pending_idx on public.oq4_notifications(recipient,created_at) where delivered_at is null;
create table if not exists public.oq4_push_preferences(role text primary key check(role in ('matthew','beth')), prefs jsonb not null default '{}'::jsonb, tz text not null default 'America/Chicago');
create table if not exists public.oq4_push_subscriptions(endpoint text primary key, role text not null check(role in ('matthew','beth')), subscription jsonb not null, created_at timestamptz not null default now());
alter table public.oq4_notifications enable row level security; alter table public.oq4_push_preferences enable row level security; alter table public.oq4_push_subscriptions enable row level security;
revoke all on public.oq4_notifications,public.oq4_push_preferences,public.oq4_push_subscriptions from public,anon,authenticated;
grant select on public.oq4_notifications to authenticated;
drop policy if exists oq4_inbox on public.oq4_notifications;
create policy oq4_inbox on public.oq4_notifications for select to authenticated using(recipient=public.oq4_role());
create or replace function public.oq4_preferences(p_prefs jsonb,p_tz text) returns void language plpgsql security definer set search_path='' as $$
declare r text:=public.oq4_role(); begin
 if r is null then raise exception 'Member required'; end if;
 if jsonb_typeof(p_prefs)<>'object' or pg_column_size(p_prefs)>2048 or not exists(select 1 from pg_catalog.pg_timezone_names where name=p_tz) then raise exception 'Invalid preferences';end if;
 if not coalesce((p_prefs->>'reminder') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$',false) or not coalesce((p_prefs->>'quietStart') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$',false) or not coalesce((p_prefs->>'quietEnd') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$',false) then raise exception 'Invalid reminder time';end if;
 insert into public.oq4_push_preferences(role,prefs,tz) values(r,p_prefs,p_tz) on conflict(role) do update set prefs=excluded.prefs,tz=excluded.tz;
end$$;
create or replace function public.oq4_subscribe(p_subscription jsonb,p_prefs jsonb,p_tz text) returns void language plpgsql security definer set search_path='' as $$
declare r text:=public.oq4_role(); ep text:=p_subscription->>'endpoint';begin
 if r is null then raise exception 'Member required';end if;
 -- Only known browser push hosts. Avoid allowing arbitrary server-side fetch URLs.
 if ep is null or length(ep)>2048 or pg_column_size(p_subscription)>4096 or ep !~ '^https://([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)(/|$)' or p_subscription->'keys'->>'p256dh' is null or p_subscription->'keys'->>'auth' is null then raise exception 'Unsupported push endpoint';end if;
 perform public.oq4_preferences(p_prefs,p_tz);
 insert into public.oq4_push_subscriptions(endpoint,role,subscription) values(ep,r,p_subscription) on conflict(endpoint) do update set role=excluded.role,subscription=excluded.subscription;
end$$;
create or replace function public.oq4_unsubscribe(p_endpoint text) returns void language sql security definer set search_path='' as $$delete from public.oq4_push_subscriptions where endpoint=p_endpoint and role=public.oq4_role()$$;
create or replace function public.oq4_read_notices() returns void language sql security definer set search_path='' as $$update public.oq4_notifications set read_at=now() where recipient=public.oq4_role() and read_at is null$$;
create or replace function public.oq4_get_preferences() returns jsonb language sql stable security definer set search_path='' as $$select prefs from public.oq4_push_preferences where role=public.oq4_role()$$;
revoke all on function public.oq4_preferences(jsonb,text),public.oq4_subscribe(jsonb,jsonb,text),public.oq4_unsubscribe(text),public.oq4_read_notices(),public.oq4_get_preferences() from public,anon;
grant execute on function public.oq4_preferences(jsonb,text),public.oq4_subscribe(jsonb,jsonb,text),public.oq4_unsubscribe(text),public.oq4_read_notices(),public.oq4_get_preferences() to authenticated;
-- Queue only metadata, never message/quest content. Compare prior and next payload.
create or replace function public.oq4_emit() returns trigger language plpgsql security definer set search_path='' as $$
declare x jsonb; prior jsonb; who text; dest text; key text; status text; old_status text;
begin
 for x in select value from jsonb_array_elements(coalesce(new.payload->'messages','[]'::jsonb)) loop
  if x->>'to' in ('matthew','beth') and x->>'id' is not null and not exists(select 1 from jsonb_array_elements(coalesce(old.payload->'messages','[]'::jsonb)) o where o->>'id'=x->>'id') then
   insert into public.oq4_notifications(recipient,kind,title,event_key) values(x->>'to','message','New message from your partner','message:'||(x->>'id')) on conflict(event_key) do nothing;
  end if;
 end loop;
 for x in select value from jsonb_array_elements(coalesce(new.payload->'quests','[]'::jsonb)) loop
  prior:=null; select o into prior from jsonb_array_elements(coalesce(old.payload->'quests','[]'::jsonb)) o where o->>'id'=x->>'id' limit 1;
  status:=x->>'status'; old_status:=prior->>'status';
  if status is distinct from old_status and x->>'id' is not null then
   dest:=case when status in ('accepted','declined','submitted') then x->>'from' else x->>'to' end;
   if dest in ('matthew','beth') then insert into public.oq4_notifications(recipient,kind,title,event_key) values(dest,'quest',case when prior is null then 'New quest received' when status='submitted' then 'Quest completed — approval needed' when status='approved' then 'Quest approved' else 'Quest status updated' end,'quest:'||(x->>'id')||':'||new.revision) on conflict(event_key) do nothing;end if;
  end if;
 end loop;
 for x in select value from jsonb_array_elements(coalesce(new.payload->'purchases','[]'::jsonb)) loop
  prior:=null;select o into prior from jsonb_array_elements(coalesce(old.payload->'purchases','[]'::jsonb)) o where o->>'id'=x->>'id' limit 1;
  if (x->>'status') is distinct from (prior->>'status') and x->>'id' is not null then
   dest:=case when x->>'status'='requested' then x->>'provider' else coalesce(x->>'buyer',x->>'player') end;
   if dest in ('matthew','beth') then insert into public.oq4_notifications(recipient,kind,title,event_key) values(dest,'reward','Reward status updated','reward:'||(x->>'id')||':'||new.revision) on conflict(event_key) do nothing;end if;
  end if;
 end loop;
 for x in select value from jsonb_array_elements(coalesce(new.payload->'logs','[]'::jsonb)) loop
  who:=x->>'player'; if who in ('matthew','beth') and x->>'id' is not null and not coalesce((x->>'undone')::boolean,false) and not exists(select 1 from jsonb_array_elements(coalesce(old.payload->'logs','[]'::jsonb)) o where o->>'id'=x->>'id') then
   dest:=case who when 'matthew' then 'beth' else 'matthew' end;
   if exists(select 1 from jsonb_array_elements(coalesce(new.payload->'tasks','[]'::jsonb)) t where t->>'id'=x->>'taskId' and t->>'owner' in ('shared','both')) and exists(select 1 from public.oq4_push_preferences p where p.role=dest and p.prefs->>'task'='true') then insert into public.oq4_notifications(recipient,kind,title,event_key) values(dest,'task','Your partner completed a shared task','task:'||(x->>'id')) on conflict(event_key) do nothing;end if;
  end if;
 end loop;
 for x in select value from jsonb_array_elements(coalesce(new.payload->'achievements','[]'::jsonb)) loop
  who:=x->>'player';if who in ('matthew','beth') and x->>'id' is not null and not exists(select 1 from jsonb_array_elements(coalesce(old.payload->'achievements','[]'::jsonb)) o where o->>'id'=x->>'id' and o->>'player'=who) then insert into public.oq4_notifications(recipient,kind,title,event_key) values(who,'achievement','Achievement unlocked','achievement:'||who||':'||(x->>'id')) on conflict(event_key) do nothing;end if;
 end loop;
 return new;
exception when others then
 -- Notification failures must not block game saves. Server logs retain the error.
 raise warning 'Our Quest notification trigger failed: %',sqlerrm;return new;
end$$;
revoke all on function public.oq4_emit() from public,anon,authenticated;
drop trigger if exists oq4_notify on public.oq_shared_state;
create trigger oq4_notify after update of payload on public.oq_shared_state for each row execute function public.oq4_emit();
create or replace function public.oq4_daily_reminders() returns void language plpgsql security definer set search_path='' as $$
declare p record; local_now timestamp; game jsonb; key text;begin
 select payload into game from public.oq_shared_state where id=1;
 for p in select * from public.oq4_push_preferences loop
  if p.prefs->>'daily'='false' then continue;end if;
  local_now:=now() at time zone p.tz;key:=p.role||':'||local_now::date::text;
  if local_now::time>=coalesce((p.prefs->>'reminder')::time,'09:00'::time) and not coalesce(game->'loginClaims','[]'::jsonb) ? key then
   insert into public.oq4_notifications(recipient,kind,title,event_key) values(p.role,'daily','Your daily treasure and quest await','daily:'||key) on conflict(event_key) do nothing;
  end if;
 end loop;
end$$;
revoke all on function public.oq4_daily_reminders() from public,anon,authenticated;grant execute on function public.oq4_daily_reminders() to service_role;
grant select,update,delete on public.oq4_notifications,public.oq4_push_subscriptions to service_role;
grant select on public.oq4_push_preferences to service_role;
commit;
