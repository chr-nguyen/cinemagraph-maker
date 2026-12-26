const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const env=vm.createContext({Blob,CompressionStream,Response});
for(const file of ['coffee','events','director','dynamics','apng','gif'])
  vm.runInContext(fs.readFileSync(__dirname+'/../'+file+'.js','utf8'),env);
const {interpret,conceptList,composeScene,planLayer,rectangle,pngLoop}=env;
const opts=interpret('Only steam, twice, gently to the left. Keep the rain still.');
assert.deepEqual([...opts.modes],['vapor']);
assert.equal(opts.wind,-65);
assert.equal(opts.cycles,2);
assert.equal(interpret('move the camera').modes.length,0);
assert.equal(conceptList('coffee',[],false).length,3);
const scene={width:120,height:90,data:Uint8ClampedArray.from({length:120*90*4},(_,i)=>i%4===3?255:i%217)};
const locks=rectangle(scene,42,35,51,70);
for(const mode of vm.runInContext('eventModes',env)) {
  const layer=planLayer(scene,[],mode);
  const frame=composeScene(scene,[layer],locks);
  const first=frame(0).slice();
  let changed=false;
  for(let i=1;i<60;i++) {
    const pixels=frame(i/60);
    for(let j=0;j<pixels.length;j++) {
      if(pixels[j]!==scene.data[j])assert.ok(layer.mask[j>>2]&&!locks[j>>2],mode);
      if(pixels[j]!==first[j])changed=true;
    }
  }
  assert.ok(changed,mode);
  assert.deepEqual(frame(1),first);
}
const svg=vm.runInContext('coffeeArt',env);
function decode(input,count) {
  const dir=fs.mkdtempSync(require('node:os').tmpdir()+'/cine-test-');
  try {
    const file=dir+(count===1?'/image.svg':'/animation.apng');
    fs.writeFileSync(file,input);
    execFileSync('ffmpeg',['-v','error','-i',file,'-frames:v',String(count),'-pix_fmt','rgba','-f','rawvideo',dir+'/out'],{stdio:'inherit'});
    return fs.readFileSync(dir+'/out');
  } finally {fs.rmSync(dir,{recursive:true});}
}
async function run(){
  const still=new Uint8ClampedArray(decode(Buffer.from(svg),1));
  const cafe={width:800,height:500,data:still,cafe:true};
  const drop=composeScene(cafe,[planLayer(cafe,[],'drop')]);
  assert.deepEqual(drop(0),still);
  assert.deepEqual(drop(59/60),still);
  function bottom(f){
    const pix=drop(f);
    return Math.floor(pix.findLastIndex((v,i)=>v!==still[i])/3200);
  }
  assert.ok(bottom(.4)<bottom(.5)&&bottom(.5)<bottom(.58)&&bottom(.58)<321);
  assert.ok(bottom(.71)>=321);
  const dry=composeScene(cafe,[planLayer(cafe,[],'drop',interpret('One drop without rings'))]);
  assert.deepEqual(dry(.71),still);
  const layers=['trail','vapor','drop'].map(mode=>planLayer(cafe,[],mode));
  const frame=composeScene(cafe,layers);
  const png=pngLoop(800,500,60);
  for(let i=0;i<60;i++)await png.add(frame(i/60));
  const data=Buffer.from(await png.finish().arrayBuffer());
  if(process.argv[2])fs.writeFileSync(process.argv[2],data);
  const raw=decode(data,60);
  assert.equal(raw.length,still.length*60);
  for(let i=0;i<60;i++) {
    const saved=raw.subarray(i*still.length,(i+1)*still.length);
    assert.ok(saved.equals(Buffer.from(frame(i/60).buffer)),'APNG mismatch at '+i);
    for(let y=322;y<435;y++) {
      if(y<332){
        for(let x=310;x<490;x++){
          if(((x-400)/74)**2+((y-322)/10)**2<1)continue;
          const pos=y*3200+x*4;
          assert.ok(saved.subarray(pos,pos+4).equals(Buffer.from(still.buffer,pos,4)), "rim moved");
        }
        continue;
      }
      const k=3200*y+310*4;
      assert.ok(saved.subarray(k,k+180*4).equals(Buffer.from(still.buffer,k,180*4)),'cup moved');
    }
  }
  console.log('Prompts, 11 bounded effects, coffee contact and 60 lossless APNG frames passed');
}
run().catch(error=>{console.error(error.message);process.exitCode=1;});
