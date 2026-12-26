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
for (const control of Object.values(elements)) control.setAttribute=(key,value)=>control[key]=value;
elements.suggestions.replaceChildren=()=>{elements.suggestions.children=[];};
elements.suggestions.appendChild=button=>elements.suggestions.children.push(button);
elements.mode.value='ripple';
assert.equal(elements.file.hidden,false);
elements.layers.replaceChildren=()=>{elements.layers.children=[];};
elements.layers.appendChild=opt=>elements.layers.children.push(opt);
elements.target.replaceChildren=()=>{elements.target.children=[];};
elements.target.appendChild=opt=>elements.target.children.push(opt);
const dir=fs.mkdtempSync(require('node:os').tmpdir()+'/cine-photo-');
function convert(...args){
  execFileSync('ffmpeg',['-v','error',...args],{stdio:'inherit'});
}
let displayed;
const ctx={
  putImageData(image){displayed=image;},
  createImageData(width,height){return {width,height,data:new Uint8ClampedArray(width*height*4)};}
};
for (const name of ['save','restore','beginPath','lineTo','closePath','fill','stroke','setLineDash']) ctx[name]=()=>{};
const canvas=elements.photo;
canvas.getContext=()=>ctx;
canvas.getBoundingClientRect=()=>({left:0,top:0,width:canvas.width/2,height:canvas.height/2});
canvas.setPointerCapture=()=>{};
canvas.hasPointerCapture=()=>false;
const pointer=(x,y)=>({clientX:x/2,clientY:y/2,isPrimary:true,pointerId:1,button:0});
const document={
  getElementById:id=>elements[id],
  createElement:()=>({setAttribute(){},appendChild(child){if (child.textContent) this.textContent=child.textContent;},getContext:()=>({
    createImageData:ctx.createImageData,putImageData(){},
    fillRect(){},drawImage(img){this.img=img;},getImageData(){return this.img;}
  })})
};
const sandbox={setTimeout,Response,CompressionStream,document,performance,URL,Blob,requestAnimationFrame(){},matchMedia(){return {matches:true}},
  createImageBitmap:async file=>{
    fs.writeFileSync(dir+'/input.png',new Uint8Array(await file.arrayBuffer()));
    convert('-y','-i',dir+'/input.png','-pix_fmt','rgba','-f','rawvideo',dir+'/out.rgba');
    return {width:64,height:48,data:new Uint8ClampedArray(fs.readFileSync(dir+'/out.rgba'))};
  }
};
async function run(){
  vm.createContext(sandbox);
  for(const [,source] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) vm.runInContext(source,sandbox);
  const maskSize=()=>vm.runInContext('mask.reduce((n,p)=>n+p,0)',sandbox);
  const initial=maskSize();
  const suggestion=elements.suggestions.children.find(button=>button.textContent.includes('Pulsing glow'));
  suggestion.onclick();
  assert.equal(elements.mode.value,'glow');
  assert.equal(elements.overlay.checked,true);
  assert.equal(elements.add['aria-pressed'],'true');
  assert.ok(maskSize()>0 && maskSize()<initial);
  elements.undo.onclick();
  assert.equal(elements.mode.value,'ripple');
  assert.equal(maskSize(),initial);
  elements.animateScene.onclick();
  assert.equal(elements.layers.children.length,2);
  elements.layers.value='1';
  elements.layers.onchange();
  elements.cycles.value='3';
  elements.cycles.oninput();
  elements.layers.value='0';
  elements.layers.onchange();
  assert.equal(elements.cycles.value,1);
  elements.layers.value='1';
  elements.layers.onchange();
  assert.equal(elements.cycles.value,3);
  elements.match.onclick();
  assert.ok(elements.matchStatus.textContent);
  elements.undo.onclick();
  elements.remove.onclick();
  assert.equal(elements.layers.children.length,1);
  elements.undo.onclick();
  assert.equal(elements.layers.children.length,2);
  elements.undo.onclick();
  assert.equal(elements.layers.children.length,1);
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
  canvas.onpointerdown(pointer(5,5));
  canvas.onpointerup(pointer(5,5));
  assert.equal(maskSize(),0);
  assert.equal(elements.undo.disabled,true);
  function box(x,y,n,cancel=false) {
    canvas.onpointerdown(pointer(x,y));
    canvas.onpointermove(pointer(x+n,y));
    canvas.onpointermove(pointer(x+n,y+n));
    if (cancel) document.onkeydown({key:'Escape'});
    canvas.onpointerup(pointer(x,y+n));
  }
  box(0,0,10);
  assert.equal(maskSize(),100);
  box(15,15,12,true);
  assert.equal(maskSize(),100);
  elements.add.onclick();
  box(54,38,10);
  assert.equal(maskSize(),200);
  elements.subtract.onclick();
  box(1,1,5);
  assert.equal(maskSize(),175);
  elements.undo.onclick();
  assert.equal(maskSize(),200);
  assert.equal(picker.value,'');
  assert.equal(picker.disabled,false);
  await document.ondrop({preventDefault(){},dataTransfer:{files:[new File([],'bad.txt')]}});
  assert.match(elements.importStatus.textContent,/Unable to open/);
  assert.equal(elements.name.textContent,file.name);
  await document.onpaste({preventDefault(){},clipboardData:{files:[file]}});
  assert.equal(elements.importStatus.textContent,'');
  // Simulated inference exercises the adapter and UI without downloading weights.
  vm.runInContext(`vision=Promise.resolve({
    RawImage:class { constructor(pixels,w,h){this.width=w;this.height=h;} rgb(){return this;} },
    model:async image=>['plant','wall','lamp'].map((label,j)=>({label,mask:{
      data:Uint8Array.from({length:image.width*image.height},(_,i)=>Math.floor(i%image.width*3/image.width)===j?255:0)
    }}))
  })`,sandbox);
  await sandbox.analyzeScene();
  assert.match(elements.objects.textContent,/plant, wall, lamp/);
  assert.ok(elements.suggestions.children.some(button=>button.textContent.includes('Rooted plant')));
  elements.animateScene.onclick();
  assert.ok(elements.layers.children.length>=1);
  elements.analyze.onclick();
  assert.equal(elements.objects.textContent,'');
  elements.prompt.value='Only steam twice to the left. No rain.';
  elements.direct.onclick();
  assert.equal(elements.mode.value,'vapor');
  assert.equal(elements.cycles.value,2);
  assert.equal(elements.wind.value,-65);
  canvas.onpointerdown(pointer(2,2));
  canvas.onpointermove(pointer(42,40));
  canvas.onpointerup(pointer(42,40));
  assert.equal(maskSize(),40*38);
  elements.lockBrush.onclick();
  canvas.onpointerdown(pointer(16,12));
  canvas.onpointerup(pointer(16,12));
  elements.prompt.value='Rain and flames';
  elements.direct.onclick();
  assert.equal(elements.layers.children.length,2);
  assert.equal(vm.runInContext('locks[12*64+16]',sandbox),1);
  elements.clearLocks.onclick();
  assert.equal(vm.runInContext('locks[12*64+16]',sandbox),0);
  elements.undo.onclick();
  assert.equal(vm.runInContext('locks[12*64+16]',sandbox),1);
  elements.format.value='png';
  const pending=elements.export.onclick();
  elements.cancel.onclick();
  await pending;
  assert.match(elements.status.textContent,/cancelled/);
  for(const format of ['png','gif']){
    elements.format.value=format;
    await elements.export.onclick();
    assert.equal(elements.download.hidden,false,elements.status.textContent);
    assert.equal(elements.download.download,'photo-loop.'+format);
  }
  console.log('Standalone import, suggestions, lasso, layer editing and simulated inference passed');
}
run().finally(()=>fs.rmSync(dir,{recursive:true}));
