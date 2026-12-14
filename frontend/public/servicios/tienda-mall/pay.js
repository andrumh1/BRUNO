/* Planes $30 · pago PRIMERO, formulario DESPUÉS. Stripe (Payment Link o Checkout) para US · Wompi para Colombia.
   El formulario solo se abre con el pago confirmado (enlace personal por correo y en la página de retorno). */
(function(){
const PLAN=document.body.getAttribute('data-plan')||'A';
const t=(es,en)=>window.BRUNO_LOCALE?.lang==='en'?en:es;
const $=id=>document.getElementById(id);
let plans=null,loaded=false,busy=false,statusMsg=null;const FALLBACK_NAME=['Tienda B-MALL $30','B-MALL Store $30'];
const show=(es,en,kind)=>{statusMsg=[es,en];const el=$('payStatus');if(!el)return;el.textContent=t(es,en);el.dataset.kind=kind||'';};
window.addEventListener('bruno:locale',()=>{if(statusMsg)show(...statusMsg);render();});
fetch('/api/bruno-service/plans').then(r=>r.ok?r.json():null).then(d=>{plans=d&&d.plans?d:null;loaded=true;render();}).catch(()=>{plans=null;loaded=true;render();});
function render(){
 const market=window.BRUNO_LOCALE?.market||'US';const p=plans?.plans?.[PLAN];
 const stripeBtn=$('payStripe'),wompiBox=$('wompiForm'),label=$('payPlanLabel'),mode=$('payMode');
 if(label)label.textContent=p?(t(p.name.es,p.name.en)+' · '+(market==='CO'?p.price_label_co:p.price_label_us)):(loaded?t(...FALLBACK_NAME):(loaded?t(...FALLBACK_NAME):(loaded?t(...FALLBACK_NAME):t('Cargando…','Loading…'))));
 if(stripeBtn){stripeBtn.hidden=market!=='US';stripeBtn.disabled=!plans||!plans.stripe_ready;stripeBtn.textContent=t('Pagar US$30 con Stripe ↗','Pay US$30 with Stripe ↗');}
 if(wompiBox){wompiBox.hidden=market!=='CO';const b=$('payWompi');if(b){b.disabled=!plans||!plans.wompi_ready;b.textContent=plans&&!plans.wompi_ready?t('Pago para Colombia aún no habilitado','Colombia payment not enabled yet'):t('Pagar COP $30.000 con Wompi ↗','Pay COP $30.000 with Wompi ↗');}}
 if(mode)mode.textContent=loaded&&!plans?t('No pudimos conectar con el sistema de pago. Inténtalo más tarde o escríbenos a bruno@brunocard.com.','We could not reach the payment system. Try again later or email bruno@brunocard.com.'):plans?.stripe_mode==='live'?'':t('Entorno de pruebas: no se realizan cobros reales.','Test environment: no real charges are made.');
}
async function payStripe(){
 if(busy)return;busy=true;show('Abriendo el pago seguro…','Opening secure payment…');
 try{
  const p=plans?.plans?.[PLAN];
  if(p?.payment_link_url){location.assign(p.payment_link_url);return;}
  const r=await fetch('/api/bruno-service/plans/'+PLAN+'/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({language:window.BRUNO_LOCALE?.lang||'es'})});
  const d=await r.json();if(!r.ok)throw d;location.assign(d.url);
 }catch(e){const d=e?.detail||e||{};show(d.error||'No pudimos abrir el pago. Inténtalo de nuevo.',d.errorEn||'We could not open the payment. Try again.','error');busy=false;}
}
async function payWompi(ev){
 ev.preventDefault();if(busy)return;const email=$('wompiEmail').value.trim();if(!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)){show('Escribe un correo válido para enviarte el formulario.','Enter a valid email so we can send you the form.','error');return;}
 busy=true;show('Abriendo Wompi…','Opening Wompi…');
 try{const r=await fetch('/api/bruno-service/plans/'+PLAN+'/wompi-checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,name:$('wompiName').value.trim(),language:window.BRUNO_LOCALE?.lang||'es'})});
  const d=await r.json();if(!r.ok)throw d;location.assign(d.url);
 }catch(e){const d=e?.detail||e||{};show(d.error||'No pudimos abrir el pago. Inténtalo de nuevo.',d.errorEn||'We could not open the payment. Try again.','error');busy=false;}
}
async function resend(ev){
 ev.preventDefault();const email=$('resendEmail').value.trim();if(!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)){show('Escribe el correo que usaste al pagar.','Enter the email you used to pay.','error');return;}
 try{const r=await fetch('/api/bruno-service/plans/resend-form',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email})});const d=await r.json();show(d.message||'Listo.',d.messageEn||'Done.','ok');}
 catch{show('No pudimos enviar el correo. Inténtalo más tarde.','We could not send the email. Try again later.','error');}
}
document.addEventListener('DOMContentLoaded',()=>{
 $('payStripe')?.addEventListener('click',payStripe);$('wompiForm')?.addEventListener('submit',payWompi);$('resendForm')?.addEventListener('submit',resend);
 if(new URLSearchParams(location.search).get('cancel')==='1'){show('Pago cancelado: no se realizó ningún cobro. Puedes intentarlo cuando quieras.','Payment cancelled: you were not charged. Try again whenever you want.','error');const b=document.getElementById('contactBubble');if(b){b.open=true;b.scrollIntoView();}}
 render();
});
})();
