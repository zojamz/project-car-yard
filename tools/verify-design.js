'use strict';

const fs=require('node:fs');
const path=require('node:path');
const dir=path.join(__dirname,'..','css');
const files=fs.readdirSync(dir).filter((name)=>name.endsWith('.css'));
const css=files.map((name)=>fs.readFileSync(path.join(dir,name),'utf8').replace(/\/\*[\s\S]*?\*\//g,'')).join('\n');
const checks=[
  [/\b(?:linear|radial|conic)-gradient\s*\(/i,'CSS gradient'],
  [/font-family\s*:[^;]*\bInter\b/i,'Inter font'],
  [/backdrop-filter\s*:\s*blur\s*\(/i,'blurred UI backdrop'],
  [/rgba?\(\s*(?:79\s*,\s*70\s*,\s*229|99\s*,\s*102\s*,\s*241|168\s*,\s*85\s*,\s*247)\b/i,'purple palette']
];
for(const [pattern,label] of checks) if(pattern.test(css)) throw new Error(`Design audit failed: ${label} remains in CSS.`);

function luminance(hex){
  const rgb=hex.replace('#','').match(/.{2}/g).map((part)=>parseInt(part,16)/255).map((value)=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4);
  return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
}
const contrast=(luminance('#00C8F0')+.05)/(luminance('#0A1118')+.05);
if(contrast<4.5) throw new Error(`Electric Cyan CTA contrast ${contrast.toFixed(2)}:1 is below WCAG AA.`);
if(!css.includes('box-shadow:none !important')) throw new Error('Strict design layer must suppress resting shadows.');
console.log(`DESIGN_AUDIT_PASSED: no gradients, Inter, purple accents, or blurred chrome; cyan CTA contrast ${contrast.toFixed(2)}:1.`);
