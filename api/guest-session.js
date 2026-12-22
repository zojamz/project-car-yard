const {json,config}=require('./_shared');

module.exports=async function(req,res){
  if(req.method!=='POST')return json(res,405,{error:'Method not allowed.'});
  const refreshToken=String(req.body?.refreshToken||'');
  if(refreshToken.length>4096)return json(res,400,{error:'Invalid guest session.'});
  try{
    const {url,key}=config();
    const headers={apikey:key,'Content-Type':'application/json'};
    let response=refreshToken?await fetch(`${url}/auth/v1/token?grant_type=refresh_token`,{method:'POST',headers,body:JSON.stringify({refresh_token:refreshToken})}):null;
    if(!response?.ok)response=await fetch(`${url}/auth/v1/signup`,{method:'POST',headers,body:JSON.stringify({data:{is_anonymous:true}})});
    const body=await response.json().catch(()=>({}));
    if(!response.ok||!body.access_token||!body.refresh_token)return json(res,503,{error:'Shortlist sync is unavailable. Use this browser or try again later.'});
    return json(res,200,{access_token:body.access_token,refresh_token:body.refresh_token});
  }catch(error){console.error('Guest session request failed:',error.message);return json(res,503,{error:'Shortlist sync is unavailable. Use this browser or try again later.'});}
};
