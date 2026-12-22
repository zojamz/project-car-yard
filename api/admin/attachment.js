const {json,config,requireAdmin}=require('../_shared');
module.exports=async function(req,res){
  const token=await requireAdmin(req,res); if(!token)return;
  if(req.method!=='GET')return json(res,405,{error:'Method not allowed.'});
  const path=String(req.query?.path||'');
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(pdf|jpg|jpeg|png|webp)$/i.test(path))return json(res,400,{error:'Invalid attachment path.'});
  try{
    const {url,key}=config();
    const response=await fetch(`${url}/storage/v1/object/sign/logbook-uploads/${path.split('/').map(encodeURIComponent).join('/')}`,{method:'POST',headers:{apikey:key,Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:300})});
    const body=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error('Storage signing failed.');
    return json(res,200,{url:body.signedURL?.startsWith('http')?body.signedURL:`${url}/storage/v1${body.signedURL}`});
  }catch(error){console.error('Attachment signing failed:',error.message);return json(res,503,{error:'Attachment could not be opened.'});}
};
