import {HouseAudio} from './audio.js?v=20261125';
import {createReaders} from './readers.js?v=20261125';
import {setupContact} from './contact.js?v=20261125';
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const audio=new HouseAudio(),dialogs=$$('dialog'),drawer=$('#drawer'),storyDialog=$('#story-dialog');
const roomMeta={sala:{name:'La sala',line:'Donde comienza lo que no se dijo.'},comedor:{name:'El comedor',line:'Lo que parece estar bien, al otro lado de la pantalla.'},cocina:{name:'La cocina',line:'Una voz que viene de antes.'},cuarto:{name:'El cuarto de Elisa',line:'Todavía hay una luz encendida.'}};
const prepareContact=setupContact();
const readers=createReaders(storyDialog,id=>{$('[data-play="'+id+'"]',storyDialog)?.focus({preventScroll:true});});
const routeOrder=['videoclip','libro','instagram','podcast','comic','corto'],discovered=new Set();
let currentStop=0;
let content,house,started=false,mediaPlaying=false,lastFocus=new Map(),toastTimer,entryTask,visitTicket=0,playerTimer,playerContext;
function clearPlayer(){
  clearTimeout(playerTimer);$('.media-player',storyDialog)?.remove();playerContext=null;
  storyDialog.classList.remove('is-playing-episode');
  $('[data-close="story-dialog"]').setAttribute('aria-label','Cerrar historia');
}
function returnFromPlayer(){
  const context=playerContext;if(!context)return;
  clearPlayer();mediaPlaying=false;syncModal();
  if(context.episode){
    const section=$('.episode-section',storyDialog);
    if(section)section.scrollIntoView({block:'start',behavior:'instant'});
  }else storyDialog.scrollTo({top:context.scrollTop,behavior:'instant'});
  const selector=context.episode?`[data-episode="${context.episode}"]`:`[data-play="${context.id}"]`;
  $(selector,storyDialog)?.focus({preventScroll:true});
}
function dismissDialog(d){
  if(d===storyDialog&&playerContext?.episode){returnFromPlayer();return;}
  closeDialog(d);
}
function esc(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function safeURL(value){if(!value)return null;try{const url=new URL(value,location.href);return ['http:','https:'].includes(url.protocol)?url.href:null;}catch{return null;}}
function syncModal(){const open=dialogs.some(d=>d.open);document.body.classList.toggle('modal-open',open);audio.duck(mediaPlaying);house?.setPaused(!started||open);}
function openDialog(d){lastFocus.set(d,document.activeElement);if(!d.open)d.showModal();syncModal();}
function closeDialog(d){if(d?.open)d.close();}
for(const d of dialogs){d.addEventListener('close',()=>{if(d===storyDialog){readers.hide();clearPlayer();storyDialog.classList.remove('is-reading');mediaPlaying=false;}syncModal();const back=lastFocus.get(d),parent=back?.closest('dialog');if(back?.isConnected&&(parent?.open||!dialogs.some(d=>d.open)))back.focus({preventScroll:true});});d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismissDialog(d);}});}
storyDialog.addEventListener('cancel',e=>{if(playerContext?.episode){e.preventDefault();returnFromPlayer();}});
function toast(text){$('#toast').textContent=text;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,4500);}
function soundUI(){for(const b of $$('[data-sound]')){b.setAttribute('aria-pressed',String(audio.enabled));b.setAttribute('aria-label',audio.enabled?'Silenciar música':'Activar música');}$('[data-sound-label]').textContent=audio.enabled?'Música':'Sin música';}
function startSound(){if(!audio.active||audio.enabled&&audio.ctx?.state==='suspended')audio.start().then(soundUI).catch(()=>{audio.enabled=false;soundUI();});}
function startExperience(){
  if(started){startSound();return entryTask||Promise.resolve();}
  if(!house){toast('La casa todavía se está cargando.');return Promise.resolve(false);}
  started=true;startSound();document.body.classList.add('home-opening');syncModal();
  entryTask=house.enter().then(()=>{document.body.classList.remove('home-intro','home-opening');$('#welcome').hidden=true;entryTask=null;syncModal();readers.warm(content.stories);return true;});return entryTask;
}
async function visit(room,story){const ticket=++visitTicket;closeDialog(drawer);closeDialog(storyDialog);await startExperience();if(ticket!==visitTicket||!house)return;syncModal();if(story)house.findStory(story);else if(room)house.goTo(room);$('#three-stage').focus({preventScroll:true});}
function home(){if(entryTask)return;visitTicket++;for(const d of dialogs)closeDialog(d);started=false;house?.home();document.body.classList.add('home-intro');$('#welcome').hidden=false;syncModal();const entryButton=$('#welcome [data-enter]');(entryButton.getClientRects().length?entryButton:$('#three-stage')).focus({preventScroll:true});}
function updateProgress(){
  $('#discovery-count').textContent=discovered.size+' de 6 historias descubiertas';
  for(const b of $$('[data-stop]')){const i=routeOrder.indexOf(b.dataset.stop);b.setAttribute('aria-current',String(i===currentStop));b.classList.toggle('is-discovered',discovered.has(b.dataset.stop));}
  for(const b of $$('#drawer-links [data-story]'))b.classList.toggle('is-discovered',discovered.has(b.dataset.story));
}
function setStop({id,index}){currentStop=index;const s=content.stories.find(s=>s.id===id);const next=$('[data-step="1"]');next.querySelector('span').textContent=index===5?'Primera historia':'Siguiente objeto';next.setAttribute('aria-label',index===5?'Caminar a la primera historia':'Caminar al siguiente objeto');$('#tour-status').textContent=s.object+'. '+s.title+'. Haz clic en su señal para revelar la historia.';updateProgress();if(s.type==='flipbook')readers.prepare(s);}
function renderContent(){
  $('#route-dots').innerHTML=routeOrder.map((id,i)=>{const s=content.stories.find(s=>s.id===id);return '<button data-stop="'+id+'" aria-label="Ir a historia '+(i+1)+': '+esc(s.title)+'"><span>'+(i+1)+'</span></button>';}).join('');
  $('#drawer-links').innerHTML=content.stories.map(s=>`<button data-story="${esc(s.id)}"><span>${esc(s.kind)}</span><strong>${esc(s.title)}</strong></button>`).join('');
  $('#hotspots').innerHTML=content.stories.map(s=>`<button class="hotspot" data-story="${esc(s.id)}" data-hotspot="${esc(s.id)}" aria-label="Abrir ${esc(s.kind)} ${esc(s.title)}, ${esc(s.object)}" hidden><span class="hotspot-ring" aria-hidden="true"></span><span class="hotspot-label"><small>${esc(s.kind)}</small>${esc(s.title)}<em>Haz clic para revelar ↗</em></span></button>`).join('');
}
function showStory(id){
  const s=content?.stories.find(s=>s.id===id);if(!s)return;discovered.add(id);updateProgress();closeDialog(drawer);readers.hide();if(s.type==='flipbook')readers.prepare(s);startSound();mediaPlaying=false;clearPlayer();storyDialog.classList.remove('is-reading');
  const url=safeURL(s.url),media=['youtube','video','audio','flipbook'].includes(s.type)&&url;
  const episodes=s.episodes?.map(ep=>`<article class="episode-item"><button class="episode-card" data-episode="${esc(ep.id)}" aria-label="Reproducir episodio ${ep.number}: ${esc(ep.title)}"><span class="episode-cover"><img src="${esc(ep.image)}" alt="Portada del episodio ${ep.number}: ${esc(ep.title)}" width="1280" height="720" loading="lazy"><span class="episode-play" aria-hidden="true">▷</span></span><span class="episode-caption"><small>EPISODIO ${ep.number}</small><strong>${esc(ep.title)}</strong><span>Escuchar aquí ▷</span></span></button><a class="episode-youtube" href="${esc(safeURL(ep.url)||'')}" target="_blank" rel="noopener noreferrer" aria-label="Abrir episodio ${ep.number} en YouTube (otra pestaña)">Abrir en YouTube ↗</a></article>`).join('');
  const filmAction=id==='corto'?'<div class="film-actions"><button class="solid-button" data-play="corto" '+(url?'':'disabled')+'>Ver cortometraje <span aria-hidden="true">▷</span></button></div>'+(s.provisional?'<p class="pending-note">Mientras llega el estreno, este botón reproduce el videoclip «Estoy bien».</p>':''):null;
  const action=filmAction|| (episodes?`<section class="episode-section" aria-label="Episodios del podcast"><h3>Escucha la historia.</h3><div class="episode-grid">${episodes}</div></section>`:media?`<button class="solid-button" data-play="${esc(id)}">${esc(s.action)} <span aria-hidden="true">${s.type==='flipbook'?'↗':'▷'}</span></button>`:url?`<a class="solid-button" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(s.action)} <span aria-hidden="true">↗</span></a>`:`<p class="pending-note">Esta obra está ${id==='corto'?'en proceso de grabación':'en preparación'}. La encontrarás aquí cuando esté lista.</p><a class="solid-button" href="${esc(content.youtube)}" target="_blank" rel="noopener noreferrer">Visitar el canal de Ruway ↗</a>`);

  const poster=id==='instagram'?`<figure class="story-art phone-preview"><svg class="profile-phone" viewBox="0 0 360 736" role="img" aria-label="Vista previa de la cuenta de Instagram de Elisa dentro de un celular"><defs><clipPath id="instagram-screen"><rect x="18" y="40" width="324" height="649" rx="6"/></clipPath></defs><rect x="1" y="125" width="4" height="58" rx="2" fill="#77877b"/><rect x="355" y="144" width="4" height="74" rx="2" fill="#77877b"/><rect x="4" y="4" width="352" height="728" rx="44" fill="#0c1311" stroke="#77877b" stroke-width="2"/><rect x="18" y="40" width="324" height="649" rx="6" fill="#fff"/><image href="${esc(s.image)}" x="18" y="40" width="324" height="649" preserveAspectRatio="xMidYMid meet" clip-path="url(#instagram-screen)"/><rect x="148" y="19" width="48" height="5" rx="2.5" fill="#55635a"/><circle cx="209" cy="21.5" r="3" fill="#55635a"/><rect x="139" y="708" width="82" height="4" rx="2" fill="#77877b"/></svg><figcaption>Vista previa · @elisaf_1998</figcaption></figure>`:['videoclip','corto','libro','comic'].includes(id)?`<div class="story-art poster-art"><img src="${esc(s.image)}" alt="${id==='corto'?'Póster de Estaré bien':'Portada de '+esc(s.title)}" width="${s.imageWidth||1000}" height="${s.imageHeight||1413}"></div>`:'';
  $('#story-body').innerHTML=`<div class="story-layout ${poster?'':'story-text-only'}">${poster}<article class="story-content"><p class="eyebrow">${esc(s.kind)} · ${esc(s.number)} / 06</p><h2 id="story-title">${esc(s.title)}</h2><p class="story-status">${s.ready?'<span class="status-dot"></span>':''}${esc(s.status)}</p><p class="excerpt">${esc(s.excerpt)}</p><details><summary>Leer la sinopsis</summary><p>${esc(s.synopsis)}</p></details>${action}<p class="story-object">${esc(s.object)} · <button data-find-story="${esc(s.id)}">Encontrarlo en la casa</button></p></article></div>`;
  openDialog(storyDialog);storyDialog.scrollTop=0;
}
function youtubeID(url){try{const u=new URL(url);return u.hostname==='youtu.be'?u.pathname.slice(1):u.searchParams.get('v')||u.pathname.split('/').pop();}catch{return null;}}
function playStory(id,episode){
  const s=episode?{...content.stories.find(s=>s.id==='podcast')?.episodes.find(e=>e.id===episode),kind:'Podcast'}:content.stories.find(s=>s.id===id);if(!s||!safeURL(s.url))return;
  const returnScroll=playerContext?.scrollTop??storyDialog.scrollTop;
  readers.hide();clearPlayer();if(s.type==='flipbook'){mediaPlaying=false;readers.open(s);syncModal();return;}const player=document.createElement('div');player.className='media-player';storyDialog.classList.remove('is-reading');let el;
  if(s.type==='youtube'){
    const vid=s.youtubeId||youtubeID(s.url);if(!/^[a-zA-Z0-9_-]{11}$/.test(vid||'')){toast('Este video todavía no tiene un enlace válido.');return;}
    const host='www.youtube-nocookie.com';
    el=document.createElement('iframe');el.src=`https://${host}/embed/${vid}?autoplay=1&rel=0&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;el.title=`${s.kind}: ${s.title}`;el.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';el.referrerPolicy='strict-origin-when-cross-origin';el.allowFullscreen=true;mediaPlaying=true;
    el.addEventListener('load',()=>{el.contentWindow?.postMessage(JSON.stringify({event:'listening'}),`https://${host}`);for(const name of ['onStateChange','onError'])el.contentWindow?.postMessage(JSON.stringify({event:'command',func:'addEventListener',args:[name]}),`https://${host}`);});
  }else{
    el=document.createElement(s.type==='audio'?'audio':'video');el.src=safeURL(s.url);el.controls=true;el.autoplay=true;el.setAttribute('playsinline','');mediaPlaying=true;
    for(const event of ['play','pause','ended','error'])el.addEventListener(event,()=>{mediaPlaying=event==='play';syncModal();});
  }
  const heading=document.createElement('p');heading.className='player-heading';heading.textContent=s.provisional?'Vista provisional · Estoy bien':episode?`Episodio ${s.number} · ${s.title}`:s.title;
  const loading=document.createElement('p');loading.className='player-loading';loading.setAttribute('role','status');loading.textContent='Cargando el reproductor…';player.append(heading,loading,el);
  const loaded=()=>{if(!player.isConnected)return;loading.hidden=true;clearTimeout(playerTimer);};el.addEventListener(s.type==='youtube'?'load':'loadedmetadata',loaded);
  const bar=document.createElement('div');bar.className='player-actions';
  const link=document.createElement('a');link.href=safeURL(s.url);link.target='_blank';link.rel='noopener noreferrer';link.className='external-player';link.textContent=s.type==='youtube'?'Ver en YouTube ↗':'Abrir en otra pestaña ↗';
  const retry=document.createElement('button');retry.className='small-button player-retry';retry.textContent='Volver a intentar';retry.addEventListener('click',()=>playStory(id,episode));
  playerContext={id,episode,scrollTop:returnScroll};
  if(episode){storyDialog.classList.add('is-playing-episode');$('[data-close="story-dialog"]').setAttribute('aria-label','Cerrar reproducción y volver a los episodios');}
  const close=document.createElement('button');close.className='small-button';close.textContent=episode?'Volver a los episodios':'Cerrar reproductor';close.addEventListener('click',returnFromPlayer);
  bar.append(link,retry,close);player.append(bar);$('#story-body').prepend(player);storyDialog.scrollTo({top:0,behavior:'instant'});close.focus({preventScroll:true});syncModal();
  playerTimer=setTimeout(()=>{if(player.isConnected&&!loading.hidden){loading.textContent='La carga está tardando más de lo esperado. Puedes volver a intentar o usar el enlace del video.';mediaPlaying=false;syncModal();}},10000);
}
window.addEventListener('message',event=>{
  const iframe=$('.media-player iframe',storyDialog);if(!iframe||event.source!==iframe.contentWindow||!['https://www.youtube-nocookie.com','https://www.youtube.com'].includes(event.origin))return;
  let data;try{data=typeof event.data==='string'?JSON.parse(event.data):event.data;}catch{return;}
  const player=iframe.closest('.media-player');
  if(data?.event==='onStateChange'&&[0,1,2,3,5].includes(Number(data.info))){mediaPlaying=[1,3].includes(Number(data.info));$('.player-loading',player).hidden=true;clearTimeout(playerTimer);syncModal();}
  if(data?.event==='onError'){
    mediaPlaying=false;syncModal();clearTimeout(playerTimer);$('.player-loading',player).hidden=true;player.classList.add('has-player-error');
    if(!$('.player-notice',player)){const note=document.createElement('p');note.className='player-notice';note.dataset.playerError=String(data.info);note.setAttribute('role','status');note.textContent=[101,150].includes(Number(data.info))?'YouTube no permite reproducir este video dentro de otras páginas. Usa «Ver en YouTube» para verlo.':'YouTube no pudo reproducir este video aquí. Puedes volver a intentar o usar «Ver en YouTube».';iframe.after(note);}
  }
});
function setRoom(room){const m=roomMeta[room];if(!m)return;$$('[data-room]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.room===room)));$('#tour-status').textContent=`${m.name}. ${content?.stories.filter(s=>s.room===room).map(s=>s.object+': '+s.kind+' '+s.title).join('. ')||''}`;}
const hotspotCache=new Map();
function projectHotspots(points){for(const p of points){let el=hotspotCache.get(p.id);if(!el){el=$(`[data-hotspot="${p.id}"]`);if(el)hotspotCache.set(p.id,el);}if(!el)continue;el.hidden=!p.visible;if(p.visible){el.style.setProperty('--spot-x',`${p.x.toFixed(1)}px`);el.style.setProperty('--spot-y',`${p.y.toFixed(1)}px`);el.classList.toggle('is-flipped',p.x>innerWidth-230);el.style.setProperty('--label-nudge','0px');if(innerWidth<=760){const r=$('.hotspot-label',el).getBoundingClientRect();const n=r.left<12?12-r.left:r.right>innerWidth-12?innerWidth-12-r.right:0;el.style.setProperty('--label-nudge',n+'px');}}}}
function houseUnavailable(){house?.setActive(false);$('#tour-loading').hidden=true;$('#tour-unavailable').hidden=false;$('#welcome').hidden=true;$('#hotspots').hidden=true;document.body.classList.add('house-failed');}
async function loadHouse(){try{const {createHouse}=await import('./house.js?v=20261201-v13');house=await createHouse($('#three-stage'),{onRoom:setRoom,onStop:setStop,onMotion:moving=>{$('#cancel-walk').hidden=!moving;},onProject:projectHotspots,onError:houseUnavailable,onInteract:startExperience,onSelectStory:showStory,onEntrance:t=>document.body.style.setProperty('--entrance',t.toFixed(3)),onDoorProject:p=>{const h=document.getElementById('door-handle');h.hidden=!p.visible;h.style.left=p.x+'px';h.style.top=p.y+'px';}});house.setActive(true);syncModal();$('#tour-loading').hidden=true;}catch(e){console.warn('No se pudo abrir la casa:',e.message);houseUnavailable();}}
document.addEventListener('click',e=>{const b=e.target.closest('button,a');if(!b)return;
  if(b.hasAttribute('data-contact')){closeDialog(drawer);prepareContact();openDialog($('#contact-dialog'));return;}
  if(b.hasAttribute('data-menu')){openDialog(drawer);return;}
  if(b.dataset.close){dismissDialog(document.getElementById(b.dataset.close));return;}
  if(b.hasAttribute('data-sound')){audio.toggle();soundUI();return;}
  if(b.dataset.story){showStory(b.dataset.story);return;}
  if(b.dataset.play){playStory(b.dataset.play);return;}
  if(b.dataset.episode){playStory('podcast',b.dataset.episode);return;}
  if(b.hasAttribute('data-home')){e.preventDefault();home();return;}
  if(b.hasAttribute('data-enter')){visit();return;}
  if(b.dataset.findStory){visit(null,b.dataset.findStory);return;}
  if(b.dataset.room){visit(b.dataset.room);return;}
  if(b.dataset.stop){visit(null,b.dataset.stop);return;}
  if(b.dataset.step){if(currentStop===5&&b.dataset.step==='1')house?.findStory(routeOrder[0]);else house?.step(Number(b.dataset.step));return;}
});
$('#help-toggle').addEventListener('click',()=>openDialog($('#help-dialog')));
$('#cancel-walk').addEventListener('click',()=>{house?.cancelRoute();$('#three-stage').focus({preventScroll:true});});
for(const button of $$('[data-walk]')){
  button.addEventListener('pointerdown',e=>{e.preventDefault();button.setPointerCapture(e.pointerId);house?.control(button.dataset.walk,true);});
  for(const name of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(name,()=>house?.control(button.dataset.walk,false));
  button.addEventListener('keydown',e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();house?.control(button.dataset.walk,true);}});
  button.addEventListener('keyup',e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();house?.control(button.dataset.walk,false);}});
  button.addEventListener('blur',()=>house?.control(button.dataset.walk,false));
}
$('#retry-house').addEventListener('click',()=>location.reload());
$('#music-volume').addEventListener('input',e=>{audio.setVolume(Number(e.target.value)/100);$('#volume-value').textContent=e.target.value+' %';});
document.addEventListener('visibilitychange',()=>{audio.suspend();house?.setDocumentVisible(!document.hidden);});window.addEventListener('blur',()=>house?.clearKeys());
try{const response=await fetch('content.json?v=20261201-v13',{cache:'no-cache'});if(!response.ok)throw Error('content');content=await response.json();renderContent();setRoom('sala');}catch{$('#drawer-links').innerHTML='<p>No se pudieron cargar las historias. <a href="https://www.youtube.com/@Ruway2025" target="_blank" rel="noopener">Visita el canal de Ruway ↗</a></p>';}
soundUI();loadHouse();
