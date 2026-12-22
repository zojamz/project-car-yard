const {json,config}=require('./_shared');
module.exports=function(req,res){
  if(req.method!=='GET')return json(res,405,{error:'Method not allowed.'});
  try{const {url,key}=config();return json(res,200,{supabaseUrl:url,publishableKey:key});}
  catch{return json(res,503,{error:'Storage is not configured.'});}
};
