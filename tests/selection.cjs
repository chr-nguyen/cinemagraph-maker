const assert=require('node:assert/strict');
const {suggestLoops,lassoMask}=require('../selection.js');
const {lake}=require('../lake.js');

const empty=new Uint8Array(100);
const concave=lassoMask(empty,10,10,[[0,0],[10,0],[10,4],[4,4],[4,10],[0,10]],'replace');
assert.equal(concave.reduce((n,v)=>n+v),64);
assert.equal(concave[99],0);
assert.equal(empty[0],0);
assert.equal(lassoMask(concave,10,10,[[1,1],[1,1],[2,2]],'replace'),concave);

for (const scene of [lake(),lake(320,200)]) {
  const items=suggestLoops(scene);
  const water=items.find(item=>item.mode==='ripple');
  const sun=items.find(item=>item.mode==='glow');
  assert.ok(water && sun);
  const sunCenter=Math.floor(scene.height*.215)*scene.width+Math.floor(scene.width*.64);
  assert.equal(sun.mask[sunCenter],1);
  const overlap=water.mask.reduce((v,a,i)=>v+a*scene.mask[i],0);
  assert.ok(overlap/scene.mask.reduce((s,x)=>s+x)>.60);
  assert.ok(overlap/water.mask.reduce((s,x)=>s+x)>.98);
}
const w=180,h=120;
const image={width:w,height:h,data:new Uint8ClampedArray(w*h*4)};
for (let i=0;i<w*h;i++) image.data.set([30,30,30,255],4*i);
assert.equal(suggestLoops(image).length,0);
for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
  const i=4*(y*w+x);
  if (x>10 && x<78 && y>55 && y<110) image.data.set([25,90+(x*y%43),45,255],i);
  if (x>100 && x<155 && y>10 && y<42) {
    const v=174+Math.round(8*Math.sin(x/3)+7*Math.cos(y/4));
    image.data.set([v,v,v+7,255],i);
  }
}
const result=suggestLoops(image);
assert.ok(result.some(item=>item.mode==='sway' && item.mask[80*w+35]));
assert.ok(result.some(item=>item.mode==='drift' && item.mask[23*w+120]));
console.log('Lasso geometry, blank image, water, light, foliage and cloud fixtures passed');
