// Each event is evaluated directly at a loop phase. No state accumulates on seek.
const eventModes=['drop','vapor','rain','fire','embers','spin','blink','rings','snow','fireflies','trail'];
function eventRenderer(scene,layer) {
  const {width:w,height:h,data}=scene, {mask,mode,strength=5,wind=0,origin=50}=layer;
  const {left:L,right:R,top:T,bottom:B,width:W,height:H}=extent(mask,w);
  const out=data.slice(), power=strength/12, air=wind/100, cx=L+(W-1)*origin/100, cy=(T+B)/2;
  const {sin,cos,PI,exp,abs,min,max,sqrt,floor,round}=Math, tau=2*PI;
  const clamp=x=>max(0,min(1,x));
  let seed=3187;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const particles=Array.from({length:min(500,12+floor(W*H/800))},()=>[rand(),rand(),rand(),rand()]);
  const pixel=layer.pixel;
  function tint(i,r,g,b,a) {
    if (pixel) a=round(a*5)/5;
    a=clamp(a);
    const k=i*4;
    out[k]+=(r-out[k])*a;out[k+1]+=(g-out[k+1])*a;out[k+2]+=(b-out[k+2])*a;
  }
  function patch(x,y,rx,ry,paint) {
    if (rx<=0 || ry<=0) return;
    if (pixel) {x=round(x);y=round(y);}
    for (let v=max(T,Math.ceil(y-ry));v<=min(B,y+ry);v++) {
      for (let u=max(L,Math.ceil(x-rx));u<=min(R,x+rx);u++) {
        const i=v*w+u;
        if (mask[i]) paint(i,(u-x)/rx,(v-y)/ry);
      }
    }
  }
  function spark(x,y,r,color,alpha,ratio=1) {
    patch(x,y,r,r*ratio,(i,u,v)=>{
      const d=u*u+v*v;
      if (d<1) tint(i,...color,alpha*(1-d)**2);
    });
  }
  function ring(x,y,r,t) {
    if (t<=0||t>=1) return;
    const d=sqrt(t)*r, size=max(1,min(3,r*.045)), fade=(1-t)**1.5;
    patch(x,y,d+size*4,(d+size*4)*.27,(i,u,v)=>{
      const a=(sqrt(u*u+v*v)*(d+size*4)-d)/size;
      if (abs(a)>4) return;
      const wave=cos(a*2.1)*exp(-a*a*.41);
      tint(i,...(wave>0?[255,233,196]:[14,18,31]),abs(wave)*fade*(.6+power));
    });
  }
  function bead(x,y,r,stretch,coffee) {
    patch(x,y,r,r*stretch,(i,u,v)=>{
      const d=u*u+v*v;
      if (d>1) return;
      const shine=exp(-25*((u+.34)**2+(v+.35)**2));
      const k=4*i;
      const s=4*min(w*h-1,max(0,i-round(u*r*.8)-w*round(v*r*.7)));
      const light=24*d+75*max(0,v)*d;
      tint(i,coffee?65+light:data[s],coffee?25+light*.6:data[s+1],coffee?12+light*.24:data[s+2],.92);
      tint(i,4,12,20,.48*d*d);
      tint(i,255,245,215,shine+.38*max(0,v)*d);
    });
  }
  function fallingDrop(f) {
    const y=T+(H-1)*(layer.impact??85)/100, r=max(1.2,min(W*.09,H*.075,16)*(.48+power));
    // The neck narrows while attached. The free bead accelerates until contact.
    const grow=clamp((f-.04)/.31), fall=clamp((f-.35)/.24);
    if (grow>0 && f<.59) {
      const v=T+r*(.48+grow)+fall*fall*(y-T-2.47*r);
      if (fall<.22) bead(cx,T,r*.62*grow*(1-fall/.22),2.45,true);
      bead(cx,v,r*sqrt(grow),1+.26*grow-.27*fall,true);
    }
    const t=(f-.59)/.35;
    if (t>=0&&t<1&&!layer.noRings) {
      const radius=min(W*.45,(B-y)*3.45);
      ring(cx,y,radius,t);
      ring(cx,y,radius*.67,(t-.14)/.86);
      if (t<.32) {
        const z=sin(PI*t/.32);
        bead(cx,y-r*(1-t/.32)-z*r*1.2,r*(1-t/.32),1+z,true);
        for (const side of [-1,1]) bead(cx+side*r*t*9,y-z*r*2.2,r*.34*(1-t),1,false);
      }
    }
  }
  function plume(f) {
    // Independent curls grow, spread and dissipate before the next emission.
    for (let s=0;s<3;s++) for (let j=0;j<48;j++) {
      const z=(f-.03-s*.082-j*.004)/.59;
      if (z<=0||z>=1) continue;
      const x=cx+W*z*(air*.32+.13*sin(7*z+5*f+1.2*s)+.05*sin(17*z-11*f+s));
      const r=max(1,W*(.028+.125*z)*(.83+.21*sin(z*8+s)));
      spark(x,B-z*H,r,[244,241,234],(.019+power*.052)*sin(PI*z)**.85*clamp((1-z)*3.5),1.55);
    }
  }
  function weather(f) {
    const snow=mode==='snow', streak=mode==='trail';
    const n=streak?min(9,particles.length):floor(particles.length*(.35+power*.65));
    for (let k=0;k<n;k++) {
      const [a,b,c,d]=particles[k], depth=.35+c*.65;
      const z=(f*(streak?1:snow?1+floor(2*d):3+floor(4*d))+b)%1;
      const len=streak?H*.28:max(3,H*.057*depth), y=T-len+z*(H+2*len);
      const x=L+a*W+air*W*(z-.5)*.4+(snow?sin(z*6+b*9)*8:streak?sin(z*13+b*18)*1.8:0);
      if (snow) spark(x,y,1+depth*3,[248,251,255],depth);
      else if (streak) {
        for(let j=0;j<len;j+=2) spark(x,y-j,2.2,[191,218,236],.17*(1-j/len),1.6);
        bead(x,y,max(2,W*.007)*depth,1.35,false);
      } else {
        for(let j=0;j<len;j++) spark(x-air*W*.4*j/(H+2*len),y-j,1.1+depth,[211,231,249],
          (.23+power*.48)*depth*(1-j/len));
      }
    }
  }
  function flames(f) {
    const t=tau*f;
    if (mode==='fire') {
      const width=min(W*.44,H*.48);
      for(let j=-3;j<=3;j++) {
        const high=H*(.54-.085*abs(j))*(1+.18*sin(t*3+j*4)+.08*cos(t*7+j));
        for(let v=0;v<high;v++) {
          const z=v/high, x=cx+width*j*.23+width*z*(air*.6+.13*sin(4*t+j-6*z)+.08*sin(7*t-12*z));
          const r=max(1,width*(.21+.1*sin(PI*z))*(1-z**1.9));
          patch(x,B-v,r*1.7,.5,(i,u)=>{
            const a=clamp((1-abs(u))*(1-z)*2);
            tint(i,255,70+163*a,18+100*a*a,a*(.4+power));
          });
        }
      }
    }
    if(layer.noEmbers)return;
    for (const [a,b,c,d] of particles.slice(0,24)) {
      const z=(f*(1+floor(3*c))+b)%1;
      const x=cx+W*((a-.5)*.66+z*air*.32+.065*sin(8*z+d*14));
      spark(x,B-z*H,1.5+d*3,[255,135+110*d,63],sin(z*PI)*(.6+power),1.5);
    }
  }
  function rotate(f) {
    const a=cos(tau*f),b=sin(tau*f), rx=W*.5,ry=H*.5, x0=(L+R)/2;
    patch(x0,cy,rx,ry,(i,u,v)=>{
      if(u*u+v*v>1)return;
      const p=round(x0+rx*(a*u+b*v)),q=round(cy+ry*(a*v-b*u));
      if (p<L||p>R||q<T||q>B) return;
      const s=4*(q*w+p);
      tint(i,data[s],data[s+1],data[s+2],1);
    });
  }
  function blink(f) {
    if(f<.34 || f>.56)return;
    const closed=sin(PI*(f-.34)/.22)**2;
    patch((L+R)/2,cy,W/2,H/2,(i,u,v)=>{
      if(u*u+v*v>=1)return;
      const lid=-1+closed*(1.32-.32*u*u);
      if(v>lid)return;
      const k=4*(T*w+i%w);
      tint(i,data[k],data[k+1],data[k+2],min(1,closed*5));
      if(v>lid-3/H) tint(i,30,19,22,closed);
    });
  }
  return f=>{
    out.set(data);
    if(mode==='drop') fallingDrop(f);
    if(mode==='rings') ring(cx,cy,min(W*.45,H*1.65),(f-.04)/.9);
    if(mode==='vapor') plume(f);
    if(['rain','snow','trail'].includes(mode)) weather(f);
    if(['fire','embers'].includes(mode)) flames(f);
    if(mode==='spin') rotate(f);
    if(mode==='blink') blink(f);
    if(mode==='fireflies') for (const [a,b,c,d] of particles.slice(0,14)) {
      const t=tau*(f+b),x=L+W*(a+.055*cos(t)), y=T+H*(c+.07*sin(t*2));
      const glow=(.5+.5*sin(t*(1+floor(3*d))))**3;
      spark(x,y,9,[232,255,125],.35*glow);
      spark(x,y,3,[255,255,189],glow);
    }
    return out;
  };
}
