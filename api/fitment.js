const {json}=require('./_shared');
const clean=(value,max=160)=>typeof value==='string'?value.trim().slice(0,max):'';
const partRows=(rows)=>Array.isArray(rows)?rows.filter((item)=>item&&typeof item==='object').slice(0,50).map((item)=>({
  name:clean(item.name||item.description||'Catalog part'),
  oem:clean(item.oem||item.partNumber||item.number,80),
  partNumber:clean(item.partNumber||item.number||item.oem,80)
})):[];

module.exports=async function(req,res){
  if(req.method!=='POST')return json(res,405,{error:'Method not allowed.'});
  const vin=String(req.body?.vin||'').trim().toUpperCase();
  if(!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin))return json(res,400,{error:'Enter a valid 17-character VIN.'});
  try{
    const endpoint=process.env.FITMENT_API_URL, key=process.env.FITMENT_API_KEY;
    if(endpoint){
      if(!key)return json(res,503,{error:'Supplier catalogue credentials are not configured.'});
      const response=await fetch(endpoint,{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({vin}),signal:AbortSignal.timeout(9000)});
      const body=await response.json().catch(()=>({}));
      if(!response.ok)return json(res,502,{error:'Supplier catalogue lookup failed.'});
      const parts=partRows(body.parts);
      return json(res,200,{source:'supplier',vehicle:clean(body.vehicle||body.matchSummary),matchSummary:clean(body.matchSummary||'Supplier catalogue response'),parts,fitmentConfirmed:body.fitmentConfirmed===true});
    }
    const response=await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/${encodeURIComponent(vin)}?format=json`,{signal:AbortSignal.timeout(9000)});
    const body=await response.json().catch(()=>({}));
    if(!response.ok)return json(res,502,{error:'VIN decoder is unavailable.'});
    const decoded=body.Results?.[0]||{};
    const vehicle=[decoded.ModelYear,decoded.Make,decoded.Model,decoded.Trim].filter((v)=>typeof v==='string'&&v.trim()).join(' ');
    return json(res,200,{source:'vpic',vehicle:clean(vehicle),matchSummary:vehicle?`VIN decoded: ${clean(vehicle)}`:'VIN submitted; no vehicle description returned',parts:[],fitmentConfirmed:false});
  }catch(error){console.error('VIN lookup failed:',error.message);return json(res,502,{error:'VIN lookup is unavailable.'});}
};
