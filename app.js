'use strict';
const el=id=>document.getElementById(id);
const canvas=el('photo'),ctx=canvas.getContext('2d',{willReadFrequently:true});
const timeline=el('timeline'),overlay=el('overlay'),radius=el('radius');
const statusBox=el('status'),save=el('download');
let scene,mask,frame,display,undoStack=[],tool='lasso',operation='replace',last,gesture;
let playing=false,busy=false,start=0,current=0,total=60,baseName='stillwater';

let layers=[],active=0,suggestions=[],localItems=[],segments=[],autoVision=false,analysisRun=0;
let locks,cancelled=false;
const settings=['direction','wind','impact','origin','cycles','phase','opacity'];
const effectNames={...eventNames,ripple:'Water ripples',flow:'Directional flow',drift:'Soft drift',sway:'Gentle sway',
  plant:'Rooted plant',smoke:'Rising smoke',drip:'Water drip',glow:'Pulsing glow',flicker:'Lamp flicker',sweep:'Light sweep'};
function makeLayer(item={},index=0) {
  return {name:item.kind||'Custom',mask:item.mask?.slice()||new Uint8Array(scene.width*scene.height),
    mode:item.mode||'ripple',direction:item.direction??0,strength:item.strength??5,wind:item.wind??0,
    noRings:item.noRings,noEmbers:item.noEmbers,
    placed:item.placed,origin:item.origin??50,impact:item.impact??85,cycles:item.cycles??1,phase:item.phase??(index*55%360),opacity:100,hidden:false};
}
function hasMotion() {
  return layers.some(l=>!l.hidden && l.opacity>0 && l.mask.some((v,i)=>v&&!locks[i]));
}
function saveLayer() {
  const layer=layers[active];
  layer.mask=mask;
  if(layer.mode!==el('mode').value && layer.name===effectNames[layer.mode])layer.name='Custom';
  layer.mode=el('mode').value;
  layer.additive=eventModes.includes(layer.mode) && !['spin','blink'].includes(layer.mode);
  layer.strength=+el('amplitude').value;
  for (const id of settings) layer[id]=+el(id).value;
}
function listLayers() {
  for (const select of [el('layers'),el('target')]) {
    select.replaceChildren();
    layers.forEach((layer,i)=>{
      const opt=document.createElement('option');
      opt.value=String(i);
      const prefix=layer.name===effectNames[layer.mode]?'':layer.name+' · ';
      opt.textContent=(i+1)+'. '+(layer.hidden?'[Hidden] ':'')+prefix+effectNames[layer.mode];
      select.appendChild(opt);
    });
    select.value=String(active);
  }
  el('mute').textContent=layers[active].hidden?'Show':'Hide';
  el('newLayer').disabled=layers.length>=12;
}
function activate(index) {
  active=index;
  const layer=layers[index];
  mask=layer.mask;
  setEffect(layer.mode);
  el('amplitude').value=layer.strength;
  for (const id of settings) el(id).value=layer[id];
  listLayers();
  chooseTool('lasso');
  chooseOperation(mask.some(Boolean)?'add':'replace');
  pause();overlay.checked=true;
  update();
}
el('target').onchange=()=>activate(+el('target').value);
el('layers').onchange=()=>activate(+el('layers').value);
el('newLayer').onclick=()=>{
  if (layers.length>=12) return;
  remember();
  layers.push(makeLayer({},layers.length));
  activate(layers.length-1);
};
el('remove').onclick=()=>{
  remember();
  layers.splice(active,1);
  if (!layers.length) layers.push(makeLayer());
  activate(Math.min(active,layers.length-1));
};
el('mute').onclick=()=>{
  remember();
  layers[active].hidden=!layers[active].hidden;
  listLayers();
  overlay.checked=false;
  update();
  if (hasMotion()) play();
};
el('animateScene').onclick=()=>{
  if (busy || gesture) return;
  const accepted=suggestions.filter(item=>!item.review).slice(0,12);
  if (!accepted.length) return;
  remember();
  layers=accepted.map((item,i)=>({...makeLayer(item,i),source:item}));
  activate(0);
  current=0;
  play();
};
async function analyzeScene() {
  const run=++analysisRun,photo=scene;
  autoVision=true;
  const progress=text=>{if(run===analysisRun) el('visionStatus').textContent=text;};
  progress('Loading the local vision model…');
  el('analyze').textContent='Cancel analysis';
  try {
    const result=await segmentPhoto(photo,progress);
    if (run!==analysisRun || photo!==scene) return;
    segments=result;
    showSuggestions();
    progress('AI analysis complete. Automatic analysis is on for new photos in this tab.');
    el('analyze').textContent='Turn off AI';
  } catch(error) {
    if (run!==analysisRun) return;
    autoVision=false;
    el('analyze').textContent='Retry AI';
    progress('Local model unavailable. Run python3 studio.py --install and open the local studio. Using visual estimates.');
    console.warn('Scene analysis failed',error);
  }
}
el('analyze').onclick=()=>{
  if (!autoVision) {analyzeScene();return;}
  ++analysisRun;
  segments=[];
  autoVision=false;
  el('analyze').textContent='Local segmentation';
  el('visionStatus').textContent='AI off. Using local color and texture estimates.';
  showSuggestions();
};

