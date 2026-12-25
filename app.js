'use strict';
const el=id=>document.getElementById(id);
const canvas=el('photo'),ctx=canvas.getContext('2d',{willReadFrequently:true});
const timeline=el('timeline'),overlay=el('overlay'),radius=el('radius');
const statusBox=el('status'),save=el('download');
let scene,mask,model,frame,display,undoStack=[],tool='smart',last;
let playing=false,busy=false,start=0,current=0,total=60,baseName='stillwater';

function resetExport() {
  if (!save.hidden) URL.revokeObjectURL(save.href);
  save.hidden=true;
  statusBox.textContent='';
}
function pause() {
  playing=false;
  el('play').textContent='▶ Play';
}
function play() {
  overlay.checked=false;
  playing=true;
  start=performance.now()-current*50;
  el('play').textContent='Ⅱ Pause';
  draw(current);
}
function draw(index) {
  current=index;
  timeline.value=index;
  el('time').textContent=(index*.05).toFixed(2)+' s';
  if (overlay.checked) {
    display.data.set(scene.data);
    for (let i=0;i<mask.length;i++) if (mask[i]) {
      display.data[4*i]*=.48;
      display.data[4*i+1]=display.data[4*i+1]*.48+125;
      display.data[4*i+2]=display.data[4*i+2]*.48+105;
    }
  } else {
    if (!frame) frame=renderer(scene,mask,el('mode').value,+el('amplitude').value,+el('direction').value);
    display.data.set(frame(index/total));
  }
  ctx.putImageData(display,0,0);
}
function tick(now) {
  if (playing) {
    const next=Math.floor(Math.max(0,now-start)/50)%total;
    if (next!==current) draw(next);
  }
  requestAnimationFrame(tick);
}
function update() {
  resetExport();
  frame=null;
  total=20*Number(el('seconds').value);
  timeline.max=total-1;
  el('length').textContent=el('seconds').value+' s';
  el('power').textContent=el('amplitude').value+' / 12';
  el('undo').disabled=!undoStack.length;
  el('export').disabled=!mask.some(Boolean);
  draw(current%total);
}
function loadScene(image,title) {
  pause();
  scene=image;
  canvas.width=image.width;
  canvas.height=image.height;
  canvas.style.maxWidth=(70*image.width/image.height)+'vh';
  display=ctx.createImageData(image.width,image.height);
  mask=image.mask||new Uint8Array(image.width*image.height);
  model=null;
  last=null;
  undoStack=[];
  el('name').textContent=title;
  el('size').textContent=image.width+' × '+image.height;
  current=0;
  overlay.checked=!image.mask;
  update();
}
function lock(value) {
  busy=value;
  for (const id of ['controls','file','play','timeline','export']) el(id).disabled=value;
  if (!value) el('export').disabled=!mask.some(Boolean);
}
async function decodePhoto(file) {
  if (typeof createImageBitmap==='function') {
    try { return await createImageBitmap(file); }
    catch { /* Some browsers only support this format in an image element. */ }
  }
  const url=URL.createObjectURL(file);
  try {
    return await new Promise((resolve,reject)=>{
      const img=new Image();
      img.onload=()=>resolve(img);
      img.onerror=()=>reject(Error('Choose a readable JPEG, PNG or WebP photo.'));
      img.src=url;
    });
  } finally { URL.revokeObjectURL(url); }
}
async function openPhoto(file) {
  if (!file || busy) return;
  const message=el('importStatus');
  lock(true);
  message.textContent='Opening '+file.name+'…';
  let img;
  try {
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) &&
        !/\.(jpe?g|png|webp)$/i.test(file.name)) throw Error('Choose a JPEG, PNG or WebP image.');
    img=await decodePhoto(file);
    const scale=Math.min(1,800/Math.max(img.width,img.height));
    const temp=document.createElement('canvas');
    temp.width=Math.max(1,Math.round(img.width*scale));
    temp.height=Math.max(1,Math.round(img.height*scale));
    const c=temp.getContext('2d');
    c.fillStyle='white';
    c.fillRect(0,0,temp.width,temp.height);
    c.drawImage(img,0,0,temp.width,temp.height);
    loadScene(c.getImageData(0,0,temp.width,temp.height),file.name);
    baseName=file.name.replace(/\.[^.]+$/,'');
    el('hint').textContent='Select an area, then press Play to preview. Only the highlighted pixels can move.';
    message.textContent='';
  } catch (e) { message.textContent='Unable to open '+file.name+'. '+e.message; }
  finally {
    if (img && typeof img.close==='function') img.close();
    lock(false);
  }
}
el('file').onchange=e=>{
  const file=e.target.files[0];
  e.target.value='';
  return openPhoto(file);
};
document.ondragover=e=>e.preventDefault();
document.ondrop=e=>{ e.preventDefault(); return openPhoto(e.dataTransfer.files[0]); };
document.onpaste=e=>{
  const file=e.clipboardData && e.clipboardData.files[0];
  if (file) { e.preventDefault(); return openPhoto(file); }
};
el('play').onclick=()=>playing?pause():play();
timeline.oninput=()=>{pause();overlay.checked=false;draw(+timeline.value);};
overlay.onchange=()=>{pause();draw(current);};
const effectTips={
  ripple:'Try reflections on a lake or pool.',
  flow:'Pick a broad texture like mist or running water. Lower strength if edges double.',
  sway:'Try a cluster of leaves or a loose curtain.',
  drift:'Add a gentle rolling motion to clouds or steam.',
  glow:'Select a sign or window to slowly brighten and dim.',
  flicker:'Select a candle or lamplight for an uneven shimmer.',
  sweep:'Send a highlight across glass, metal or lettering.'
};
for (const id of ['mode','amplitude','seconds','direction']) el(id).oninput=()=>{
  const effect=el('mode').value;
  el('directionControl').hidden=!['flow','sweep'].includes(effect);
  el('effectHelp').textContent=effectTips[effect];
  overlay.checked=false;
  update();
  if (!playing && mask.some(Boolean)) play();
};

