-- Run only after creating the two Vault secrets described in V4_INSTALL.md.
-- Enable pg_cron and pg_net first. The same name updates an existing named job.
select cron.schedule('oq4-push','*/5 * * * *',$job$
 select net.http_post(
   url := (select decrypted_secret from vault.decrypted_secrets where name='oq4_push_url' limit 1),
   headers := jsonb_build_object('Content-Type','application/json','x-oq-cron-secret',(select decrypted_secret from vault.decrypted_secrets where name='oq4_push_cron_secret' limit 1)),
   body := '{}'::jsonb,
   timeout_milliseconds := 10000
 );
$job$);
