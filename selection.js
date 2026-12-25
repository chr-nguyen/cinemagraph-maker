// Fill a closed freehand contour by intersecting each row of pixel centers
// with the polygon. Even-odd filling also handles self-crossing strokes.
function lassoMask(mask,w,h,path,operation) {
  if (path.length<3) return mask;
  const rows=Array.from({length:h},()=>[]);
  let previous=path[path.length-1];
  for (const point of path) {
    const [x0,y0]=previous,[x1,y1]=point;
    previous=point;
    const start=Math.max(0,Math.ceil(Math.min(y0,y1)-.5));
    const end=Math.min(h,Math.ceil(Math.max(y0,y1)-.5));
    for (let y=start;y<end;y++) rows[y].push(x0+(x1-x0)*(y+.5-y0)/(y1-y0));
  }
  const result=operation==='replace'?new Uint8Array(mask.length):mask.slice();
  let filled=0;
  for (let y=0;y<h;y++) {
    const xs=rows[y].sort((a,b)=>a-b);
    for (let j=1;j<xs.length;j+=2) {
      const a=Math.max(0,Math.ceil(xs[j-1]-.5)),b=Math.min(w,Math.ceil(xs[j]-.5));
      if (b<=a) continue;
      result.fill(operation==='subtract'?0:1,y*w+a,y*w+b);
      filled+=b-a;
    }
  }
  return filled>=3?result:mask;
}

// Local averages with a clipped window at the edges.
function neighborhood(values,w,h,r) {
  const stride=w+1,integral=new Float64Array(stride*(h+1));
  const mean=new Float32Array(w*h);
  for (let y=0;y<h;y++) {
    let sum=0;
    for (let x=0;x<w;x++) {
      sum+=values[y*w+x];
      integral[(y+1)*stride+x+1]=integral[y*stride+x+1]+sum;
    }
  }
  for (let y=0;y<h;y++) {
    const t=Math.max(0,y-r)*stride,b=Math.min(h,y+r+1)*stride;
    for (let x=0;x<w;x++) {
      const l=Math.max(0,x-r),right=Math.min(w,x+r+1);
      mean[y*w+x]=(integral[b+right]-integral[b+l]-integral[t+right]+integral[t+l])
        /((right-l)*((b-t)/stride));
    }
  }
  return mean;
}

// Find connected regions and rank by evidence, size and shape. Only keep
// pixel indices for the best candidates instead of a full mask per region.
function regions(scores,w,h,kind,mode) {
  const n=w*h,queue=new Uint32Array(n),found=[];
  const minSize=Math.max(12,n*(mode==='glow' ? .0004 : .004));
  for (let seed=0;seed<n;seed++) {
    if (!scores[seed]) continue;
    let size=0,total=0,left=w,right=0,top=h,bottom=0;
    function visit(i) {
      if (scores[i]) {
        total+=scores[i];
        scores[i]=0;
        queue[size++]=i;
      }
    }
    visit(seed);
    for (let j=0;j<size;j++) {
      const i=queue[j],x=i%w,y=Math.floor(i/w);
      left=Math.min(left,x); right=Math.max(right,x);
      top=Math.min(top,y); bottom=Math.max(bottom,y);
      if (x) visit(i-1);
      if (x<w-1) visit(i+1);
      if (y) visit(i-w);
      if (y<h-1) visit(i+w);
    }
    if (size<minSize || size>.82*n || right-left<3 || bottom-top<3) continue;
    if (mode==='ripple' && right-left<bottom-top) continue;
    const coverage=size/((right-left+1)*(bottom-top+1));
    const score=(total/size)*Math.sqrt(coverage)*Math.min(1,Math.sqrt(size/(minSize*8)));
    const position=['upper','middle','lower'][Math.floor(1.5*(top+bottom)/h)]+' '+
      ['left','center','right'][Math.floor(1.5*(left+right)/w)];
    found.push({kind,mode,score,position,indices:queue.slice(0,size)});
  }
  return found.sort((a,b)=>b.score-a.score).slice(0,2);
}

function suggestLoops({width:w,height:h,data}) {
  const n=w*h,field=()=>new Float32Array(n);
  const luminance=field(),green=field(),gx=field(),gy=field();
  let mean=0;
  for (let i=0;i<n;i++) {
    const r=data[4*i],g=data[4*i+1],b=data[4*i+2];
    luminance[i]=.299*r+.587*g+.114*b;
    mean+=luminance[i]/n;
    green[i]=g>r+5 && g>b+8 && g>35?1:0;
  }
  for (let i=0;i<n;i++) {
    if (i%w) gx[i]=Math.abs(luminance[i]-luminance[i-1]);
    if (i>=w) gy[i]=Math.abs(luminance[i]-luminance[i-w]);
  }
  const radius=Math.max(2,Math.round(Math.min(w,h)/50));
  const dx=neighborhood(gx,w,h,radius),dy=neighborhood(gy,w,h,radius);
  // Repeated horizontal texture must extend above each candidate pixel.
  // A single strong horizon edge otherwise spreads into the stationary bank.
  const repeats=neighborhood(gy.map(v=>Math.min(1,v/14)),w,h,radius);
  const vegetation=neighborhood(green,w,h,radius);
  const local=neighborhood(luminance,w,h,radius*4);
  const lights=field(),water=field(),leaves=field(),clouds=field();
  for (let i=0;i<n;i++) {
    const r=data[4*i],g=data[4*i+1],b=data[4*i+2];
    const level=luminance[i],contrast=level-local[i],texture=dx[i]+dy[i];
    const y=Math.floor(i/w)/h;
    const peak=Math.max(r,g,b),spread=peak-Math.min(r,g,b);
    if ((level>Math.max(198,mean+42) && (contrast>18 || level>mean+90)) ||
        (peak>215 && spread>85 && contrast>28 && level>mean+15)) {
      lights[i]=.55+Math.min(.55,(level-mean)/230);
    }
    if (vegetation[i]>.45 && texture>5 && (green[i] || vegetation[i]>.78)) {
      leaves[i]=.55*vegetation[i]+Math.min(.55,texture/50);
    }
    if (y>.36 && i>=radius*w && repeats[i-radius*w]>.30 && dy[i]>5 && dy[i]>1.55*dx[i] && vegetation[i]<.35) {
      water[i]=.55+Math.min(.65,(dy[i]-dx[i])/18);
    }
    if (y<.58 && level>140 && spread<46 && b>=r-16 && texture<15 &&
        texture>.8 && (contrast>3 || level>mean+35)) {
      clouds[i]=.45+Math.min(.4,texture/20);
    }
  }
  const groups=[regions(lights,w,h,'Bright detail','glow'),
    regions(leaves,w,h,'Foliage','sway'),regions(water,w,h,'Reflections','ripple'),
    regions(clouds,w,h,'Cloud texture','drift')];
  const suggestions=[];
  const taken=new Uint8Array(n);
  for (const item of groups.flat().sort((a,b)=>b.score-a.score)) {
    if (suggestions.length>=4) break;
    const {indices,kind,mode,position}=item;
    let overlap=0;
    for (const i of indices) overlap+=taken[i];
    if (overlap>indices.length*.55) continue;
    const mask=new Uint8Array(n);
    for (const i of indices) mask[i]=taken[i]=1;
    suggestions.push({kind,mode,position,mask});
  }
  return suggestions;
}
if (typeof module!=='undefined') module.exports={lassoMask,suggestLoops};
