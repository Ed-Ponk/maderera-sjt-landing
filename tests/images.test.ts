import assert from "node:assert/strict";
import { it } from "node:test";
import { crc32 } from "node:zlib";
import sharp from "sharp";
import { geometry, MAX_BODY_BYTES, MAX_UPLOAD_BYTES, readBody, readImage, multipartHeaders } from "../src/admin/lib/image-input";
import { transformImage, withinDeadline, withImageSlot } from "../src/admin/lib/image-processing";
import { isKnownReferentialImage, publicDisplayImage } from "../src/shared/lib/public-image";
import { materialKindForCategorySlug } from "../src/shared/components/visual/MaterialIllustration";

const headers = { "content-type":"multipart/form-data; boundary=fixture" };
const url = "http://localhost/";
const req = (body:ReadableStream<Uint8Array>, signal?:AbortSignal) => new Request(url,
  { method:"POST", headers, body, signal, duplex:"half" } as RequestInit);
const picture = (width=20,height=10,background="#0abbcc80") =>
  sharp({create:{width,height,channels:4,background}});

it("limita bytes reales, fragmentos, cancelación y plazo", async () => {
  assert.equal(MAX_BODY_BYTES,6291456);
  assert.equal(MAX_UPLOAD_BYTES,5242880);
  for (const value of ["-1","1,2","3.4","abc","6291457"]) {
    assert.throws(()=>multipartHeaders(new Headers({...headers,"content-length":value})),
      {status:value==="6291457"?413:400});
  }
  const chunk=Buffer.alloc(MAX_BODY_BYTES-1);
  for(const extra of [1,2]) {
    let canceled=false;
    const stream = new ReadableStream({start(c){
      c.enqueue(chunk); c.enqueue(Buffer.alloc(extra));
      if(extra===1)c.close();
    },cancel(){ canceled=true; }});
    if(extra===1) assert.equal((await readBody(req(stream))).body.length,MAX_BODY_BYTES);
    else { await assert.rejects(readBody(req(stream)),{status:413}); assert.ok(canceled); }
  }
  const controller = new AbortController();
  let canceled=0;
  const slow=()=>new ReadableStream<Uint8Array>({cancel(){canceled++;}});
  const pending=withImageSlot(()=>readBody(req(slow(),controller.signal)));
  controller.abort();
  await assert.rejects(pending,{reason:"disconnected"});
  await assert.rejects(withImageSlot(()=>readBody(req(slow()),5)),{status:408});
  assert.equal(canceled,2);
  console.log("IMAGE_BODY_LIMIT_OK");
});

it("suprime referencias fotográficas conocidas solo por coincidencia exacta en la presentación pública", () => {
  const known = "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=1200&q=80";
  assert.equal(isKnownReferentialImage(known), true);
  assert.equal(publicDisplayImage(known, "productos"), "");
  assert.equal(publicDisplayImage(known, "contenido"), "");
  assert.equal(isKnownReferentialImage(known + "&fit=crop"), false);
  assert.equal(publicDisplayImage(known + "&fit=crop", "productos"), known + "&fit=crop");

  const uploaded = "/uploads/productos/1700000000000-123e4567-e89b-42d3-a456-426614174000.webp";
  assert.equal(publicDisplayImage(uploaded, "productos"), uploaded);
  assert.equal(publicDisplayImage(uploaded, "sedes"), "");
  assert.equal(publicDisplayImage("/images/logo_maderera_san_judas_tadeo.png", "productos"),
    "/images/logo_maderera_san_judas_tadeo.png");
  assert.equal(publicDisplayImage("https://invalid.example/image.png", "productos"), "");
  assert.equal(materialKindForCategorySlug("maderas-en-tablones"), "timber");
  assert.equal(materialKindForCategorySlug("triplays-y-procesados"), "plywood");
  assert.equal(materialKindForCategorySlug("cualquier-categoria-valida"), "generic");
  console.log("PUBLIC_IMAGE_PRESENTATION_OK");
});

it("requiere exactamente una parte file antes de procesar",async()=>{
  for (const size of [0,1,MAX_UPLOAD_BYTES,MAX_UPLOAD_BYTES+1]) {
    const form=new FormData();
    form.append("file",new Blob([new Uint8Array(size)],{type:"image/png"}),"x");
    const parse=()=>readImage(new Request(url,{method:"POST",body:form}));
    if (!size || size>MAX_UPLOAD_BYTES) await assert.rejects(parse(),{status:size?413:422});
    else assert.equal((await parse()).buffer.length,size);
    if(size===1){
      form.append("file",form.get("file")!);
      await assert.rejects(parse(),{status:400});
      form.set("file",new Blob(["x"]),"x");
      form.set("target","x");
      await assert.rejects(parse(),{status:400});
      form.delete("file");
      await assert.rejects(parse(),{status:400});
    }
  }
  console.log("IMAGE_MULTIPART_CONTRACT_OK");
});

