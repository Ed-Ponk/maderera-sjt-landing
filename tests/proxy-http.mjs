// Exclusivamente en la copia temporal de verify-phase1. Usa el build real
// con dos listeners de loopback y reloj monotónico controlado en este hijo.
import assert from "node:assert/strict";
import { readFileSync, realpathSync } from "node:fs";
import { createServer, request } from "node:http";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import next from "next";
import sharp from "sharp";

const root = process.env.TMPDIR;
assert.match(root ?? "", /^\/tmp\/sjt-test-[a-zA-Z0-9_-]+$/);
assert.equal(process.cwd(), root + "/app");
assert.equal(readFileSync(root + "/.synthetic", "utf8"), "SJT-test-v1");
const db = root + "/runtime/prod.db";
assert.equal(realpathSync(db), db);
assert.equal(process.env.DATABASE_URL, "file:" + db);
assert.equal(process.env.SJT_CLIENT_IP_MODE,"single-proxy");
assert.ok(process.env.ADMIN_PASSWORD);
const listen = async server => {
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  return "http://127.0.0.1:" + server.address().port;
};
const backend = createServer();
const direct = await listen(backend);
const proxy = createServer((req,res) => {
  const headers = {...req.headers, "x-sjt-client-ip":req.socket.remoteAddress};
  const upstream = request(direct + req.url, { method:req.method, headers }, response => {
    res.writeHead(response.statusCode,response.headers);
    response.pipe(res);
  });
  upstream.on("error",()=>res.destroy());
  req.pipe(upstream);
});
const origin = await listen(proxy);
const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL;
assert.ok(configuredOrigin);
const app=next({dev:false,hostname:"127.0.0.1",port:backend.address().port});
const now=performance.now.bind(performance);
let offset=0;
Object.defineProperty(performance,"now",{configurable:true,value:()=>now()+offset});
try {
  await app.prepare();
  backend.on("request",app.getRequestHandler());
  const upload = (base,headers={}) => {
    const merged=new Headers(headers);
    merged.set("Origin",configuredOrigin);
    return fetch(base+"/api/uploads?target=productos",{method:"POST",headers:merged});
  };
  for (const headers of [[],[["X-SJT-Client-IP","192.0.2.1"],["X-SJT-Client-IP","192.0.2.2"]]]) {
    assert.equal((await upload(direct,headers)).status,503);
  }
  const slot=Symbol.for("sjt.admin.abuse.v1");
  const shared=globalThis[slot]?.protection;
  assert.ok(shared);
  for(let i=0;i<30;i++) {
    const res=await upload(origin,{"X-SJT-Client-IP":"192.0.2."+(i+1)});
    assert.equal(res.status,401);
  }
  assert.equal((await upload(origin)).status,429);
  offset+=60001;
  assert.equal((await upload(origin)).status,401);
  console.log("PROXY_CONTRACT_LOCAL_OK UPLOAD_HTTP_RECOVERY_OK");

  let sessionCookie;
  async function login(base, password, email=process.env.ADMIN_EMAIL) {
    const csrf=await fetch(base+"/api/auth/csrf");
    const cookie=csrf.headers.getSetCookie().map(c=>c.split(";")[0]).join("; ");
    const {csrfToken}=await csrf.json();
    const res=await fetch(base+"/api/auth/callback/credentials",{
      method:"POST",headers:{cookie,"X-Auth-Return-Redirect":"1"},
      body:new URLSearchParams({csrfToken,email,password,callbackUrl:configuredOrigin+"/admin/productos"})
    });
    const error=new URL((await res.json()).url).searchParams.get("error");
    const issued=res.headers.getSetCookie().some(c=>c.startsWith("authjs.session-token="));
    assert.equal(issued,error===null);
    if (issued) sessionCookie=res.headers.getSetCookie().find(c=>c.startsWith("authjs.session-token=")).split(";")[0];
    return error;
  }
  const password=process.env.ADMIN_PASSWORD;
  const csrfCheck=await fetch(origin+"/api/auth/csrf");
  const csrfCookie=csrfCheck.headers.getSetCookie().map(c=>c.split(";")[0]).join("; ");
  const rejectedCsrf=await fetch(origin+"/api/auth/callback/credentials",{
    method:"POST",headers:{cookie:csrfCookie,"X-Auth-Return-Redirect":"1"},
    body:new URLSearchParams({email:process.env.ADMIN_EMAIL,password,callbackUrl:configuredOrigin+"/admin/productos"})
  });
  assert.equal(rejectedCsrf.headers.getSetCookie().some(c=>c.startsWith("authjs.session-token=")),false);
  await rejectedCsrf.arrayBuffer();
  console.log("AUTH_CSRF_REJECTED_OK");
  assert.equal(await login(direct,password),"CredentialsSignin");
  assert.equal(await login(origin,password),null);
  for(let i=0;i<5;i++) assert.equal(await login(origin,randomUUID()),"CredentialsSignin");
  assert.equal(await login(origin,password),"CredentialsSignin");
  assert.equal(globalThis[slot].protection,shared);
  offset+=900001;
  assert.equal(await login(origin,password),null);
  console.log("LOGIN_HTTP_RECOVERY_OK");
  // Completar el presupuesto IP sin ejecutar bcrypt para las entradas vacías.
  for(let i=0;i<19;i++) assert.equal(await login(origin,"","test"+i+"@example.invalid"),"CredentialsSignin");
  assert.equal(await login(origin,password),"CredentialsSignin");
  offset+=900001;
  assert.equal(await login(origin,password),null);
  assert.equal(globalThis[slot].protection,shared);
  // El presupuesto de eventos debe ser común a ambos bundles. El primer
  // detalle de upload y los 29 de login agotan la misma ventana.
  const warn=console.warn;
  let details=0, summaries=0;
  const scopes=new Set();
  console.warn=(line,...rest)=>{
    if(typeof line!=="string" || !line.startsWith('{"event":')) return warn(line,...rest);
    const event=JSON.parse(line);
    if(event.event==="abuse_events_suppressed") summaries++;
    else {
      assert.deepEqual(Object.keys(event),["event","scope"]);
      scopes.add(event.scope);
      details++;
    }
  };
  try {
    assert.equal((await upload(direct)).status,503);
    for(let i=0;i<31;i++) assert.equal(await login(direct,password),"CredentialsSignin");
    assert.equal(details,30);
    assert.equal(summaries,1);
    assert.deepEqual(scopes,new Set(["upload","login"]));
  } finally {
    console.warn=warn;
  }
  console.log("LOGIN_HTTP_IP_OK SHARED_COMPILED_STATE_OK SHARED_LOG_BUDGET_OK");

  const endpoint=origin+"/api/uploads?target=productos";
  const post=body=>fetch(endpoint,{method:"POST",headers:{Origin:configuredOrigin,cookie:sessionCookie},body});
  for(let i=0;i<20;i++) assert.equal((await post(new FormData())).status,400);
  const png=await sharp({create:{width:8,height:8,channels:3,background:"#406040"}}).png().toBuffer();
  const form=new FormData();
  form.append("file",new Blob([png],{type:"image/png"}),"synthetic.png");
  const denied=await post(form);
  assert.equal(denied.status,429);
  assert.ok(Number(denied.headers.get("retry-after"))>0);
  offset+=60001;
  const accepted=await post(form);
  assert.equal(accepted.status,200);
  const {url}=await accepted.json();
  assert.match(url,/^\/uploads\/productos\/[a-z0-9-]+\.webp$/);
  const image=await fetch(origin+url);
  assert.equal(image.status,200);
  assert.equal(image.headers.get("content-type"),"image/webp");
  assert.equal((await sharp(Buffer.from(await image.arrayBuffer())).metadata()).width,8);
  console.log("AUTHENTICATED_UPLOAD_HTTP_RECOVERY_OK");
  assert.equal(image.headers.get("x-content-type-options"),"nosniff");
  assert.equal((await fetch(origin+url+".part")).status,404);
  const boundary = "sjtFixture";
  const multipart = "multipart/form-data; boundary="+boundary;
  const start = "--"+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n';
  const end = "\r\n--"+boundary+"--\r\n";
  const headers = {origin:configuredOrigin, cookie:sessionCookie,"content-type":multipart,"x-sjt-client-ip":"192.0.2.32"};
  const slow = () => {
    const req=request(direct+"/api/uploads?target=productos",{method:"POST",headers});
    req.on("error",()=>{});
    req.write(start);
    return req;
  };
  const slots=async count=>{
    const deadline=now()+5000;
    while(globalThis[Symbol.for("sjt.admin.images.active.v1")]?.size!==count) {
      assert.ok(now()<deadline,"plazas compartidas "+count);
      await new Promise(resolve=>setTimeout(resolve,10));
    }
  };
  const a=slow(), b=slow();
  try {
    await slots(2);
    const busy=await post(form);
    assert.equal(busy.status,503);
    assert.equal(busy.headers.get("retry-after"),"3");
    b.destroy();
    await slots(1);
    const response=once(a,"response");
    a.write(png);
    a.end(end);
    const [finished]=await response;
    assert.equal(finished.statusCode,200);
    finished.resume();
    await slots(0);
  } finally { a.destroy(); b.destroy(); }
  assert.equal((await post(form)).status,200);
  console.log("IMAGE_COMPILED_SHARED_STATE_OK");
  const many=new FormData();
  many.append("file",form.get("file"));
  many.append("extra","bad");
  assert.equal((await post(many)).status,400);
  assert.equal((await fetch(endpoint,{method:"POST",headers,body:Buffer.alloc(6*1024*1024+1)})).status,413);
  const invalid=new FormData();
  invalid.append("file",new Blob([png],{type:"image/jpeg"}),"photo.jpg");
  assert.equal((await post(invalid)).status,415);
  await slots(0);
  console.log("IMAGE_HTTP_CONTRACT_OK");
} finally {
  for (const server of [proxy,backend]) {
    server.close();
    server.closeAllConnections();
  }
  await app.close();
  delete performance.now;
}
