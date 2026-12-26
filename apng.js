// Lossless 8-bit RGBA. The first frame covers the canvas, then replace only
// the rectangle that changed. SOURCE blending also restores cleared pixels.
function pngLoop(width,height,count) {
  const bytes=(...n)=>Uint8Array.of(...n);
  const u32=n=>[n>>>24,n>>>16,n>>>8,n];
  const parts=[bytes(137,80,78,71,13,10,26,10)];
  const table=Uint32Array.from({length:256},(_,v)=>{
    for(let j=0;j<8;j++)v=v&1?(v>>>1)^0xedb88320:v>>>1;
    return v;
  });
  function chunk(name,body) {
    const label=Uint8Array.from(name,c=>c.charCodeAt(0));
    let crc=-1;
    for(const arr of [label,body])for(let i=0;i<arr.length;i++)crc=(crc>>>8)^table[(crc^arr[i])&255];
    parts.push(bytes(...u32(body.length)),label,body,bytes(...u32(~crc)));
  }
  chunk('IHDR',bytes(...u32(width),...u32(height),8,6,0,0,0));
  chunk('acTL',bytes(...u32(count),0,0,0,0));
  let prev,seq=0,changed=false;
  async function add(rgba) {
    let x=0,y=0,r=width-1,b=height-1;
    if(prev) {
      x=width;y=height;r=b=-1;
      const src=new Uint32Array(rgba.buffer,rgba.byteOffset,width*height);
      for(let i=0;i<src.length;i++) if(src[i]!==prev[i]) {
        x=Math.min(x,i%width);r=Math.max(r,i%width);
        y=Math.min(y,Math.floor(i/width));b=Math.max(b,Math.floor(i/width));
      }
      if(r<0)x=y=r=b=0;
      else changed=true;
    }
    const w=r-x+1,h=b-y+1;
    chunk('fcTL',bytes(...u32(seq++),...u32(w),...u32(h),...u32(x),...u32(y),0,1,0,20,0,0));
    const raw=new Uint8Array((w*4+1)*h);
    for(let v=0;v<h;v++){
      const start=4*((v+y)*width+x);
      raw.set(rgba.subarray(start,start+w*4),v*(w*4+1)+1);
    }
    const stream=new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'));
    const payload=new Uint8Array(await new Response(stream).arrayBuffer());
    if(!prev)chunk('IDAT',payload);
    else {
      const body=new Uint8Array(4+payload.length);
      body.set(u32(seq++));body.set(payload,4);chunk('fdAT',body);
    }
    prev=new Uint32Array(rgba.slice().buffer);
  }
  function finish(){
    if(!changed)throw Error('No visible movement. Adjust the area or effect.');
    chunk('IEND',bytes());return new Blob(parts,{type:'image/apng'});
  }
  return {add,finish};
}
