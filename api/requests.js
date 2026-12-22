const crypto=require('node:crypto');
const {json,db}=require('./_shared');
const {notifyRequest}=require('./_notifications');
module.exports=async function(req,res){
  if(req.method!=='POST')return json(res,405,{error:'Method not allowed.'});
  const p=req.body;
  if(!p||typeof p!=='object'||Array.isArray(p))return json(res,400,{error:'Invalid request.'});
  const customerName=String(p.customerName||'').trim();
  const phone=String(p.phone||'').trim();
  const email=String(p.email||'').trim();
  if(!customerName||(!phone&&!email))return json(res,400,{error:'Name and a phone number or email are required.'});
  if(customerName.length>100||phone.length>50||email.length>160||JSON.stringify(p).length>16000)return json(res,400,{error:'Request details are too long.'});
  const attachmentPath=String(p.attachmentPath||'');
  if(attachmentPath&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(pdf|jpg|jpeg|png|webp)$/i.test(attachmentPath))return json(res,400,{error:'Invalid attachment reference.'});
  const id=`REQ-${crypto.randomUUID().toUpperCase()}`;
  const record={...p,id,type:String(p.type||'inquiry'),status:'New',createdAt:new Date().toISOString(),customerName,phone,email};
  const vehicle=String(record.vehicle?.name||record.vehicle||'General inquiry').slice(0,160);
  const part=String(record.type||'General inquiry').slice(0,180);
  try{
    await db('parts_requests',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({reference:id,request_id:id,name:customerName,contact:(phone||email).slice(0,160),vehicle,vin:String(record.vin||'').slice(0,32)||null,part,notes:String(record.notes||'').slice(0,1200)||null,status:'New',demo:true,payload:record})});
    await notifyRequest(record);
    return json(res,201,{request:record});
  }catch(error){console.error('Request insert failed:',error.message);return json(res,503,{error:'Request could not be saved. Please try again.'});}
};