el('match').onclick=()=>{
  const result=matchMask(mask,suggestions,segments);
  if (!result) return;
  if (result.item) {
    remember();
    const previous=layers[active];
    const next=makeLayer(result.item,active);
    layers[active]={...next,mask,phase:previous.phase,opacity:previous.opacity};
    activate(active);
    play();
  }
  el('matchStatus').textContent=result.message;
};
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
    for (let i=0;i<mask.length;i++) if (locks[i]) {
      display.data.set([244,91,71],4*i);
    } else if (mask[i]) {
      display.data[4*i]*=.48;
      display.data[4*i+1]=display.data[4*i+1]*.48+125;
      display.data[4*i+2]=display.data[4*i+2]*.48+105;
    }
  } else {
    if (!frame) frame=composeScene(scene,layers.map(l=>({...l,pixel:el('pixel').checked})),locks);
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
  saveLayer();
  el('match').disabled=!mask.some(Boolean);
  el('matchStatus').textContent='';
  for (const id of ['impact','origin','wind','opacity','cycles','phase']) {
    el(id+'Value').textContent=el(id).value+(id==='phase'?'°':id==='cycles'?'×':'%');
  }
  resetExport();
  frame=null;
  total=20*Number(el('seconds').value);
  timeline.max=total-1;
  el('length').textContent=el('seconds').value+' s';
  el('power').textContent=el('amplitude').value+' / 12';
  el('undo').disabled=!undoStack.length;
  el('export').disabled=!hasMotion();
  draw(current%total);
}
function loadScene(image,title) {
  pause();
  scene=image;
  locks=new Uint8Array(image.width*image.height);
  el('name').textContent=title;
  el('prompt').value='';
  el('interpretation').textContent='';
  canvas.width=image.width;
  canvas.height=image.height;
  canvas.style.maxWidth=(70*image.width/image.height)+'vh';
  display=ctx.createImageData(image.width,image.height);
  gesture=null;
  segments=[];
  localItems=suggestLoops(scene);
  layers=[makeLayer({kind:image.mask?'Demo':'Custom',mask:image.mask})];
  showSuggestions();
  if (autoVision) analyzeScene();
  last=null;
  undoStack=[];
  el('size').textContent=image.width+' × '+image.height;
  current=0;
  activate(0);
  chooseOperation("replace");
  overlay.checked=!image.mask;
  update();
}
function lock(value) {
  busy=value;
  for (const button of el('suggestions').children) button.disabled=value;
  for (const id of ['controls','director','format','demo','lakeDemo','overlay','place','lockBrush','unlockBrush','undo','file','play','timeline','export','animateScene','analyze']) el(id).disabled=value;
  if (!value) {el('export').disabled=!hasMotion();el('undo').disabled=!undoStack.length;}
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
      img.onerror=()=>reject(Error('Choose a readable JPEG, PNG, GIF or WebP photo.'));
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
    if (!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type) &&
        !/\.(jpe?g|png|webp|gif)$/i.test(file.name)) throw Error('Choose a JPEG, PNG, GIF or WebP image.');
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
  plant:'Outline from the base to the tips. The lower edge stays rooted while the top bends in the wind.',
  smoke:'Select the whole plume. Place the source along its lower edge and use Wind to steer the rise.',
  drip:'Draw a narrow vertical path from the nozzle to the landing surface. Position the drop across this path.',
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
  el('windControl').hidden=!['plant','smoke','vapor','fire','rain','snow','trail','embers'].includes(effect);
  el('originControl').hidden=!['smoke','drip','drop','vapor','rings','fire','embers'].includes(effect);
  el('directionControl').hidden=!['flow','sweep'].includes(effect);
  el('impactControl').hidden=effect!=='drop';
  el('effectHelp').textContent=effectTips[effect]||'Use Place effect to set the bounds, then Protect to preserve foreground details.';
}
for (const id of ['mode','amplitude','seconds',...settings]) el(id).oninput=()=>{
  if(id==='origin'||id==='impact')layers[active].placed=true;
  setEffect(el('mode').value);
  overlay.checked=false;
  update();
  if (id==='mode') listLayers();
  if (!playing && hasMotion()) play();
};

