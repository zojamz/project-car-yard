const {json,db,requireAdmin}=require('../_shared');
const keys=['buildList','pickQueue','priorityJobs','archivedInquiries'];
module.exports=async function(req,res){
  const token=await requireAdmin(req,res); if(!token)return;
  try {
    if(req.method==='GET'){
      const rows=await db('yard_desk_state?state_key=eq.primary&select=payload,updated_at',{},token);
      return json(res,200,{state:rows[0]?.payload||{},revision:rows[0]?.updated_at||null});
    }
    if(req.method!=='PUT')return json(res,405,{error:'Method not allowed.'});
    const state=req.body?.state, revision=req.body?.revision;
    if(!state||typeof state!=='object'||Array.isArray(state)||typeof revision!=='string')return json(res,400,{error:'Invalid yard state.'});
    if(JSON.stringify(state).length>64000||keys.some(k=>!Array.isArray(state[k])||state[k].length>200))return json(res,400,{error:'Yard state is too large or incomplete.'});
    const rows=await db(`yard_desk_state?state_key=eq.primary&updated_at=eq.${encodeURIComponent(revision)}&select=updated_at`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({payload:Object.fromEntries(keys.map(k=>[k,state[k]])),updated_at:new Date().toISOString()})},token);
    if(!rows.length)return json(res,409,{error:'Another admin changed the yard desk. Reload and try again.'});
    return json(res,200,{revision:rows[0].updated_at});
  }catch(error){console.error('Yard state operation failed:',error.message);return json(res,503,{error:'Yard state could not be saved.'});}
};
