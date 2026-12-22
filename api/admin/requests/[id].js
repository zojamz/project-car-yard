const {json,db,requireAdmin}=require('../../_shared');
const statuses=new Set(['New','Reviewed','Approved','In Workshop','Dispatched','Completed','Cancelled']);
module.exports=async function(req,res){
  const token=await requireAdmin(req,res);if(!token)return;
  const id=String(req.query?.id||'');if(!id)return json(res,400,{error:'Request ID is required.'});
  try{
    if(req.method==='DELETE'){await db(`parts_requests?request_id=eq.${encodeURIComponent(id)}`,{method:'DELETE',headers:{Prefer:'return=minimal'}},token);return json(res,200,{ok:true});}
    if(req.method!=='PATCH')return json(res,405,{error:'Method not allowed.'});
    const rows=await db(`parts_requests?request_id=eq.${encodeURIComponent(id)}&select=payload`,{},token);
    if(!rows.length)return json(res,404,{error:'Request not found.'});
    const patch=req.body||{};const current=rows[0].payload||{};
    if(patch.status!==undefined&&!statuses.has(patch.status))return json(res,400,{error:'Invalid request status.'});
    if(patch.adminNotes!==undefined&&(typeof patch.adminNotes!=='string'||patch.adminNotes.length>4000))return json(res,400,{error:'Invalid admin notes.'});
    const updated={...current,...patch,updatedAt:new Date().toISOString()};
    const saved=await db(`parts_requests?request_id=eq.${encodeURIComponent(id)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({payload:updated,status:updated.status})},token);
    return json(res,200,{request:updated});
  }catch(error){console.error('Admin request update failed:',error.message);return json(res,503,{error:'Could not update request.'});}
};
