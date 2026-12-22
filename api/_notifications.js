function safe(value,limit=160){return String(value||'').replace(/[\r\n]+/g,' ').slice(0,limit);}

async function fetchWithTimeout(url,options){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),7000);
  try{return await fetch(url,{...options,signal:controller.signal});}
  finally{clearTimeout(timer);}
}

async function notifyRequest(request){
  const channels=[];
  const summary=[
    `Request: ${safe(request.id,80)}`,
    `Type: ${safe(request.type,80)}`,
    `Customer: ${safe(request.customerName,100)}`,
    `Phone: ${safe(request.phone,50)}`,
    `Email: ${safe(request.email,160)}`,
    `Vehicle: ${safe(request.vehicle?.name||request.vehicle,160)}`,
    'Open the Project Car Yard admin console to review the request.'
  ].join('\n');

  const emailKey=process.env.RESEND_API_KEY;
  const emailTo=process.env.NOTIFICATIONS_TO_EMAIL;
  const emailFrom=process.env.NOTIFICATIONS_FROM_EMAIL;
  if(emailKey&&emailTo&&emailFrom){
    channels.push(fetchWithTimeout('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${emailKey}`,'Content-Type':'application/json','Idempotency-Key':request.id},body:JSON.stringify({from:emailFrom,to:[emailTo],subject:`New Project Car Yard request ${safe(request.id,80)}`,text:summary})}).then((response)=>{
      if(!response.ok)throw new Error(`email ${response.status}`);
    }));
  }

  const sid=process.env.TWILIO_ACCOUNT_SID;
  const auth=process.env.TWILIO_AUTH_TOKEN;
  const phone=process.env.NOTIFICATIONS_TO_PHONE;
  const smsFrom=process.env.TWILIO_SMS_FROM;
  const whatsappFrom=process.env.TWILIO_WHATSAPP_FROM;
  const sendTwilio=(from,to)=>{
    const form=new URLSearchParams({From:from,To:to,Body:`New Project Car Yard request ${safe(request.id,80)}: ${safe(request.type,80)} from ${safe(request.customerName,100)}. Review the admin console.`});
    const authorization=Buffer.from(`${sid}:${auth}`).toString('base64');
    return fetchWithTimeout(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,{method:'POST',headers:{Authorization:`Basic ${authorization}`,'Content-Type':'application/x-www-form-urlencoded'},body:form}).then((response)=>{
      if(!response.ok)throw new Error(`message ${response.status}`);
    });
  };
  if(sid&&auth&&phone&&smsFrom)channels.push(sendTwilio(smsFrom,phone));
  if(sid&&auth&&phone&&whatsappFrom)channels.push(sendTwilio(`whatsapp:${whatsappFrom.replace(/^whatsapp:/,'')}`,`whatsapp:${phone.replace(/^whatsapp:/,'')}`));

  const settled=await Promise.allSettled(channels);
  settled.forEach((result)=>{if(result.status==='rejected')console.error('Request notification delivery failed:',result.reason?.message||'provider error');});
}

module.exports={notifyRequest};
