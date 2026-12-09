/* Our Quest • The Vale. Keep existing IDs, ledger and save protocol intact. */
(()=>{
'use strict';
const routes=[['tasks','Tasks',21,25],['goals','Goals',85,23],['quests','Quests',51,49],['badges','Badges',20,51],['messages','Messages',81,52],['stats','Chronicle',24,82],['rewards','Rewards',82,80]];
const key=k=>'vale:'+data.current+':'+k;
const thread=()=>data.messages.filter(m=>m.from===data.current&&m.to===other().id||m.from===other().id&&m.to===data.current);
const unseen=()=>thread().filter(m=>m.to===data.current&&m.at>(localStorage.getItem(key('seen'))||'')).length;
const previousHome=homeView;
window.homeView=()=>`<section class="world"><div class="land">${routes.map(([pg,title,x,y])=>`<button class="pin" style="left:${x}%;top:${y}%" onclick="nav('${pg}')">${title}${pg==='messages'&&unseen()?' · '+unseen():''}</button>`).join('')}</div></section>
<div class="row between chart"><span>THE VERDANT VALE</span><div><button class="btn2" onclick="zoomVale(-1)" aria-label="Zoom out">−</button> <button class="btn2" onclick="zoomVale(0)">Fit</button> <button class="btn2" onclick="zoomVale(1)" aria-label="Zoom in">＋</button></div></div>`+previousHome();
let zoom=1;
window.zoomVale=step=>{
 const viewport=document.querySelector('.world'),land=viewport.firstElementChild;
 const x=(viewport.scrollLeft+viewport.clientWidth/2)/land.clientWidth,y=(viewport.scrollTop+viewport.clientHeight/2)/land.clientHeight;
 zoom=step?Math.max(1,Math.min(3,zoom+step*.5)):1;
 land.style.width=zoom*100+'%';
 viewport.scrollTo(x*land.clientWidth-viewport.clientWidth/2,y*land.clientHeight-viewport.clientHeight/2);
};
let reply=null,query='';
const stamp=at=>new Date(at).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
function letters(){
 const all=thread(),found=all.filter(m=>String(m.text||'').toLowerCase().includes(query.toLowerCase()));
 return found.map(m=>{
 const parent=m.replyTo&&all.find(a=>a.id===m.replyTo);
 return `<article class="letter ${m.from===data.current?'mine':''}">${parent?`<blockquote>${safe(parent.text?.slice(0,120)||'Photo')}</blockquote>`:''}<div>${safe(m.text)}</div>${galleryHtml(m.photo?[m.photo]:[])}<footer>${safe(stamp(m.at))} · <button onclick="quoteLetter(${all.indexOf(m)})">Reply</button></footer></article>`;
 }).join('')||'<p class="muted">No messages here yet.</p>';
}
window.quoteLetter=i=>{reply=thread()[i];render();document.querySelector('#compose').focus()};
window.findLetters=value=>{query=value;document.querySelector('#letters').innerHTML=letters()};
window.messagesView=()=>`<section class="card post"><h2>${safe(other().name)}</h2><input type="search" placeholder="Search this conversation" aria-label="Search conversation" value="${safe(query)}" oninput="findLetters(this.value)"><div id="letters" role="log">${letters()}</div>
<form id="letterForm">${reply?`<blockquote>${safe(reply.text?.slice(0,100)||'Photo')} <button type="button" class="btn2" onclick="quoteLetter(-1)">Cancel reply</button></blockquote>`:''}
<textarea id="compose" name="text" aria-label="Message" placeholder="Write a message…" rows="2" maxlength="1000">${safe(sessionStorage.getItem(key('draft'))||'')}</textarea>
<div id="messagePhotoPreview">${galleryHtml(messagePhoto?[messagePhoto]:[])}</div><div class="row between"><label class="btn2">Attach photo<input hidden type="file" accept="image/*" onchange="photoSelected(this,'message')"></label><button class="btn">Send ↗</button></div></form></section>`;
function bindMail(){
 const box=document.querySelector('#letters'),form=document.querySelector('#letterForm');
 if(!form)return;
 box.scrollTop=box.scrollHeight;
 const last=thread().filter(m=>m.to===data.current).map(m=>m.at).sort().pop();
 if(last&&!query&&document.visibilityState==='visible')localStorage.setItem(key('seen'),last);
 form.elements.text.oninput=e=>sessionStorage.setItem(key('draft'),e.target.value);
 form.onsubmit=e=>{
 e.preventDefault();const text=form.elements.text.value.trim();
 if(!text&&!messagePhoto)return notify('Write a message or attach a photo');
 if(window.oqCloudActive&&(!oqReady||oqDirty||oqSaving||document.querySelector('#oq3610-commit')))return notify('Finish saving changes first');
 data.messages.push({id:uid(),from:data.current,to:other().id,text,photo:messagePhoto,at:new Date().toISOString(),replyTo:reply?.id});
 try{save()}catch{data.messages.pop();return notify('Message retained as draft. Storage is full.')}
 sessionStorage.removeItem(key('draft'));reply=null;messagePhoto=null;query='';render();
 };
}
const oldGoals=goalsView;
window.goalsView=()=>{
 const cards=data.goals.filter(g=>!g.archived&&(g.owner===data.current||g.owner==='shared'||!g.owner)).map(g=>{
 const weight=g.goalType==='weight',start=weight?+g.startWeight:0,end=+(weight?g.targetWeight:g.target),now=+(weight?g.currentWeight:g.progress||0);
 const pct=Math.max(0,Math.min(100,Math.round(100*(now-start)/(end-start||1))))||0;
 const next=weight?(g.milestones||[]).filter(m=>+m.weight<now&&!m.completed).sort((a,b)=>b.weight-a.weight)[0]:null;
 return `<article class="card journey"><small>${pct===100?'DESTINATION REACHED':'ON THE TRAIL'} · ${pct}%</small><h2>${safe(g.title)}</h2><progress max="100" value="${pct}"></progress><p>${safe(now)} → ${safe(end)}${weight?' lb':''}</p><strong>${next?'Next stop · '+safe(next.weight)+' lb · '+safe(next.description||next.reward||''):pct===100?'Goal reached':num(Math.abs(end-now))+' remaining'}</strong>${weight?`<button class="btn" onclick="oq3LogWeight(data.goals[${data.goals.indexOf(g)}].id)">Log weight</button>`:''}</article>`;
 }).join('');
 return `<div class="grid two">${cards}</div><details class="records" ${!cards?'open':''}><summary>Milestones, history & goal editor</summary>${oldGoals()}</details>`;
};
const prior=render;let lastPlayer;
window.render=function(){
 if(lastPlayer!==data.current){reply=null;query='';messagePhoto=null;lastPlayer=data.current}
 const result=prior.apply(this,arguments),main=document.querySelector('main');
 if(!main)return result;
 main.dataset.route=page;
 const heading=main.querySelector('h1');
 if(heading&&page==='home')heading.textContent='Welcome, '+me().name;
 if(heading&&page!=='home')heading.insertAdjacentHTML('beforebegin','<button class="return" onclick="nav(\'home\')">← World map</button>');
 if(page==='home')zoomVale(0);
 if(page==='messages')bindMail();
 document.querySelectorAll('.sidefoot').forEach(e=>{
   if(window.VALE_DEMO)e.textContent='V5 · Playtest · Saved on this device';
   else if(e.querySelector('b'))e.querySelector('b').textContent='Our Quest · V5';
 });
 if(window.oqCloudActive && page==='settings')main.insertAdjacentHTML('beforeend','<button class="btn2" onclick="oqSignOut()">Sign out</button>');
 if(window.VALE_DEMO)main.insertAdjacentHTML('afterbegin','<div class="demo">PLAYTEST · Sample data only <button onclick="switchPlayer(other().id)">Switch to '+safe(other().name)+'</button></div>');
 return result;
};
render();
})();
