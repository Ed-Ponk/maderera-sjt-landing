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
process.env.AUTH_URL=origin;
const app=next({dev:false,hostname:"127.0.0.1",port:backend.address().port});
const now=performance.now.bind(performance);
let offset=0;
Object.defineProperty(performance,"now",{configurable:true,value:()=>now()+offset});
try {
  await app.prepare();
  backend.on("request",app.getRequestHandler());
  const upload = (base,headers={}) => fetch(base+"/api/uploads?target=productos",{method:"POST",headers});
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
      body:new URLSearchParams({csrfToken,email,password,callbackUrl:origin+"/admin/productos"})
    });
    const error=new URL((await res.json()).url).searchParams.get("error");
    const issued=res.headers.getSetCookie().some(c=>c.startsWith("authjs.session-token="));
    assert.equal(issued,error===null);
    if (issued) sessionCookie=res.headers.getSetCookie().find(c=>c.startsWith("authjs.session-token=")).split(";")[0];
    return error;
  }
  const password=process.env.ADMIN_PASSWORD;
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
  const post=body=>fetch(endpoint,{method:"POST",headers:{cookie:sessionCookie},body});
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
} finally {
  for (const server of [proxy,backend]) {
    server.close();
    server.closeAllConnections();
  }
  await app.close();
  delete performance.now;
}
