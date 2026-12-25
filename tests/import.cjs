// Smoke test the standalone editor with simulated browser events and canvas.
// FFmpeg provides actual source pixels in place of the browser decoder.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
assert.doesNotMatch(html,/<script src=|<link rel="stylesheet"/);
assert.match(html,/<label id="open">[^<]*<input id="file" type="file"[^>]*>\s*<\/label>/);
const elements={};
for(const [_,tag,id] of html.matchAll(/<([^>]*?id="([^"]+)"[^>]*)>/g)){
  elements[id]={value:/value="(.+?)"/.exec(tag)?.[1]||'',style:{},hidden:tag.includes('hidden')};
}
elements.mode.value='ripple';
assert.equal(elements.file.hidden,false);
const dir=fs.mkdtempSync(require('node:os').tmpdir()+'/cine-photo-');
function convert(...args){
  execFileSync('ffmpeg',['-v','error',...args],{stdio:'inherit'});
}
let displayed;
const ctx={
  putImageData(image){displayed=image;},
  createImageData(width,height){return {width,height,data:new Uint8ClampedArray(width*height*4)};}
};
elements.photo.getContext=()=>ctx;
const document={
  getElementById:id=>elements[id],
  createElement:()=>({getContext:()=>({
    fillRect(){},drawImage(img){this.img=img;},getImageData(){return this.img;}
  })})
};
const sandbox={document,performance,URL,Blob,requestAnimationFrame(){},matchMedia(){return {matches:true}},
  createImageBitmap:async file=>{
    fs.writeFileSync(dir+'/input.png',new Uint8Array(await file.arrayBuffer()));
    convert('-y','-i',dir+'/input.png','-pix_fmt','rgba','-f','rawvideo',dir+'/out.rgba');
    return {width:64,height:48,data:new Uint8ClampedArray(fs.readFileSync(dir+'/out.rgba'))};
  }
};
async function run(){
  vm.createContext(sandbox);
  for(const [,source] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) vm.runInContext(source,sandbox);
  elements.direction.value='90';
  for (const mode of ['flow','sweep','glow','flicker','ripple']) {
    elements.mode.value=mode;
    elements.mode.oninput();
    assert.equal(elements.directionControl.hidden,!['flow','sweep'].includes(mode));
    assert.ok(elements.effectHelp.textContent);
  }
  convert('-f','lavfi','-i','testsrc=size=64x48','-frames:v','1',dir+'/fixture.png');
  const file=new File([fs.readFileSync(dir+'/fixture.png')],'photo.PNG',{type:''});
  const picker=elements.file;
  picker.files=[file];
  picker.value=file.name;
  await picker.onchange({target:picker});
  assert.equal(elements.name.textContent,file.name,elements.importStatus.textContent);
  assert.equal(elements.size.textContent,'64 × 48');
  assert.deepEqual(displayed.data,new Uint8ClampedArray(fs.readFileSync(dir+'/out.rgba')));
  assert.equal(picker.value,'');
  assert.equal(picker.disabled,false);
  await document.ondrop({preventDefault(){},dataTransfer:{files:[new File([],'bad.txt')]}});
  assert.match(elements.importStatus.textContent,/Unable to open/);
  assert.equal(elements.name.textContent,file.name);
  await document.onpaste({preventDefault(){},clipboardData:{files:[file]}});
  assert.equal(elements.importStatus.textContent,'');
  console.log('Standalone photo selection, failed drop and paste recovery passed');
}
run().finally(()=>fs.rmSync(dir,{recursive:true}));
