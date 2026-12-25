// Fit color clusters to this image. A click labels similar clusters as
// positive examples, then spatial connectivity limits the selection.
function trainColors({data,width,height}) {
  const n=width*height;
  const distance=(i,c)=>(data[i]-c[0])**2+(data[i+1]-c[1])**2+(data[i+2]-c[2])**2;
  const step=Math.max(1,Math.floor(n/10000));
  const centers=[];
  function nearest(i) {
    let best=0, score=Infinity;
    for (let j=0;j<centers.length;j++) {
      const d=distance(i,centers[j]);
      if (d<score) { score=d; best=j; }
    }
    return best;
  }
  // Farthest point seeding makes repeated selections deterministic.
  let seed=0;
  while (centers.length<16) {
    centers.push(Array.from(data.slice(seed,seed+3)));
    let max=0;
    for (let i=0;i<n*4;i+=step*4) {
      const d=distance(i,centers[nearest(i)]);
      if (d>max) { max=d; seed=i; }
    }
    if (max<100) break;
  }
  for (let round=0;round<8;round++) {
    const sums=centers.map(()=>[0,0,0,0]);
    for (let i=0;i<n*4;i+=step*4) {
      const sum=sums[nearest(i)];
      for (let j=0;j<3;j++) sum[j]+=data[i+j];
      sum[3]++;
    }
    centers.forEach((c,k)=>{
      if (sums[k][3]) for (let j=0;j<3;j++) c[j]=sums[k][j]/sums[k][3];
    });
  }
  const labels=Uint8Array.from({length:n},(_,i)=>nearest(i*4));
  return function select(x,y,tolerance,mask) {
    const start=y*width+x;
    const allowed=centers.map(c=>distance(start*4,c)<=tolerance*tolerance);
    allowed[labels[start]]=true;
    const queue=new Int32Array(n),seen=new Uint8Array(n);
    let end=0;
    function visit(i) {
      if (!seen[i] && allowed[labels[i]]) { queue[end++]=i; seen[i]=1; mask[i]=1; }
    }
    visit(start);
    for (let j=0;j<end;j++) {
      const i=queue[j];
      if (i%width) visit(i-1);
      if (i%width<width-1) visit(i+1);
      if (i>=width) visit(i-width);
      if (i<n-width) visit(i+width);
    }
  };
}

// Distance to unselected pixels. Feather only inwards to protect the still.
function feather(mask,w,h,radius=6) {
  const a=Float32Array.from(mask,v=>v*radius);
  for (let i=0;i<a.length;i++) {
    if (i%w) a[i]=Math.min(a[i],a[i-1]+1);
    if (i>=w) a[i]=Math.min(a[i],a[i-w]+1);
  }
  for (let i=a.length-1;i>=0;i--) {
    if (i%w<w-1) a[i]=Math.min(a[i],a[i+1]+1);
    if (i<a.length-w) a[i]=Math.min(a[i],a[i+w]+1);
  }
  return a.map(v=>v/radius);
}

// Two copies of the texture travel in the same direction, one cycle apart.
// The cosine blend hides each copy's reset and preserves velocity at the seam.
function flowRenderer({width:w,height:h,data},mask,pixels,strength,angle) {
  const out=data.slice();
  const distance=strength*4*Math.max(w,h)/640;
  const vx=Math.cos(angle)*distance,vy=Math.sin(angle)*distance;
  const edge=feather(mask,w,h,Math.max(3,Math.ceil(distance*.65)));
  function sample(i,dx,dy,weight) {
    const x=Math.max(0,Math.min(w-1,i%w+dx));
    const y=Math.max(0,Math.min(h-1,Math.floor(i/w)+dy));
    const u=Math.floor(x),v=Math.floor(y),fx=x-u,fy=y-v;
    const p=v*w+u,q=u<w-1?p+1:p,r=v<h-1?w:0;
    const a=(1-fx)*(1-fy)*mask[p],b=fx*(1-fy)*mask[q];
    const c=(1-fx)*fy*mask[p+r],d=fx*fy*mask[q+r];
    const original=1-a-b-c-d;
    for (let k=0;k<3;k++) {
      const color=a*data[p*4+k]+b*data[q*4+k]+c*data[(p+r)*4+k]+d*data[(q+r)*4+k]+original*data[i*4+k];
      mixed[k]+=weight*color;
    }
  }
  const mixed=new Float64Array(3);
  return phase=>{
    const f=phase%1, blend=.5-.5*Math.cos(Math.PI*f);
    for (let j=0;j<pixels.length;j++) {
      const i=pixels[j],s=edge[i];
      mixed.fill(0);
      sample(i,-vx*f*s,-vy*f*s,1-blend);
      sample(i,vx*(1-f)*s,vy*(1-f)*s,blend);
      for (let k=0;k<3;k++) out[i*4+k]=mixed[k];
    }
    return out;
  };
}

