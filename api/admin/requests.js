const {json,db,requireAdmin}=require('../_shared');
module.exports=async function(req,res){
  const token=await requireAdmin(req,res);if(!token)return;
  try{
    if(req.method==='GET'){
      const rows=await db('parts_requests?select=payload&order=created_at.desc&limit=500',{},token);
      return json(res,200,{requests:rows.map(x=>x.payload).filter(Boolean)});
    }
    if(req.method==='DELETE'){
      await db('parts_requests?id=not.is.null',{method:'DELETE',headers:{Prefer:'return=minimal'}},token);
      return json(res,200,{ok:true});
    }
    return json(res,405,{error:'Method not allowed.'});
  }catch(error){console.error('Admin request list failed:',error.message);return json(res,503,{error:'Could not load requests.'});}
};
