// Public configuration only. Do not put secrets here.
window.BRUNO_FORM_CONFIG={
 endpoint:'/api/bruno-service/requests',
 localeEndpoint:'/api/bruno-service/locale',
 authUrl:null // Use the verified BRUNO sign-in URL if required, never a ChatGPT login.
};
// Payment destinations are decided server-side per validated country after the request is saved
// (Colombia → Wompi · COP $30.000 | United States → Stripe · US$30). The text below is only informative.
window.BRUNO_PAYMENTS={
 CO:{url:'',bankDetails:'Primero el pago seguro con Wompi (PSE, Nequi o tarjeta); con el pago confirmado se abre tu formulario. · Secure Wompi payment first (PSE, Nequi or card); once confirmed, your form opens.'},
 US:{url:'',bankDetails:'Primero el pago seguro con Stripe; con el pago confirmado se abre tu formulario. · Secure Stripe payment first; once confirmed, your form opens.'}
};
