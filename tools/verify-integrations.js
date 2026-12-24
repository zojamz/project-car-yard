'use strict';

const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const sourceFiles=[
  'index.html','cars.html',
  ...['js','src/lib','scripts','tools'].flatMap((relative)=>fs.readdirSync(path.join(root,relative)).filter((name)=>name.endsWith('.js')||name.endsWith('.mjs')).map((name)=>path.join(relative,name)))
];
const paidOrWatermarked=[
  [/https?:\/\/(?:api\.)?openai\.com\b/i,'OpenAI hosted API'],
  [/https?:\/\/(?:api\.)?runwayml\.com\b/i,'Runway API'],
  [/https?:\/\/(?:api\.)?klingai\.com\b/i,'Kling API'],
  [/https?:\/\/(?:api\.)?fal\.ai\b/i,'fal.ai API'],
  [/https?:\/\/(?:generativelanguage|customsearch)\.googleapis\.com\b/i,'Google paid API'],
  [/https?:\/\/api\.bing\.microsoft\.com\b/i,'Bing Search API'],
  [/https?:\/\/[^\s"']*spline\.design\b/i,'Spline embed']
];
for(const relative of sourceFiles){
  const text=fs.readFileSync(path.join(root,relative),'utf8');
  for(const [pattern,label] of paidOrWatermarked) if(pattern.test(text)) throw new Error(`${label} reference found in ${relative}`);
}

const pipelineDoc=fs.readFileSync(path.join(root,'MEDIA_PIPELINE.md'),'utf8');
if(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(pipelineDoc)) throw new Error('MEDIA_PIPELINE.md must not contain an email address.');
const allowedPlaceholders=new Set(['your-pixabay-key','your-coverr-key','your-contact-email']);
const configuredDocValues=[...pipelineDoc.matchAll(/\$env:[A-Z0-9_]+\s*=\s*'([^']*)'/g)].map((match)=>match[1]);
if(configuredDocValues.some((value)=>!allowedPlaceholders.has(value))) throw new Error('MEDIA_PIPELINE.md contains a non-approved environment placeholder.');
for(const expected of allowedPlaceholders) if(!configuredDocValues.includes(expected)) throw new Error(`MEDIA_PIPELINE.md is missing the ${expected} placeholder.`);

const envTemplate=fs.readFileSync(path.join(root,'.env.example'),'utf8');
for(const key of ['ADMIN_EMAIL','ADMIN_PASSWORD']){
  const value=envTemplate.match(new RegExp(`^${key}=(.*)$`,'m'))?.[1]?.trim()||'';
  if(value) throw new Error(`${key} must be blank in the tracked .env.example.`);
}
const server=fs.readFileSync(path.join(root,'server.js'),'utf8');
if(/process\.env\.ADMIN_(?:EMAIL|PASSWORD)\s*\|\|\s*['"][^'"]+['"]/i.test(server)) throw new Error('Server contains a hard-coded admin credential fallback.');

const sensitiveNames=['MEDIA_CONTACT_EMAIL','PIXABAY_API_KEY','COVERR_API_KEY','OPENVERSE_CLIENT_ID','OPENVERSE_CLIENT_SECRET','UNSPLASH_ACCESS_KEY','ADMIN_EMAIL','ADMIN_PASSWORD','AUTH_SECRET'];
const sensitiveValues=sensitiveNames.map((name)=>[name,process.env[name]]).filter(([,value])=>typeof value==='string'&&value.length>0);
const textExtensions=new Set(['.css','.html','.ipynb','.js','.json','.md','.mjs','.txt','.yaml','.yml']);
const workspaceTextFiles=[];
const logFiles=[];
function collectWorkspaceFiles(directory){
  for(const entry of fs.readdirSync(directory,{withFileTypes:true})){
    if(entry.name==='.git'||entry.name==='node_modules'||entry.name==='media-cache'||entry.name==='video-jobs')continue;
    const file=path.join(directory,entry.name);
    if(entry.isDirectory()) collectWorkspaceFiles(file);
    else if(/\.log$/i.test(entry.name)) logFiles.push(file);
    else if(entry.name!=='.env'&&(entry.name==='.env.example'||textExtensions.has(path.extname(entry.name).toLowerCase())))workspaceTextFiles.push(file);
  }
}
collectWorkspaceFiles(root);
const literalCredentialPatterns=[
  /\bAKIA[A-Z0-9]{16}\b/,
  /\bAIza[0-9A-Za-z_-]{30,}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
  /^\s*(?:PIXABAY_API_KEY|COVERR_API_KEY|OPENVERSE_CLIENT_SECRET|UNSPLASH_ACCESS_KEY|MEDIA_CONTACT_EMAIL|ADMIN_PASSWORD|AUTH_SECRET)\s*=\s*['"]?(?!your-|replace-|change-|placeholder|\s*$)[A-Za-z0-9._-]{12,}/im
];
for(const file of [...new Set([...workspaceTextFiles,...logFiles])]){
  if(!fs.existsSync(file))continue;
  const contents=fs.readFileSync(file,'utf8');
  for(const [name,value] of sensitiveValues) if(contents.includes(value)) throw new Error(`Configured ${name} value found in a tracked source or project log.`);
  for(const pattern of literalCredentialPatterns) if(pattern.test(contents)) throw new Error(`Credential-like literal found in ${path.relative(root,file)}.`);
}
console.log(`INTEGRATIONS_VERIFIED: scanned ${sourceFiles.length} shipped HTML/JavaScript files, ${workspaceTextFiles.length} project text files, approved doc placeholders, and ${logFiles.length} project logs; no paid API endpoints, Spline embeds, or credential-like literals.`);
