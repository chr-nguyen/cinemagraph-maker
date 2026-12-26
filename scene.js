// Loaded only after the user enables AI. Inference receives local RGBA pixels.
let vision;
async function segmentPhoto(scene,progress) {
  if (!vision) {
    vision=(async()=>{
      if (!['localhost','127.0.0.1'].includes(location.hostname)) throw Error('Open the loopback studio.');
      const {pipeline,RawImage,env}=await import('./runtime/transformers.min.js');
      env.allowLocalModels=true;
      env.allowRemoteModels=false;
      env.localModelPath=new URL('./models/',location.href).href;
      env.backends.onnx.wasm.wasmPaths=new URL('./runtime/',location.href).href;
      env.backends.onnx.wasm.numThreads=1;
      const model=await pipeline('image-segmentation','Xenova/segformer-b0-finetuned-ade-512-512',{
        device:'wasm',dtype:'q8',
        progress_callback:p=>{
          if (p.status==='progress' && p.total>1000000) progress('Loading vision model · '+Math.round(p.progress)+'%');
        }
      });
      return {RawImage,model};
    })();
  }
  try {
    const {RawImage,model}=await vision;
    progress('Identifying objects and materials…');
    const image=new RawImage(scene.data.slice(),scene.width,scene.height,4).rgb();
    const output=await model(image,{subtask:'semantic'});
    return output.map(({label,mask})=>{
      if (!label || mask.data.length!==scene.width*scene.height) throw Error('Unexpected segmentation format.');
      return {label:label.toLowerCase().split(',')[0].trim(),mask:Uint8Array.from(mask.data,v=>v?1:0)};
    });
  } catch(error) { vision=null; throw error; }
}

function splitObjects(mask,w,minSize) {
  const work=mask.slice(),queue=new Uint32Array(mask.length),groups=[];
  for (let i=0;i<work.length;i++) {
    if (!work[i]) continue;
    let n=0;
    function take(k) { if (work[k]) {work[k]=0;queue[n++]=k;} }
    take(i);
    for (let j=0;j<n;j++) {
      const p=queue[j];
      take(p-w);take(p+w);
      if (p%w) take(p-1);
      if (p%w<w-1) take(p+1);
    }
    if (n>=minSize) groups.push(queue.slice(0,n));
  }
  return groups.sort((a,b)=>b.length-a.length).slice(0,4).map(group=>{
    const result=new Uint8Array(mask.length);
    for (const i of group) result[i]=1;
    return result;
  });
}