function pngChunk(name:string,data:Buffer) {
  const block=Buffer.alloc(data.length+12);
  block.writeUInt32BE(data.length);
  block.write(name,4);
  data.copy(block,8);
  block.writeUInt32BE(crc32(block.subarray(4,-4)),block.length-4);
  return block;
}
function animatedPng(png:Buffer) {
  const i=png.indexOf("IDAT")-4;
  const compressed=png.subarray(i+8,i+8+png.readUInt32BE(i));
  const frame=Buffer.alloc(26);
  frame.writeUInt32BE(20,4);
  frame.writeUInt32BE(10,8);
  frame.writeUInt16BE(1,20);
  const first=pngChunk("fcTL",frame);
  frame.writeUInt32BE(1);
  return Buffer.concat([png.subarray(0,i),pngChunk("acTL",Buffer.from([0,0,0,2,0,0,0,0])),first,
    pngChunk("IDAT",compressed),pngChunk("fcTL",frame),
    pngChunk("fdAT",Buffer.concat([Buffer.from([0,0,0,2]),compressed])),pngChunk("IEND",Buffer.alloc(0))]);
}

it("rechaza animaciones y TIFF multipágina incluso al leer una página",async()=>{
  const png=await picture().png().toBuffer();
  const other=await picture(20,10,"red").png().toBuffer();
  for(const type of ["webp","tiff"] as const) {
    const animated=await sharp([png,other],{join:{animated:true}})[type]().toBuffer();
    assert.equal((await sharp(animated).metadata()).pages,2);
    await assert.rejects(transformImage(animated,"image/"+type,true),{status:type==="webp"?422:415});
  }
  const apng=animatedPng(png);
  assert.equal((await sharp(apng).metadata()).width,20);
  await assert.rejects(transformImage(apng,"image/png",false),{status:422});
  console.log("IMAGE_ANIMATION_REJECTED_OK");
});

it("comprueba decodificación, EXIF, transparencia y geometría de salida",async()=>{
  for(const type of ["png","jpeg","webp"] as const) {
    const input=await picture().withMetadata({orientation:6})[type]().toBuffer();
    const mime="image/"+type;
    const meta=await sharp(await transformImage(input,mime,true)).metadata();
    assert.deepEqual([meta.format,meta.width,meta.height,meta.exif,meta.icc,meta.xmp,meta.hasAlpha],
      ["webp",10,20,undefined,undefined,undefined,type!=="jpeg"]);
    await assert.rejects(transformImage(input,"image/gif",true),{status:415});
    await assert.rejects(transformImage(input.subarray(0,-1),mime,true),{status:422});
  }
  const corrupt=Buffer.from([255,216,255,217]);
  await assert.rejects(withImageSlot(()=>transformImage(corrupt,"image/jpeg",true)),{status:422});
  geometry(6000,4000);
  assert.throws(()=>geometry(6000,4001),{status:422});
  assert.throws(()=>geometry(4000,6001),{status:422});
  await assert.rejects(transformImage(await picture(6001,1).png().toBuffer(),"image/png",true),{status:422});
  for(const [w,h,product,x,y] of [[2000,1000,true,1000,500],[1000,2000,true,800,1600],
    [2000,1000,false,1600,800]] as const) {
    const input=await picture(w,h).png().toBuffer();
    const output=await transformImage(input,"image/png",product);
    const meta=await sharp(output).metadata();
    assert.ok(output.length<=MAX_UPLOAD_BYTES);
    assert.deepEqual([meta.width,meta.height],[x,y]);
  }
  console.log("IMAGE_FORMAT_VALIDATION_OK IMAGE_GEOMETRY_LIMIT_OK IMAGE_EXIF_OUTPUT_OK");
});

it("retiene ambas plazas hasta finalizar y descarta resultados tardíos",async()=>{
  let now=0, published=0;
  const gate=Promise.withResolvers<void>();
  const job=()=>withImageSlot(async()=>{
    await withinDeadline(()=>gate.promise,()=>now);
    published++;
  });
  const active=[job(),job()];
  now=10001;
  await assert.rejects(job(),{reason:"busy"});
  gate.resolve();
  await Promise.all(active.map(p=>assert.rejects(p,{reason:"processing"})));
  assert.equal(published,0);
  await Promise.all([job(),job()]);
  assert.equal(published,2);
  console.log("IMAGE_PROCESSING_CAPACITY_OK IMAGE_LATE_COMPLETION_OK IMAGE_NO_LATE_PUBLICATION_OK");
});

