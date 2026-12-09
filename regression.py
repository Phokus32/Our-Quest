"""Emit an isolated rollback-only SQL test using synthetic fixtures."""
from pathlib import Path
print("""begin;
create schema oq_v5_fixture;
create table oq_v5_fixture.oq_members(email text,role text);
insert into oq_v5_fixture.oq_members values('sample@example.invalid','matthew');
create table oq_v5_fixture.oq_shared_state(id int, revision bigint,payload jsonb, updated_at timestamptz);
insert into oq_v5_fixture.oq_shared_state values(1,1,'{"settings":{"coinRate":8},"players":[{"id":"matthew","name":"Tester","xp":0,"coins":0},{"id":"beth","xp":32,"coins":4}],"tasks":[{"id":"a","owner":"shared","name":"Test","xp":25,"frequency":"daily"}],"messages":[],"goals":[{"title":"Keep"}]}',now());""")
for name in ['V4_TASK_RPC_UPGRADE.sql','V4_SUPABASE_NOTIFICATIONS.sql']:
 s=Path(name).read_text().replace('public.','oq_v5_fixture.').replace("lower(auth.jwt()->>'email')","'sample@example.invalid'").replace('\nbegin;','\n').replace('\ncommit;','\n')
 assert 'public.' not in s and 'commit;' not in s.lower()
 print(s)
print("""do $test$
declare result jsonb;begin
result:=oq_v5_fixture.oq_complete_task('a',current_date,1);
if result#>>'{player,coins}' is distinct from '3' or result#>>'{player,xp}' is distinct from '25' then raise exception 'incorrect payout';end if;
if oq_v5_fixture.oq_complete_task('a',current_date,1)->>'reason' is distinct from 'stale' then raise exception 'stale revision';end if;
if oq_v5_fixture.oq_complete_task('a',current_date,2)->>'reason' is distinct from 'claimed' then raise exception 'duplicate';end if;
update oq_v5_fixture.oq_shared_state set payload=jsonb_set(payload,'{messages}','[{"id":"m1","to":"beth","text":"test"}]');
update oq_v5_fixture.oq_shared_state set payload=payload;
if (select count(*) from oq_v5_fixture.oq4_notifications where kind='message' and recipient='beth')<>1 then raise exception 'inbox deduplication';end if;
if not exists(select from oq_v5_fixture.oq_shared_state where payload#>>'{goals,0,title}'='Keep' and payload#>>'{players,1,xp}'='32' and jsonb_array_length(payload->'logs')=1) then raise exception 'preservation';end if;
end $test$;
select 'Passed payout, stale revision, duplicate, preservation, inbox deduplication' as result;
rollback;""")