function lightRenderer({width:w,height:h,data},mask,pixels,mode,strength,angle) {
  const out=data.slice(),edge=feather(mask,w,h,3);
  const position=new Float32Array(pixels.length);
  let low=Infinity,high=-Infinity;
  if (mode==='sweep') {
    for (let j=0;j<pixels.length;j++) {
      const i=pixels[j];
      position[j]=i%w*Math.cos(angle)+Math.floor(i/w)*Math.sin(angle);
      low=Math.min(low,position[j]);
      high=Math.max(high,position[j]);
    }
  }
  return phase=>{
    const t=2*Math.PI*(phase%1);
    const pulse=Math.sin(t);
    // Integer harmonics give an irregular lamp a repeatable cycle.
    const flicker=.44*Math.sin(2*t+.7)+.32*Math.sin(3*t+2)+.16*Math.cos(5*t)+.08*Math.sin(7*t+1.7);
    for (let j=0;j<pixels.length;j++) {
      const i=pixels[j];
      let light=mode==='glow'?pulse:flicker;
      if (mode==='sweep') {
        const offset=2*Math.PI*(position[j]-low)/Math.max(1,high-low);
        light=Math.exp(9*(Math.cos(offset-t)-1));
      }
      const gain=light*(strength/12)*(.35+.65*edge[i]);
      for (let c=0;c<3;c++) {
        const base=data[i*4+c];
        out[i*4+c]=base+gain*(gain<0?base:255-base);
      }
    }
    return out;
  };
}

function renderer(scene,mask,mode,strength,direction=0) {
  const {width:w,height:h,data}=scene;
  const out=data.slice();
  const pixels=new Uint32Array(w*h);
  let count=0;
  for (let i=0;i<mask.length;i++) if (mask[i]) pixels[count++]=i;
  const angle=direction*Math.PI/180;
  if (mode==='flow') return flowRenderer(scene,mask,pixels.subarray(0,count),strength,angle);
  if (['sweep','glow','flicker'].includes(mode)) {
    return lightRenderer(scene,mask,pixels.subarray(0,count),mode,strength,angle);
  }
  const scale=Math.max(w,h)/640;
  const amp=strength*scale;
  const weights=feather(mask,w,h,Math.max(6,Math.ceil(amp*1.6)+2));
  return function frame(phase) {
    const t=(phase%1)*Math.PI*2;
    for (let j=0;j<count;j++) {
      const i=pixels[j],x=i%w,y=Math.floor(i/w),a=amp*weights[i];
      const u=x/scale,v=y/scale;
      let dx,dy;
      if (mode==='ripple') {
        dx=a*(.55*Math.sin(v*.24-t*2+Math.sin(u*.035))+.3*Math.sin(v*.52+t));
        dy=a*.35*Math.cos(v*.17-t+u*.033);
      } else if (mode==='sway') {
        dx=a*Math.sin(t+v*.014+u*.009);
        dy=.2*a*Math.cos(t+u*.02);
      } else {
        dx=.45*a*Math.sin(v*.042+t+Math.sin(u*.035));
        dy=a*(.65*Math.sin(u*.052+v*.021+t)+.25*Math.sin(u*.081-t*2));
      }
      const sx=Math.max(0,Math.min(w-1,x+dx)),sy=Math.max(0,Math.min(h-1,y+dy));
      const x0=Math.floor(sx),y0=Math.floor(sy),fx=sx-x0,fy=sy-y0;
      const p=y0*w+x0,q=x0===w-1?p:p+1,s=y0===h-1?0:w;
      // Reject samples from outside the mask to prevent edge bleeding.
      if (!(mask[p]&&mask[q]&&mask[p+s]&&mask[q+s])) {
        for (let c=0;c<3;c++) out[4*i+c]=data[4*i+c];
        continue;
      }
      for (let c=0;c<3;c++) {
        const top=data[4*p+c]*(1-fx)+data[4*q+c]*fx;
        const bottom=data[4*(p+s)+c]*(1-fx)+data[4*(q+s)+c]*fx;
        out[4*i+c]=top*(1-fy)+bottom*fy;
      }
    }
    return out;
  };
}
if (typeof module!=='undefined') module.exports={trainColors,feather,renderer};
