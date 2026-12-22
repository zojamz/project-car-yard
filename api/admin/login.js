const {json,config,authUser}=require('../_shared');
module.exports=async function(req,res){
  if(req.method!=='POST')return json(res,405,{error:'Method not allowed.'});
  const email=String(req.body?.email||'').trim(),password=String(req.body?.password||'');
  if(!email||!password)return json(res,400,{error:'Email and password are required.'});
  try{
    const {url,key}=config();
    const r=await fetch(`${url}/auth/v1/token?grant_type=password`,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email,password})});
    const body=await r.json().catch(()=>({}));
    if(!r.ok||!body.access_token)return json(res,401,{error:'Email or password did not match.'});
    const user=await authUser(body.access_token);
    return json(res,200,{access_token:body.access_token,user:{id:user.id,email:user.email}});
  }catch{return json(res,503,{error:'Sign in service is unavailable.'});}
};
