import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { printLandscape } from './landscape.mjs';

const browser = await chromium.launch();
const save = (path,data) => writeFile(path, Buffer.from(data.split(',')[1],'base64'));
try {
  const page=await browser.newPage();
  await mkdir('public/prints',{recursive:true});
  for (const [index,scene] of ['dawn','crossing','night','edo'].entries()) {
    for (const portrait of [false,true]) {
      // Serialize our own drawing function for an otherwise empty browser document.
      const data = await page.evaluate('('+printLandscape.toString()+')('+index+','+portrait+')'+
        '.map(canvas => canvas.toDataURL("image/webp", .91))');
      for (const [layer,url] of data.entries()){
        await save('public/prints/'+scene+(portrait?'-tall':'')+'-'+layer+'.webp',url);
      }
    }
  }
  const noise=await page.evaluate(()=>{
    const tile=document.createElement('canvas');
    tile.width=tile.height=220;
    const ctx=tile.getContext('2d');
    const image=ctx.createImageData(220,220);
    let n=42;
    for(let i=0;i<image.data.length;i+=4){
      n=n*16807%2147483647;
      image.data.fill(n%256,i,i+3);
      image.data[i+3]=255;
    }
    ctx.putImageData(image,0,0);
    return tile.toDataURL('image/webp',.82);
  });
  await save('public/prints/grain.webp',noise);
} finally {
  await browser.close();
}
