const {json,db,authUser}=require('./_shared');
function bearer(req){return /^Bearer (.+)$/i.exec(req.headers.authorization||'')?.[1]||null;}

module.exports=async function(req,res){
  const token=bearer(req);
  if(!token)return json(res,401,{error:'Guest session required.'});
  try{
    const user=await authUser(token);
    if(!user?.is_anonymous)return json(res,401,{error:'Guest session required.'});
    if(req.method==='GET'){
      const rows=await db(`customer_shortlists?user_id=eq.${encodeURIComponent(user.id)}&select=items&limit=1`,{},token);
      return json(res,200,{items:Array.isArray(rows[0]?.items)?rows[0].items:[]});
    }
    if(req.method!=='PUT')return json(res,405,{error:'Method not allowed.'});
    const items=req.body?.items;
    if(!Array.isArray(items)||items.length>200||items.some((item)=>typeof item!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/.test(item)))return json(res,400,{error:'Invalid shortlist.'});
    const uniqueItems=[...new Set(items)];
    const rows=await db('customer_shortlists?on_conflict=user_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},body:JSON.stringify({user_id:user.id,items:uniqueItems,updated_at:new Date().toISOString()})},token);
    return json(res,200,{items:rows[0]?.items||uniqueItems});
  }catch(error){console.error('Shortlist sync failed:',error.message);return json(res,503,{error:'Shortlist sync is unavailable.'});}
};
