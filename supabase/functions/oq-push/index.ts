// Deploy as a Supabase Edge Function. Cron must send the private OQ_PUSH_CRON_SECRET header.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
const env=(s:string)=>Deno.env.get(s)||'';
Deno.serve(async req=>{
 if(req.method!=='POST'||!env('OQ_PUSH_CRON_SECRET')||req.headers.get('x-oq-cron-secret')!==env('OQ_PUSH_CRON_SECRET')) return new Response('Unauthorized',{status:401});
 try{
  const db=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false}});
  webpush.setVapidDetails(env('OQ_VAPID_SUBJECT'),env('OQ_VAPID_PUBLIC'),env('OQ_VAPID_PRIVATE'));
  const {error:dailyError}=await db.rpc('oq4_daily_reminders');if(dailyError)throw dailyError;
  const {data:subs,error:subError}=await db.from('oq4_push_subscriptions').select('endpoint,role,subscription');if(subError)throw subError;
  const {data:prefs,error:prefError}=await db.from('oq4_push_preferences').select('role,prefs,tz');if(prefError)throw prefError;
  let sent=0;
  for(const role of ['matthew','beth']){
   const p=prefs?.find(x=>x.role===role);const opts=p?.prefs||{};const devices=(subs||[]).filter(x=>x.role===role);if(!devices.length)continue;
   const now=new Intl.DateTimeFormat('en-GB',{timeZone:p?.tz||'America/Chicago',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());let start=opts.quietStart||'22:00',end=opts.quietEnd||'07:00';if(start!==end&&(start<end?now>=start&&now<end:now>=start||now<end))continue;
   const {data:rows,error}=await db.from('oq4_notifications').select('id,kind,title,read_at').eq('recipient',role).is('delivered_at',null).order('created_at').limit(200);if(error)throw error;if(!rows?.length)continue;
   const enabled=rows.filter(x=>!x.read_at&&(opts[x.kind]??(x.kind!=='task')));const ignored=rows.filter(x=>!enabled.includes(x));if(ignored.length)await db.from('oq4_notifications').update({delivered_at:new Date().toISOString()}).in('id',ignored.map(x=>x.id));if(!enabled.length)continue;
   const {count}=await db.from('oq4_notifications').select('id',{count:'exact',head:true}).eq('recipient',role).is('read_at',null);
   const payload=JSON.stringify({title:enabled.length===1?enabled[0].title:'Our Quest · '+enabled.length+' updates',body:'Open Our Quest to see your latest activity.',badge:count||0});let ok=true;
   for(const d of devices){try{await webpush.sendNotification(d.subscription,payload,{TTL:3600,urgency:'normal'});sent++}catch(e){const status=(e as {statusCode?:number}).statusCode;if(status===404||status===410){await db.from('oq4_push_subscriptions').delete().eq('endpoint',d.endpoint)}else{ok=false;console.error('Push delivery failed',status)}}}
   if(ok)await db.from('oq4_notifications').update({delivered_at:new Date().toISOString()}).in('id',enabled.map(x=>x.id));
  }
  return Response.json({sent});
 }catch(e){console.error('Push dispatch failed',String(e));return new Response('Dispatch failed',{status:500})}
});