const tools=['lasso','brush','erase','place','lockBrush','unlockBrush'];
const operations=['replace','add','subtract'];
const sizes={brush:24,erase:24,lockBrush:12,unlockBrush:12};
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
  el('placementHelp').textContent=({
    place:'Drag a box around the full motion path. For drops, start at the spout and end just below the liquid.',
    lockBrush:'Paint red to freeze pixels across all layers. Adjust radius in Fine-tune.',
    unlockBrush:'Paint over red to remove protection across all layers.',
    lasso:lassoHelp,brush:'Paint the active motion area.',erase:'Erase from the active motion area.'
  })[id];
  el('adjust').hidden=!(id in sizes);
  el('operations').hidden=id!=='lasso';
  if (id in sizes) {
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
  undoStack.push({active,locks:locks.slice(),seconds:el('seconds').value,layers:layers.map((layer,i)=>({...layer,mask:i===active?layer.mask.slice():layer.mask}))});
  if (undoStack.length>15) undoStack.shift();
  pause();overlay.checked=true;
}
el('clear').onclick=()=>{ remember();mask=new Uint8Array(mask.length);update(); };
el('undo').onclick=()=>{
  if (!undoStack.length) return;
  pause();overlay.checked=true;
  const previous=undoStack.pop();
  markIdea(-1);
  el('interpretation').textContent='';
  locks=previous.locks;
  el('seconds').value=previous.seconds;
  layers=previous.layers;
  activate(previous.active);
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
  suggestions=scenePlan(scene,segments,localItems);
  showIdeas();
  el('matchStatus').textContent='';
  el('objects').textContent=segments.length?'Detected regions · '+segments.map(s=>s.label).join(', '):'';
  const count=Math.min(12,suggestions.filter(item=>!item.review).length);
  el('animateScene').hidden=!count;
  el('animateScene').textContent='Animate scene · '+count+(count===1?' layer':' layers');
  el('analysisHelp').textContent=suggestions.length?
    (count?'Animate scene replaces the layer stack. ':'')+'Choose a card to edit one suggestion. Items marked Review are manual only.':
    'No clear matches. Lasso a detail and choose an effect.';
  for (const item of suggestions) {
    const button=document.createElement('button');
    button.appendChild(suggestionPreview(item.mask));
    const label=document.createElement('span');
    label.textContent=(item.review?'Review · ':'')+item.kind+' · '+item.position+'\n'+effectNames[item.mode]+'\n'+item.reason;
    button.appendChild(label);
    button.onclick=()=>{
      if (busy || gesture) return;
      const existing=layers.findIndex(layer=>layer.source===item);
      if (existing>=0) {activate(existing);return;}
      const replace=!mask.some(Boolean)||layers[active].name==='Demo';
      if (!replace && layers.length>=12) {
        statusBox.textContent='Remove a layer before adding more. The limit is 12.';
        return;
      }
      remember();
      const index=replace?active:layers.length;
      layers[index]=makeLayer(item,index);
      layers[index].source=item;
      activate(index);
    };
    button.disabled=busy;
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
      const target=tool==='lockBrush'||tool==='unlockBrush'?locks:mask;
      target.fill(tool==='brush'||tool==='lockBrush'?1:0,row*scene.width+Math.max(0,cx-dx),row*scene.width+Math.min(scene.width,cx+dx+1));
    }
  }
  last=[x,y];
  update();
}
function boxPath([x,y],[u,v]) {return [[x,y],[u,y],[u,v],[x,v]];}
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
  if (!old.path) el('undo').onclick();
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
  if (tool==='lasso'||tool==='place') {
    gesture.box=tool==='place';
    gesture.operation=gesture.box?'replace':e.altKey?'subtract':e.shiftKey?'add':operation;
    gesture.path=[point(e,true)];
    pause();
    overlay.checked=true;
    draw(current);
  } else {
    remember();
    if(tool==='brush'||tool==='erase')layers[active].placed=true;
    mask=mask.slice();
    stroke(...point(e));
  }
};
canvas.onpointermove=e=>{
  if (gesture?.id!==e.pointerId || busy) return;
  if (gesture.path) {
    const p=point(e,true),prev=gesture.path[gesture.path.length-1];
    if (p[0]===prev[0] && p[1]===prev[1]) return;
    if(gesture.box) gesture.path=boxPath(gesture.path[0],p);
    else gesture.path.push(p);
    traceLasso();
  } else stroke(...point(e));
};
canvas.onpointerup=e=>{
  if (gesture?.id!==e.pointerId) return;
  if (gesture.path) {
    if(gesture.box) gesture.path=boxPath(gesture.path[0],point(e,true));
    else gesture.path.push(point(e,true));
    const result=lassoMask(mask,scene.width,scene.height,gesture.path,gesture.operation);
    if (result===mask) { cancelGesture();return; }
    remember();
    layers[active].placed=true;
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
  cancelled=false;
  el('cancel').hidden=false;
  const png=el('format').value==='png';
  try {
    overlay.checked=false;
    draw(0);
    let colors=scene.data;
    if (!png && layers.some(l=>!l.hidden && [...eventModes,'glow','flicker','sweep','smoke','drip'].includes(l.mode))) {
      statusBox.textContent='Sampling light and color…';
      await new Promise(resolve=>setTimeout(resolve,0));
      colors=animationPalette(scene,frame.union,frame);
    }
    const writer=png?pngLoop(scene.width,scene.height,total):gifWriter(scene.width,scene.height,colors);
    for (let i=0;i<total;i++) {
      if(cancelled) throw Error('Render cancelled.');
      await writer.add(frame(i/total));
      if (i%3===0) {
        statusBox.textContent='Rendering '+(i+1)+' of '+total+' frames…';
        await new Promise(resolve=>setTimeout(resolve,0));
      }
    }
    if(cancelled) throw Error('Render cancelled.');
    const blob=writer.finish();
    save.href=URL.createObjectURL(blob);
    save.download=baseName+'-loop.'+(png?'png':'gif');
    save.textContent=png?'Save APNG ↓':'Save GIF ↓';
    save.hidden=false;
    statusBox.textContent=total+' frames · '+(blob.size/1e6).toFixed(2)+' MB';
  } catch(e) {statusBox.textContent=e.message;}
  finally {el('cancel').hidden=true;lock(false);play();}
};
el('cancel').onclick=()=>{cancelled=true;};
el('format').onchange=resetExport;
el('pixel').onchange=()=>{overlay.checked=false;update();};
el('clearLocks').onclick=()=>{remember();locks.fill(0);update();};
el('creative').onchange=showIdeas;
function markIdea(index) {
  for(let i=0;i<3;i++)el('idea'+i).setAttribute('aria-pressed',String(index===i));
}
el('prompt').oninput=()=>markIdea(-1);
function showIdeas() {
  markIdea(-1);
  const cards=conceptList(el('name').textContent,suggestions,el('creative').checked);
  cards.forEach(({name,description,modes},i)=>{
    const button=el('idea'+i);
    button.setAttribute('data-number','0'+(i+1));
    button.textContent=name+'\n'+description;
    button.onclick=()=>{
      markIdea(i);
      el('prompt').value=modes.map(m=>effectNames[m]).join(' and ');
      direct(modes,{});
    };
  });
}
function direct(modes,opts) {
  const message=el('interpretation');
  if(busy||gesture)return;
  if(!modes.length||modes.length>12) {
    message.textContent='Choose 1–12 supported actions. Try “steam curls left twice”. Layers unchanged.';
    return;
  }
  const plans=modes.map(mode=>{
    const plan=planLayer(scene,suggestions,mode,opts);
    const existing=layers.find(l=>l.mode===mode&&l.placed&&l.mask.some(Boolean));
    if(existing)Object.assign(plan,{mask:existing.mask,origin:existing.origin,impact:existing.impact,placed:true,placement:false});
    return plan;
  });
  remember();
  if(opts.seconds)el('seconds').value=opts.seconds;
  layers=plans.map(item=>{
    const layer=makeLayer(item);
    layer.additive=item.additive&&!['spin','blink'].includes(item.mode);
    if(item.mode==='flow'&&opts.wind)layer.direction=opts.wind<0?180:0;
    return layer;
  });
  const unplaced=plans.findIndex(item=>item.placement);
  current=0;
  activate(Math.max(0,unplaced));
  message.textContent='Using '+layers.map(l=>effectNames[l.mode]+' ×'+l.cycles).join(', ')+
    ' · '+el('seconds').value+' s'+(opts.wind&&modes.some(m=>['plant','flow','fire','rain','trail','snow','vapor','embers'].includes(m))?(opts.wind<0?' · left':' · right'):'')+
    '. Only listed effects are applied. '+
    (opts.caution?'Use Protect to freeze specific details. ':'')+
    (unplaced>=0?'Check placement for '+plans.filter(p=>p.placement).map(p=>p.kind).join(', ')+'. Drag a box for each, then press Play.':'');
  if(unplaced>=0)chooseTool('place');
  else if(!matchMedia('(prefers-reduced-motion: reduce)').matches)play();
}
el('direct').onclick=()=>{
  const opts=interpret(el('prompt').value);
  direct(opts.modes,opts);
};
el('lakeDemo').onclick=()=>{
  baseName='stillwater';
  loadScene(lake(),'Stillwater · Demo');
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) play();
};
el('demo').onclick=async()=>{
  lock(true);
  try {
    const img=new Image();
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(coffeeArt);
    await img.decode();
    const temp=document.createElement('canvas');
    temp.width=800;temp.height=500;
    const c=temp.getContext('2d');
    c.drawImage(img,0,0);
    const image=c.getImageData(0,0,800,500);
    image.cafe=true;
    baseName='coffee';
    loadScene(image,'Morning coffee · Demo');
    el('importStatus').textContent='';
  } catch(e) {
    el('importStatus').textContent='Coffee demo unavailable. '+e.message;
    return;
  } finally {lock(false);}
  direct(['drop'],{});
};
loadScene(lake(),'Stillwater · Demo');

if (!matchMedia('(prefers-reduced-motion: reduce)').matches) play();
requestAnimationFrame(tick);