function scenePlan(scene,segments,local) {
  const {width:w,height:h,data}=scene,n=w*h;
  const byName=new Map(segments.map(s=>[s.label,s.mask]));
  const items=[],protectedPixels=new Uint8Array(n);
  const outdoor=['sky','mountain','sea','river','grass'].some(name=>byName.has(name));
  for (const label of ['person','animal','car','boat','ship','building','house','windowpane']) {
    const area=byName.get(label);
    if (area) for (let i=0;i<n;i++) if (area[i]) protectedPixels[i]=1;
  }
  function add(kind,mode,mask,reason,options={}) {
    const box=extent(mask,w);
    if (box.count<8) return;
    const position=['left','center','right'][Math.floor(1.5*(box.left+box.right)/w)];
    items.push({kind,mode,mask,reason,position,score:Math.sqrt(box.count),...options});
  }
  if (!segments.length) {
    for (const item of local) {
      const box=extent(item.mask,w);
      if (item.mode==='sway') add('Possible foliage','plant',item.mask,'Green textured area · fixed base',{strength:4});
      else if (item.mode==='drift' && box.height>box.width*1.35)
        add('Possible plume','smoke',item.mask,'Vertical soft texture · check the source',{review:true});
      else {
        const lamp=item.mode==='glow' && box.count<n*.012 && box.width<box.height*2;
        add(item.kind,lamp?'flicker':item.mode,item.mask,lamp?'Small bright region · uneven light':'Local color and texture estimate');
      }
    }
    return items;
  }

  for (const {label,mask:area} of segments) {
    if (!/^(tree|palm|plant|flower|grass|field|flag|curtain|sea|lake|water|swimming pool|river|waterfall|fountain|lamp|light|chandelier|streetlight|sconce|fireplace|sink|shower|pot|stove)$/.test(label)) continue;
    const objects=splitObjects(area,w,Math.max(12,n*.00025));
    for (const mask of objects) {
      const box=extent(mask,w);
      if (/^(tree|palm|plant|flower|grass|field)$/.test(label)) {
        add(label,'plant',mask,outdoor?'Outdoor foliage · stronger wind at the tips':'Sheltered foliage · slight tip movement',
          {strength:outdoor?5:2,wind:outdoor?25:0,cycles:label==='grass'?2:1});
      } else if (/^(flag|curtain)$/.test(label)) {
        add(label,'sway',mask,'Flexible fabric · gentle lateral movement',{strength:3});
      } else if (/^(sea|lake|water|swimming pool|river|waterfall|fountain)$/.test(label)) {
        const vertical=label==='waterfall'||label==='fountain';
        const river=label==='river' && box.width>box.height*1.6;
        add(label,vertical||river?'flow':'ripple',mask,vertical?'Falling water · downward flow':
          river?'Wide channel · check current direction':'Surface water · oscillating reflections',
          {direction:vertical?90:0,strength:vertical?6:3,cycles:vertical?2:1});
      } else if (label==='sink'||label==='shower') {
        // A fixture is evidence of a possible path, not evidence of a leak.
        const path=new Uint8Array(n);
        const center=(box.left+box.right)/2;
        for (let y=box.top;y<=box.bottom;y++) for (let x=box.left;x<=box.right;x++) {
          if (Math.abs(x-center)<box.width*.14 && mask[y*w+x]) path[y*w+x]=1;
        }
        add(label+' · possible drip','drip',path,'Check the nozzle and redraw the fall path before use',{review:true});
      } else if (!['pot','stove'].includes(label)) {
        let peak=0,mean=0;
        const light=mask.slice();
        for (let i=0;i<n;i++) if (mask[i]) {
          const v=Math.max(data[4*i],data[4*i+1],data[4*i+2]);
          peak=Math.max(peak,v);mean+=v/box.count;
        }
        if (peak<125) continue;
        for (let i=0;i<n;i++) if (mask[i] && Math.max(data[4*i],data[4*i+1],data[4*i+2])<Math.min(peak*.84,mean+12)) light[i]=0;
        add(label,'flicker',light,'Bright portions only · housing stays still',{strength:label==='fireplace'?6:3});
      }
      if (['fireplace','pot','stove'].includes(label)) {
        const plume=new Uint8Array(n);
        const rise=Math.min(box.top,Math.ceil(Math.min(h*.35,box.width*1.4)));
        for (let y=box.top-rise;y<box.top;y++) for (let x=box.left;x<=box.right;x++) {
          const i=y*w+x,r=data[i*4],g=data[i*4+1],b=data[i*4+2];
          if (!protectedPixels[i] && Math.max(r,g,b)-Math.min(r,g,b)<52) plume[i]=1;
        }
        add('Plume above '+label,'smoke',plume,'Possible steam or smoke · check for a visible plume',{review:true,strength:5});
      }
    }
  }
  for (const item of local) {
    if (!['drift','glow'].includes(item.mode)) continue;
    const sky=byName.get('sky');
    if (!sky) continue;
    const m=item.mask.map((v,i)=>v && sky[i]?1:0);
    if (extent(m,w).count>extent(item.mask,w).count*.65)
      add(item.mode==='drift'?'Clouds':'Sky highlight',item.mode,m,'Texture inside the sky region',{strength:3});
  }
  return items.sort((a,b)=>Number(!!a.review)-Number(!!b.review)||b.score-a.score).slice(0,16);
}

// Use overlap with the user's actual contour rather than its bounding box.
function matchMask(mask,items,segments) {
  let size=0;
  for (const v of mask) size+=v;
  if (!size) return null;
  const overlap=region=>{
    let count=0;
    for(let i=0;i<mask.length;i++) if (mask[i] && region[i]) count++;
    return count;
  };
  let best=null,score=0;
  for (const item of items) {
    const count=overlap(item.mask);
    const fraction=count/size;
    if (fraction<.12) continue;
    const value=fraction+.2*count/item.mask.reduce((sum,v)=>sum+v,0);
    if (value>score) {best=item;score=value;}
  }
  if (best) return {item:best,message:best.kind+' · '+best.reason};
  let label='',area=0;
  for (const segment of segments) {
    const count=overlap(segment.mask);
    if (count>area) {label=segment.label;area=count;}
  }
  return {message:label?'Mostly '+label+'. No confident motion match. Keep it still or choose an effect.':
    'No confident motion match. Try a tighter lasso or choose an effect.'};
}
