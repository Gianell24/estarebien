// The static site prepares a draft. Sending remains an explicit action in the visitor's mailbox.
export function setupContact(){
  const form=document.querySelector('#contact-form'),status=document.querySelector('#contact-status');
  const actions=document.createElement('div');actions.className='contact-draft-actions';actions.hidden=true;status.after(actions);
  const invalidate=()=>{actions.hidden=true;status.hidden=true;form.dataset.kState='editing';};
  form.addEventListener('input',invalidate);
  form.addEventListener('submit',e=>{
    e.preventDefault();if(!form.reportValidity())return;if(form.elements._website.value)return;
    const name=form.elements.name.value.trim(),email=form.elements.email.value.trim(),message=form.elements.message.value.trim();
    if(!name||!message){status.hidden=false;status.textContent='Completa tu nombre y mensaje.';return;}
    const recipient='ruwayproducciones@gmail.com',subject='Estaré bien · Mensaje de '+name.replace(/[\r\n]/g,' '),body=`Nombre: ${name}\nCorreo: ${email}\n\n${message}`;
    const mail='mailto:'+recipient+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
    const gmail=new URL('https://mail.google.com/mail/');gmail.search=new URLSearchParams({view:'cm',fs:'1',to:recipient,su:subject,body}).toString();
    actions.replaceChildren();
    for(const [label,url] of [['Abrir mi correo ↗',mail],['Abrir en Gmail ↗',gmail.href]]){
      const link=document.createElement('a');link.className='small-button';link.href=url;link.textContent=label;
      if(url.startsWith('https:')){link.target='_blank';link.rel='noopener noreferrer';}actions.append(link);
    }
    status.hidden=false;status.textContent='Tu mensaje está preparado. Elige dónde revisarlo y enviarlo; todavía no se ha enviado.';actions.hidden=false;form.dataset.kState='draft';status.focus({preventScroll:true});
  });
  return ()=>{};
}