const tools=['smart','brush','erase'];
const sizes={smart:45,brush:24,erase:24};
radius.oninput=()=>{sizes[tool]=+radius.value;el('amount').textContent=radius.value;};
for (const id of tools) el(id).onclick=()=>{
  tool=id;
  for (const name of tools) el(name).setAttribute('aria-pressed',String(name===id));
  el('adjust').firstChild.nodeValue=id==='smart'?'Color range ':'Brush radius ';
  radius.value=sizes[id];
  radius.oninput();
  el('help').textContent=id==='smart'?'Click to add a region of similar colors. Use Paint to fill gaps.':
    id==='brush'?'Drag over the parts you want to animate.':'Drag to keep details still.';
  pause();overlay.checked=true;draw(current);
};
function remember() {
  undoStack.push(mask.slice());
  if (undoStack.length>15) undoStack.shift();
  pause();overlay.checked=true;
}
el('clear').onclick=()=>{ remember();mask.fill(0);update(); };
el('undo').onclick=()=>{ pause();overlay.checked=true;mask=undoStack.pop();update(); };
function point(e) {
  const r=canvas.getBoundingClientRect();
  return [Math.max(0,Math.min(scene.width-1,Math.floor((e.clientX-r.left)*scene.width/r.width))),
          Math.max(0,Math.min(scene.height-1,Math.floor((e.clientY-r.top)*scene.height/r.height)))];
}
function stroke(x,y) {
  const [x0,y0]=last||[x,y],r=+radius.value;
  const steps=Math.max(1,Math.ceil(Math.hypot(x-x0,y-y0)/(r*.4)));
  for (let i=1;i<=steps;i++) {
    const cx=Math.round(x0+(x-x0)*i/steps),cy=Math.round(y0+(y-y0)*i/steps);
    for (let row=Math.max(0,cy-r);row<=Math.min(scene.height-1,cy+r);row++) {
      const dx=Math.floor(Math.sqrt(r*r-(row-cy)**2));
      mask.fill(tool==='brush'?1:0,row*scene.width+Math.max(0,cx-dx),row*scene.width+Math.min(scene.width,cx+dx+1));
    }
  }
  last=[x,y];
  update();
}
canvas.onpointerdown=e=>{
  if (busy || !e.isPrimary || e.button!==0) return;
  remember();
  const [x,y]=point(e);
  if (tool==='smart') {
    if (!model) model=trainColors(scene);
    model(x,y,+radius.value,mask);
    update();
  } else { canvas.setPointerCapture(e.pointerId);stroke(x,y); }
};
canvas.onpointermove=e=>{if (last && e.isPrimary && !busy) stroke(...point(e));};
canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>{if(e.isPrimary) last=null;};

el('export').onclick=async()=>{
  pause();
  lock(true);
  resetExport();
  overlay.checked=false;
  draw(0);
  try {
    let colors=scene.data;
    if (['glow','flicker','sweep'].includes(el('mode').value)) {
      statusBox.textContent='Sampling light and color…';
      await new Promise(resolve=>setTimeout(resolve,0));
      colors=animationPalette(scene,mask,frame);
    }
    const gif=gifWriter(scene.width,scene.height,colors);
    for (let i=0;i<total;i++) {
      gif.add(frame(i/total));
      if (i%3===0) {
        statusBox.textContent='Rendering '+(i+1)+' of '+total+' frames…';
        await new Promise(resolve=>setTimeout(resolve,0));
      }
    }
    const blob=gif.finish();
    save.href=URL.createObjectURL(blob);
    save.download=baseName+'-loop.gif';
    save.hidden=false;
    statusBox.textContent=total+' frames · '+(blob.size/1e6).toFixed(2)+' MB';
  } catch(e) {statusBox.textContent=e.message;}
  finally {lock(false);play();}
};
loadScene(lake(),'Stillwater · Demo');
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) play();
requestAnimationFrame(tick);
