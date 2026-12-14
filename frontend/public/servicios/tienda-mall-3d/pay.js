/* Plan D · Plan 50 B-Mall (tienda 3D) US$50 · pago PRIMERO con Stripe, formulario DESPUÉS (mismo patrón técnico que los demás planes).
   El formulario solo se abre con el pago confirmado (enlace personal por correo y en la página de retorno). */
(function(){
const PLAN='D';
const t=(es,en)=>window.BRUNO_LOCALE?.lang==='en'?en:es;
const $=id=>document.getElementById(id);
let plans=null,loaded=false,busy=false,statusMsg=null;const FALLBACK_NAME=['B-Mall 3D $50','B-Mall 3D $50'];
const show=(es,en,kind)=>{statusMsg=[es,en];const el=$('payStatus');if(!el)return;el.textContent=t(es,en);el.dataset.kind=kind||'';};
window.addEventListener('bruno:locale',()=>{if(statusMsg)show(...statusMsg);render();});
fetch('/api/bruno-service/plans').then(r=>r.ok?r.json():null).then(d=>{plans=d&&d.plans?d:null;loaded=true;render();}).catch(()=>{plans=null;loaded=true;render();});
function render(){
 const p=plans?.plans?.[PLAN];const label=p?.price_label_us||'US$50';
 const stripeBtn=$('payStripe'),planLabel=$('payPlanLabel'),mode=$('payMode');
 if(planLabel)planLabel.textContent=p?(t(p.name.es,p.name.en)+' · '+label):(loaded?t(...FALLBACK_NAME):(loaded?t(...FALLBACK_NAME):t('Cargando…','Loading…')));
 if(stripeBtn){stripeBtn.disabled=!plans||!plans.stripe_ready;stripeBtn.textContent=t('Pagar '+label+' con Stripe ↗','Pay '+label+' with Stripe ↗');}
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
async function resend(ev){
 ev.preventDefault();const email=$('resendEmail').value.trim();if(!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)){show('Escribe el correo que usaste al pagar.','Enter the email you used to pay.','error');return;}
 try{const r=await fetch('/api/bruno-service/plans/resend-form',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email})});const d=await r.json();show(d.message||'Listo.',d.messageEn||'Done.','ok');}
 catch{show('No pudimos enviar el correo. Inténtalo más tarde.','We could not send the email. Try again later.','error');}
}
document.addEventListener('DOMContentLoaded',()=>{
 $('payStripe')?.addEventListener('click',payStripe);$('resendForm')?.addEventListener('submit',resend);
 if(new URLSearchParams(location.search).get('cancel')==='1'){show('Pago cancelado: no se realizó ningún cobro. Puedes intentarlo cuando quieras.','Payment cancelled: you were not charged. Try again whenever you want.','error');const b=document.getElementById('contactBubble');if(b){b.open=true;b.scrollIntoView();}}
 render();
});
})();
