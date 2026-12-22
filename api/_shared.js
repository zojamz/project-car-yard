function json(res, status, value) {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(value));
}
function config() {
  const url = process.env.PROJECT_CAR_YARD_SUPABASE_URL;
  const key = process.env.PROJECT_CAR_YARD_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Supabase configuration is missing.');
  return { url: url.replace(/\/$/, ''), key };
}
function bearer(req) { return /^Bearer (.+)$/i.exec(req.headers.authorization || '')?.[1] || null; }
async function authUser(token) {
  const {url,key}=config();
  const r=await fetch(`${url}/auth/v1/user`,{headers:{apikey:key,Authorization:`Bearer ${token}`}});
  return r.ok ? r.json() : null;
}
async function db(path, options = {}, token = null) {
  const {url,key}=config();
  const r=await fetch(`${url}/rest/v1/${path}`,{...options,headers:{apikey:key,Authorization:`Bearer ${token||key}`,'Content-Type':'application/json',...(options.headers||{})}});
  const text=await r.text();
  if(!r.ok) throw new Error(`Database request failed (${r.status}).`);
  if((options.headers?.Prefer||'').includes('return=minimal')||!text) return null;
  return JSON.parse(text);
}
async function requireAdmin(req,res) {
  const token=bearer(req);
  if(!token){json(res,401,{error:'Admin sign in required.'});return null;}
  try {
    const user=await authUser(token);
    if(!user){json(res,401,{error:'Admin sign in required.'});return null;}
    const rows=await db(`admin_users?user_id=eq.${encodeURIComponent(user.id)}&select=user_id&limit=1`,{},token);
    if(!rows.length){json(res,403,{error:'This account is not approved for admin access.'});return null;}
    return token;
  } catch {json(res,503,{error:'Admin access could not be checked.'});return null;}
}
module.exports={json,config,db,authUser,requireAdmin};