it("publica exclusivamente y deniega estados interrumpidos desde un descriptor validado",async t=>{
  assert.equal(process.env.SJT_ENV,"test");
  const fs=(await import("node:fs/promises")).default;
  const {randomUUID}=await import("node:crypto");
  const {IMAGES_ROOT,staging,publishImage,openImage,resolveWithinImages}=await import("../src/admin/lib/images");
  const {GET}=await import("../src/app/uploads/[...path]/route");
  const {inventory}=await import("../scripts/image-inventory");
  const data=await picture().webp().toBuffer();
  const published=await publishImage(data,"productos");
  const name=published.split("/")[3];
  const dir=IMAGES_ROOT+"/productos";
  const path=dir+"/"+name;
  const get=(file:string)=>GET(new Request(url+"uploads/productos/"+file),
    {params:Promise.resolve({path:["productos",file]})});
  assert.equal((await fs.stat(path)).mode&511,0o600);
  assert.equal((await fs.stat(dir)).mode&511,0o700);
  for(const bad of ["..","x.webp",name+".part","%2f"+name,"../"+name,"a\\b"])
    assert.equal(resolveWithinImages("productos",bad),null);
  assert.equal(resolveWithinImages("extra",name),null);
  const id=Date.now()+"-"+randomUUID()+".webp";
  const file=dir+"/"+id;
  const temp=staging+"/"+randomUUID()+".part";
  const absent=async()=>assert.equal((await get(id)).status,404);
  await fs.writeFile(temp,data.subarray(0,12),{flag:"wx",mode:0o600});
  await absent();
  assert.equal((await inventory()).interrupted,1);
  await fs.appendFile(temp,data.subarray(12));
  await absent();
  assert.equal((await get(temp.split("/").at(-1)!)).status,404);
  await fs.link(temp,file);
  await absent();
  assert.ok((await inventory()).irregular>=2);
  await Promise.all([absent(),absent()]);
  await fs.unlink(temp);
  const check=async()=>{
    const res=await get(id);
    assert.equal(res.status,200);
    assert.equal(res.headers.get("content-length"),String(data.length));
    assert.deepEqual(Buffer.from(await res.arrayBuffer()),data);
  };
  await Promise.all([check(),check()]);
  console.log("IMAGE_INTERRUPTED_PUBLICATION_OK");
  const handle=await openImage("productos",id);
  assert.ok(handle);
  await handle.file.close();
  assert.equal(handle.file.fd,-1);
  const canceled=await get(id);
  await canceled.body!.cancel();
  const held=async()=>Promise.all((await fs.readdir("/proc/self/fd")).map(n=>fs.readlink("/proc/self/fd/"+n).catch(()=>"")));
  assert.ok(!(await held()).includes(file));
  await fs.unlink(file);
  await fs.symlink(path,file);
  await absent();
  await fs.unlink(file);
  await fs.mkdir(file);
  await absent();
  await fs.rmdir(file);
  await fs.writeFile(file,Buffer.alloc(26),{mode:0o600});
  await absent();
  await fs.unlink(file);
  console.log("IMAGE_PUBLIC_DELIVERY_OK");
  const link=fs.link;
  const collision=t.mock.method(fs,"link",async (from:string)=>link(from,path));
  try { await assert.rejects(withImageSlot(()=>publishImage(data,"productos")),{code:"EEXIST"}); }
  finally { collision.mock.restore(); }
  assert.deepEqual(await fs.readFile(path),data);
  const open=fs.open;
  const failing=t.mock.method(fs,"open",async (...args:Parameters<typeof open>)=>{
    const fd=await open(...args);
    if(args[1]==="wx") t.mock.method(fd,"writeFile",async()=>{throw Error("synthetic write");});
    return fd;
  });
  try { await assert.rejects(withImageSlot(()=>publishImage(data,"productos")),/synthetic write/); }
  finally { failing.mock.restore(); }
  assert.deepEqual(await fs.readdir(staging),[]);
  await Promise.all([withImageSlot(checkOriginal),withImageSlot(checkOriginal)]);
  async function checkOriginal(){assert.deepEqual(await fs.readFile(path),data);}

  await fs.mkdir(staging, { recursive: true, mode: 0o700 });
  await fs.chmod(staging, 0o755);
  await assert.rejects(withImageSlot(()=>publishImage(data,"productos")), { reason: "storage" });
  await fs.chmod(staging, 0o700);
  await fs.chmod(dir, 0o755);
  await assert.rejects(withImageSlot(()=>publishImage(data,"productos")), { reason: "storage" });
  await fs.chmod(dir, 0o700);
  console.log("IMAGE_EXCLUSIVE_PUBLICATION_OK");
});
