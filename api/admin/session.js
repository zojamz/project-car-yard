const {json,requireAdmin}=require('../_shared');
module.exports=async function(req,res){if(req.method!=='GET')return json(res,405,{error:'Method not allowed.'});const token=await requireAdmin(req,res);if(!token)return;return json(res,200,{authenticated:true});};
