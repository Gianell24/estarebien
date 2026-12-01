// Readers stay mounted, so closing a story never reloads the book or loses its page.
export function createReaders(dialog,onClose){
  const host=document.createElement('div');host.id='reader-host';dialog.querySelector('#story-body').before(host);
  const cache=new Map();let active=null,warmTimer;
  function ensure(story){
    if(cache.has(story.id))return cache.get(story.id);
    const panel=document.createElement('section');panel.className='reader-panel';panel.hidden=true;
    const heading=document.createElement('p');heading.className='player-heading';heading.textContent=story.title;
    const stage=document.createElement('div');stage.className='reader-stage';
    const loading=document.createElement('p');loading.className='reader-loading';loading.setAttribute('role','status');loading.textContent='Preparando las páginas…';
    const frame=document.createElement('iframe');frame.title=`${story.kind}: ${story.title}`;frame.allow='fullscreen';frame.allowFullscreen=true;frame.loading='eager';frame.referrerPolicy='strict-origin-when-cross-origin';
    frame.addEventListener('load',()=>{loading.hidden=true;panel.dataset.loaded='true';});
    frame.addEventListener('error',()=>{loading.textContent='El lector está tardando. Puedes abrirlo en otra pestaña.';});
    const bar=document.createElement('div');bar.className='player-actions';const link=document.createElement('a');link.href=story.url;link.target='_blank';link.rel='noopener noreferrer';link.className='external-player';link.textContent='Abrir en otra pestaña ↗';
    const close=document.createElement('button');close.className='small-button';close.textContent='Cerrar lectura';close.onclick=()=>{hide();onClose(story.id);};bar.append(link,close);stage.append(frame,loading);panel.append(heading,stage,bar);host.append(panel);frame.src=story.url;
    const item={panel,frame,close};cache.set(story.id,item);return item;
  }
  function hide(){if(active)active.panel.hidden=true;active=null;dialog.classList.remove('is-reading');}
  function open(story){hide();active=ensure(story);active.panel.hidden=false;dialog.classList.add('is-reading');dialog.scrollTop=0;active.close.focus({preventScroll:true});}
  function warm(stories){if(warmTimer)return;warmTimer=setTimeout(()=>{for(const s of stories.filter(s=>s.type==='flipbook'))ensure(s);},1200);}
  return {open,hide,warm,prepare:ensure};
}
