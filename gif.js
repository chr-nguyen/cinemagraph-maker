// Include colors that only appear during the effect, especially on flat artwork.
// Sample at most 8192 selected pixels per phase and keep the full still.
function animationPalette(scene,mask,frame) {
  const indices=[];
  for (let i=0;i<mask.length;i++) if (mask[i]) indices.push(4*i);
  const n=Math.min(8192,indices.length), phases=12;
  const samples=new Uint8ClampedArray(scene.data.length+4*n*phases);
  samples.set(scene.data);
  let k=scene.data.length;
  for (let j=0;j<phases;j++) {
    const rgba=frame(j/phases);
    for (let i=0;i<n;i++) {
      const offset=indices[Math.floor(i*indices.length/n)];
      for (let c=0;c<4;c++) samples[k++]=rgba[offset+c];
    }
  }
  return samples;
}

// One palette for the whole animation keeps stationary colors stable.
function buildPalette(rgba) {
  const colors = new Map();
  const key = (r,g,b) => ((r>>3)<<10) | ((g>>3)<<5) | (b>>3);
  for (let i=0; i<rgba.length; i+=4) {
    const k = key(rgba[i],rgba[i+1],rgba[i+2]);
    if (!colors.has(k)) colors.set(k,[0,0,0,0]);
    const c = colors.get(k);
    for (let j=0; j<3; j++) c[j]+=rgba[i+j];
    c[3]++;
  }
  function box(points) {
    const lo=[255,255,255], hi=[0,0,0];
    let total=0;
    for (const p of points) {
      total+=p[3];
      for (let i=0;i<3;i++) {
        lo[i]=Math.min(lo[i],p[i]);
        hi[i]=Math.max(hi[i],p[i]);
      }
    }
    const span=hi.map((v,i)=>v-lo[i]);
    const width=Math.max(...span);
    return {points,total,axis:span.indexOf(width),score:width*Math.sqrt(total)};
  }
  for (const p of colors.values()) for (let i=0;i<3;i++) p[i]/=p[3];
  const boxes=[box([...colors.values()])];
  // Reserve index 255 for transparent, unchanged pixels.
  while (boxes.length<255) {
    boxes.sort((a,b)=>b.score-a.score);
    if (!boxes[0].score) break;
    const {points,total,axis}=boxes.shift();
    points.sort((a,b)=>a[axis]-b[axis]);
    let cut=0, weight=0;
    while (cut<points.length-1 && weight<total/2) weight+=points[cut++][3];
    boxes.push(box(points.slice(0,cut)),box(points.slice(cut)));
  }
  const table=new Uint8Array(768);
  boxes.forEach(({points,total},i)=>{
    for (let j=0;j<3;j++) table[i*3+j]=Math.round(points.reduce((s,p)=>s+p[j]*p[3],0)/total);
  });
  const cache=new Int16Array(32768).fill(-1);
  function index(r,g,b) {
    const k=key(r,g,b);
    if (cache[k]>=0) return cache[k];
    const representative=colors.get(k);
    if (representative) [r,g,b]=representative;
    else { r=(r&248)+4; g=(g&248)+4; b=(b&248)+4; }
    let best=Infinity;
    for (let i=0;i<boxes.length;i++) {
      const d=(table[i*3]-r)**2+(table[i*3+1]-g)**2+(table[i*3+2]-b)**2;
      if (d<best) { best=d; cache[k]=i; }
    }
    return cache[k];
  }
  return {table,index};
}

function compress(indices) {
  const dict=new Map(), bytes=[];
  let bits=0, used=0, width=9, next=258;
  function write(code) {
    bits|=code<<used;
    used+=width;
    while (used>=8) { bytes.push(bits&255); bits>>>=8; used-=8; }
    // Decoder adds the corresponding entry one code after the encoder.
    if (next===(1<<width) && width<12) width++;
  }
  write(256);
  let prefix=indices[0];
  for (let i=1;i<indices.length;i++) {
    const k=prefix*256+indices[i];
    const match=dict.get(k);
    if (match!==undefined) { prefix=match; continue; }
    write(prefix);
    if (next<4096) dict.set(k,next++);
    else { write(256); dict.clear(); next=258; width=9; }
    prefix=indices[i];
  }
  write(prefix);
  write(257);
  if (used) bytes.push(bits&255);
  return Uint8Array.from(bytes);
}

function gifWriter(w,h,source,delay=5) {
  const palette=buildPalette(source), parts=[];
  const word=n=>[n&255,n>>8];
  const push=(...bytes)=>parts.push(Uint8Array.from(bytes));
  parts.push('GIF89a');
  push(...word(w),...word(h),247,0,0);
  parts.push(palette.table);
  push(33,255,11);
  parts.push('NETSCAPE2.0');
  push(3,1,0,0,0);
  const previous=new Int16Array(w*h).fill(-1);
  let first=true, changed=false;
  function add(rgba) {
    const delta=new Uint8Array(w*h);
    let l=w,t=h,r=-1,b=-1;
    for (let i=0;i<delta.length;i++) {
      const k=i*4;
      const c=palette.index(rgba[k],rgba[k+1],rgba[k+2]);
      if (c===previous[i]) { delta[i]=255; continue; }
      previous[i]=delta[i]=c;
      const x=i%w,y=Math.floor(i/w);
      l=Math.min(l,x); t=Math.min(t,y); r=Math.max(r,x); b=Math.max(b,y);
    }
    if (r<0) l=t=r=b=0;
    else if (!first) changed=true;
    const width=r-l+1,height=b-t+1;
    const area=new Uint8Array(width*height);
    for (let y=t;y<=b;y++) area.set(delta.subarray(y*w+l,y*w+r+1),(y-t)*width);
    push(33,249,4,first?4:5,...word(delay),255,0);
    push(44,...word(l),...word(t),...word(width),...word(height),0,8);
    const bytes=compress(area);
    for (let j=0;j<bytes.length;j+=255) {
      const block=bytes.subarray(j,j+255);
      push(block.length);
      parts.push(block);
    }
    push(0);
    first=false;
  }
  function finish() {
    if (!changed) throw new Error('No visible motion after GIF conversion. Select a textured area or increase strength.');
    push(59);
    return new Blob(parts,{type:'image/gif'});
  }
  return {add,finish};
}
if (typeof module!=='undefined') module.exports={gifWriter,animationPalette};
