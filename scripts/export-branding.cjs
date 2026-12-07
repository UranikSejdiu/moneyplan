// Reproducible vector and PNG exports. Sharp is a development-only dependency.
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');
const out = path.resolve(__dirname, '../assets/branding');
// Monthly: a calendar page with binder tabs and a three-quarter progress ring.
// No money imagery, so the launcher icon doesn't read as a banking app.
const sage = '#3d5a80', cream = '#f8f9f4', dark = '#111813';
const MARK = `M 282 272 H 340 V 248 A 36 36 0 0 1 412 248 V 272
H 612 V 248 A 36 36 0 0 1 684 248 V 272 H 742
A 70 70 0 0 1 812 342 V 742 A 70 70 0 0 1 742 812
H 282 A 70 70 0 0 1 212 742 V 342 A 70 70 0 0 1 282 272 Z
M 684 542 A 172 172 0 1 1 512 370 A 32 32 0 0 1 512 434
A 108 108 0 1 0 620 542 A 32 32 0 0 1 684 542 Z`;
const geometry = '';
function svg(color,background,wordmark=false,inset=false){return `<svg xmlns="http://www.w3.org/2000/svg" width="${wordmark?1800:1024}" height="1024" viewBox="0 0 ${wordmark?1800:1024} 1024">${geometry}${background?`<rect width="100%" height="100%" fill="${background}"/>`:''}<g transform="${inset ? "translate(112.64 112.64) scale(.78)" : ""}"><path fill-rule="evenodd" fill="${color}" d="${MARK}"/></g>${wordmark?`<text x="950" y="555" font-family="sans-serif" font-size="145" font-weight="600" letter-spacing="-5" fill="${color}">Monthly</text>`:''}</svg>`;}
async function png(name,color,background,size=1024){const input=svg(color,background,false,["adaptive-foreground","monochrome"].includes(name));await fs.writeFile(path.join(out,name+'.svg'),input);await sharp(Buffer.from(input)).resize(size,size).png().toFile(path.join(out,name+'.png'));}
(async()=>{
  await fs.mkdir(out,{recursive:true});
  await png('icon',cream,sage);
  await png('store-icon',cream,sage,512);
  await png('adaptive-foreground',cream,null);
  await png('monochrome','#ffffff',null);
  await png('logo-light',sage,null);
  await png('logo-dark',cream,null);
  await png('splash-light','#000000',null,512);
  await png('splash-dark','#ffffff',null,512);
  for(const [name,color] of [['wordmark-light',sage],['wordmark-dark',cream]]){
    const source=svg(color,null,true);await fs.writeFile(path.join(out,name+'.svg'),source);await sharp(Buffer.from(source)).png().toFile(path.join(out,name+'.png'));
  }
  const tiles=[];
  for(const [i,name] of ['icon','logo-light','logo-dark','monochrome'].entries()){
    const bg=i===1?'#f8f9f4':i===0?'#e6ebdf':'#111813';
    const tile=await sharp({create:{width:400,height:450,channels:4,background:bg}}).composite([
      {input:await sharp(path.join(out,name+'.png')).resize(300,300).toBuffer(),left:50,top:30},
      {input:Buffer.from(`<svg width="400" height="70"><text x="200" y="40" text-anchor="middle" font-family="sans-serif" font-size="19" fill="${i<2?sage:cream}">${['Launcher','Light surfaces','Dark surfaces','Android themed'][i]}</text></svg>`),left:0,top:350}
    ]).png().toBuffer();
    tiles.push({input:tile,left:(i%2)*400,top:Math.floor(i/2)*450});
  }
  await sharp({create:{width:800,height:900,channels:4,background:cream}}).composite(tiles).png().toFile(path.join(out,'brand-preview.png'));
  console.log('Monthly branding exported to '+out);
})().catch(error=>{console.error(error);process.exitCode=1;});
