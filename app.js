'use strict';
const el=id=>document.getElementById(id);
const canvas=el('photo'),ctx=canvas.getContext('2d',{willReadFrequently:true});
const timeline=el('timeline'),overlay=el('overlay'),radius=el('radius');
const statusBox=el('status'),save=el('download');
let scene,mask,frame,display,undoStack=[],tool='lasso',operation='replace',last,gesture;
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
  gesture=null;
  chooseTool('lasso');
  chooseOperation('replace');
  showSuggestions();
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
  for (const button of el('suggestions').children) button.disabled=value;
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
  cancelGesture();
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
    el('hint').textContent='Hold Shift to add to the lasso selection or Alt to subtract. Undo restores the previous selection.';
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
function setEffect(effect) {
  el('mode').value=effect;
  el('directionControl').hidden=!['flow','sweep'].includes(effect);
  el('effectHelp').textContent=effectTips[effect];
}
for (const id of ['mode','amplitude','seconds','direction']) el(id).oninput=()=>{
  setEffect(el('mode').value);
  overlay.checked=false;
  update();
  if (!playing && mask.some(Boolean)) play();
};

const tools=['lasso','brush','erase'];
const operations=['replace','add','subtract'];
const sizes={brush:24,erase:24};
const lassoHelp='Drag around an area and release to close the lasso. Esc cancels.';
radius.oninput=()=>{sizes[tool]=+radius.value;el('amount').textContent=radius.value;};
function chooseOperation(id) {
  operation=id;
  for (const name of operations) el(name).setAttribute('aria-pressed',String(name===id));
}
for (const id of operations) el(id).onclick=()=>chooseOperation(id);
function chooseTool(id) {
  tool=id;
  for (const name of tools) el(name).setAttribute('aria-pressed',String(name===id));
  el('adjust').hidden=id==='lasso';
  el('operations').hidden=id!=='lasso';
  if (id!=='lasso') {
    radius.value=sizes[id];
    radius.oninput();
  }
  el('help').textContent=id==='lasso'?lassoHelp:
    id==='brush'?'Drag over the parts you want to animate.':'Drag to keep details still.';
}
for (const id of tools) el(id).onclick=()=>{
  chooseTool(id);
  pause();overlay.checked=true;draw(current);
};
function remember() {
  undoStack.push({mask:mask.slice(),mode:el('mode').value});
  if (undoStack.length>15) undoStack.shift();
  pause();overlay.checked=true;
}
el('clear').onclick=()=>{ remember();mask.fill(0);update(); };
el('undo').onclick=()=>{
  if (!undoStack.length) return;
  pause();overlay.checked=true;
  const previous=undoStack.pop();
  mask=previous.mask;
  setEffect(previous.mode);
  update();
};
function suggestionPreview(selection) {
  const thumb=document.createElement('canvas');
  thumb.width=144;
  thumb.height=100;
  thumb.setAttribute('aria-hidden','true');
  const c=thumb.getContext('2d');
  const pixels=c.createImageData(thumb.width,thumb.height);
  const scale=Math.min(thumb.width/scene.width,thumb.height/scene.height);
  const left=(thumb.width-scene.width*scale)/2,top=(thumb.height-scene.height*scale)/2;
  for (let y=0;y<thumb.height;y++) for (let x=0;x<thumb.width;x++) {
    const u=Math.floor((x+.5-left)/scale),v=Math.floor((y+.5-top)/scale);
    if (u<0 || v<0 || u>=scene.width || v>=scene.height) continue;
    const i=v*scene.width+u,k=(y*thumb.width+x)*4;
    if (selection[i]) {
      pixels.data[k]=scene.data[i*4]*.3+55;
      pixels.data[k+1]=scene.data[i*4+1]*.3+175;
      pixels.data[k+2]=scene.data[i*4+2]*.3+125;
    } else {
      for (let j=0;j<3;j++) pixels.data[k+j]=scene.data[4*i+j]*.48;
    }
    pixels.data[k+3]=255;
  }
  c.putImageData(pixels,0,0);
  return thumb;
}
function showSuggestions() {
  const list=el('suggestions');
  list.replaceChildren();
  const items=suggestLoops(scene);
  el('analysisHelp').textContent=items.length?
    'Choose a suggestion to replace the mask and effect. Refine with the lasso, then press Play.':
    'No clear matches. Draw a lasso around a detail and choose an effect.';
  const effects={sway:'Gentle sway',drift:'Soft drift',ripple:'Water ripples',glow:'Pulsing glow'};
  for (const item of items) {
    const button=document.createElement('button');
    button.appendChild(suggestionPreview(item.mask));
    const label=document.createElement('span');
    label.textContent=item.kind+' · '+item.position+'\n'+effects[item.mode];
    button.appendChild(label);
    button.onclick=()=>{
      if (busy || gesture) return;
      remember();
      mask=item.mask.slice();
      setEffect(item.mode);
      chooseTool('lasso');
      chooseOperation('add');
      update();
    };
    list.appendChild(button);
  }
}
function point(e,boundary=false) {
  const inset=boundary?0:1;
  const r=canvas.getBoundingClientRect();
  return [Math.max(0,Math.min(scene.width-inset,Math.floor((e.clientX-r.left)*scene.width/r.width))),
          Math.max(0,Math.min(scene.height-inset,Math.floor((e.clientY-r.top)*scene.height/r.height)))];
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
function traceLasso() {
  draw(current);
  const path=gesture.path;
  const unit=canvas.width/Math.max(1,canvas.getBoundingClientRect().width);
  ctx.save();
  ctx.beginPath();
  for (const [x,y] of path) ctx.lineTo(x,y);
  ctx.closePath();
  ctx.fillStyle=gesture.operation==='subtract'?'rgba(255,96,62,.24)':'rgba(0,255,188,.22)';
  ctx.fill('evenodd');
  ctx.lineWidth=3*unit;
  ctx.strokeStyle='#152e29';
  ctx.stroke();
  ctx.lineWidth=1.6*unit;
  ctx.setLineDash([5*unit,4*unit]);
  ctx.strokeStyle='white';
  ctx.stroke();
  ctx.restore();
}
function cancelGesture() {
  if (!gesture) return;
  const old=gesture;
  gesture=null;
  last=null;
  if (canvas.hasPointerCapture(old.id)) canvas.releasePointerCapture(old.id);
  if (old.path) {
    overlay.checked=old.overlay;
    if (old.playing) play();
    else draw(current);
  }
}
document.onkeydown=e=>{if (e.key==='Escape') cancelGesture();};
canvas.onpointerdown=e=>{
  if (busy || gesture || !e.isPrimary || e.button!==0) return;
  canvas.setPointerCapture(e.pointerId);
  gesture={id:e.pointerId,playing,overlay:overlay.checked};
  if (tool==='lasso') {
    gesture.operation=e.altKey?'subtract':e.shiftKey?'add':operation;
    gesture.path=[point(e,true)];
    pause();
    overlay.checked=true;
    draw(current);
  } else {
    remember();
    stroke(...point(e));
  }
};
canvas.onpointermove=e=>{
  if (gesture?.id!==e.pointerId || busy) return;
  if (gesture.path) {
    const p=point(e,true),prev=gesture.path[gesture.path.length-1];
    if (p[0]===prev[0] && p[1]===prev[1]) return;
    gesture.path.push(p);
    traceLasso();
  } else stroke(...point(e));
};
canvas.onpointerup=e=>{
  if (gesture?.id!==e.pointerId) return;
  if (gesture.path) {
    gesture.path.push(point(e,true));
    const result=lassoMask(mask,scene.width,scene.height,gesture.path,gesture.operation);
    if (result===mask) { cancelGesture();return; }
    remember();
    mask=result;
    update();
  }
  gesture=null;
  last=null;
};
canvas.onlostpointercapture=canvas.onpointercancel=e=>{
  if (gesture?.id===e.pointerId) cancelGesture();
};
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
