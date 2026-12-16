import assert from "node:assert/strict";
import { it } from "node:test";
import { clientIP, ipMode } from "../src/admin/auth/client-ip";
import { WindowBudget, createProtection, securityEvents } from "../src/admin/auth/rate-limit";

const empty = new Headers();
const headers = (ip: string) => new Headers({ "X-SJT-Client-IP": ip });
const valid = async () => true;
const invalid = async () => null;
const forbidden = async () => assert.fail("No debe alcanzar la consulta ni bcrypt");
function fixture(mode: ReturnType<typeof ipMode> = "off") {
  let now = 0;
  const events: string[] = [];
  const clock = () => now;
  return { ...createProtection(mode, clock, securityEvents(clock, line => events.push(line))),
    events, advance: (delta: number) => { now += delta; } };
}

it("valida configuración, cabeceras combinadas e IP equivalentes", async () => {
  assert.equal(ipMode(), "off");
  for (const mode of ["", "OFF", "trust", "off "]) assert.throws(() => ipMode(mode), /SJT_CLIENT_IP_MODE/);
  const proxy = fixture("single-proxy");
  const duplicate = new Request("http://localhost", {headers:[
    ["X-SJT-Client-IP","192.0.2.1"],["x-sjt-client-ip","192.0.2.1"]
  ]});
  for (const h of [duplicate.headers, new Headers({"X-Forwarded-For":"192.0.2.1","X-Real-IP":"192.0.2.1"}),
    ...["", "192.0.2.1:80", "127.1", "01.2.3.4", "2001::1%a", "2001::/64", "[::1]", "a".repeat(46),
        "192.0.2.1,192.0.2.2"].map(headers)]) {
    assert.equal(clientIP(h,"off"),null);
    assert.equal(proxy.upload(h),null);
    assert.equal(await proxy.login(h,"a",forbidden),null);
  }
  assert.equal(clientIP(headers("2001:0DB8:0:0:0:0:0:1"),"single-proxy"),"2001:db8::1");
  for (const value of ["::ffff:c000:201","::FFFF:192.0.2.1","192.0.2.1"])
    assert.equal(clientIP(headers(value),"single-proxy"),"192.0.2.1");
});

it("reserva por correo, conserva fallos tras éxito y recupera en el límite exacto", async () => {
  const p = fixture();
  for (let i=0;i<4;i++) await p.login(headers("192.0.2."+i)," Admin@Example.invalid ",invalid);
  assert.equal(await p.login(empty,"admin@example.invalid",valid),true);
  await p.login(empty,"admin@example.invalid",invalid);
  p.advance(899999);
  assert.equal(await p.login(empty," ".repeat(2048)+"ADMIN@example.invalid",forbidden),null);
  assert.equal(await p.login(empty,"other",valid),true);
  p.advance(1);
  assert.equal(await p.login(empty,"admin@example.invalid",valid),true);
  for (let i=0;i<5;i++) await p.login(empty,"x".repeat(1100)+i,invalid);
  assert.equal(await p.login(empty,"y".repeat(1100),forbidden),null);
  console.log("LOGIN_PRE_BCRYPT_LIMIT_OK LOGIN_RATE_RECOVERY_OK");
});

it("cuatro plazas sin cola, excepción y finalización tardía sin borrar fallos recientes", async () => {
  const p=fixture();
  const releases: Array<() => void> = [];
  const pending=Array.from({length:4},(_,i)=>p.login(empty,"same",async()=>{
    await new Promise<void>(resolve=>releases.push(resolve));
    if (i===1) throw Error("fixture");
    return i===0 ? true : null;
  }));
  assert.equal(releases.length,4);
  p.advance(900001);
  assert.equal(await p.login(empty,"other",forbidden),null);
  releases[1]();
  await assert.rejects(pending[1],/fixture/);
  assert.equal(await p.login(empty,"same",invalid),null);
  assert.equal(await p.login(empty,"same",forbidden),null);
  releases[0]();
  assert.equal(await pending[0],true);
  releases[2](); releases[3]();
  await Promise.all(pending.slice(2));
  await p.login(empty,"same",invalid);
  assert.equal(await p.login(empty,"same",forbidden),null);
  assert.deepEqual(await Promise.all(Array.from({length:4},()=>p.login(empty,"other",valid))),[true,true,true,true]);
  console.log("LOGIN_RESERVATION_CONCURRENCY_OK");
});

it("no cobra rechazos parciales y separa IP, usuarios, superficies y presupuestos globales", async () => {
  const p=fixture("single-proxy");
  const ip=headers("192.0.2.1");
  for(let i=0;i<5;i++) await p.login(ip,"blocked",invalid);
  for(let i=0;i<65;i++) assert.equal(await p.login(ip,"blocked",forbidden),null);
  for(let i=0;i<15;i++) assert.equal(await p.login(ip,"valid",valid),true);
  assert.equal(await p.login(headers("::ffff:c000:201"),"valid",forbidden),null);
  for(let i=0;i<40;i++) assert.equal(await p.login(headers("2001:db8::"+(i+1)),"valid",valid),true);
  assert.equal(await p.login(headers("::1"),"fresh",forbidden),null);
  for(let i=0;i<30;i++) assert.equal(p.upload(ip),0);
  assert.equal(p.upload(ip),60);
  p.advance(1001);
  for(let i=0;i<30;i++) assert.equal(p.upload(headers("::1")),0);
  assert.equal(p.upload(headers("::1")),60);
  assert.equal(p.upload(headers("::2")),59);
  for(let i=0;i<20;i++) assert.equal(p.uploadUser("a"),0);
  assert.equal(p.uploadUser("a"),60);
  assert.equal(p.uploadUser("b"),0);
  p.advance(58999);
  assert.equal(p.upload(ip),0);
  assert.equal(await p.login(ip,"fresh",forbidden),null);
  assert.equal(await p.login(headers("::1"),"fresh",valid),true);
  assert.equal(p.uploadUser("a"),2);
  p.advance(1001);
  assert.equal(p.uploadUser("a"),0);
  p.advance(840000);
  assert.equal(await p.login(ip,"valid",valid),true);
  console.log("UPLOAD_RATE_RECOVERY_OK RATE_LIMIT_ISOLATION_OK");
});

it("saturación sin expulsar claves vigentes y limpieza de 32 entradas", () => {
  const b=new WindowBudget("upload.user");
  const check=(key:string,now=0)=>b.inspect(key,now,{left:32});
  for(let i=0;i<256;i++) {
    assert.equal(check(String(i)),null);
    b.record(String(i),0);
  }
  for(let i=1;i<20;i++) b.record("0",0);
  for(let i=0;i<1000;i++) assert.equal(check("new"+i)?.capacity,true);
  assert.equal(b.size,256);
  assert.equal(check("0")?.wait,60000);
  assert.equal(check("1"),null);
  assert.equal(check("new",60000),null);
  assert.equal(b.size,224);
  for(let i=0;i<7;i++) check("new",60000);
  assert.equal(b.size,0);
  console.log("RATE_LIMIT_CAPACITY_OK");
});

it("eventos y resúmenes acotados con campos cerrados",async()=>{
  const p=fixture("single-proxy");
  for(let i=0;i<100;i++) await p.login(headers("192.0.2.1"),"secret@example.invalid",invalid);
  const details=()=>p.events.filter(line=>!line.includes("suppressed"));
  assert.equal(details().length,30);
  assert.equal(p.events.length,31);
  p.advance(59999);
  p.upload(empty);
  assert.equal(p.events.length,31);
  p.advance(1);
  p.upload(empty);
  assert.equal(details().length,31);
  assert.equal(p.events.length,33);
  for(const line of p.events) {
    assert.doesNotMatch(line,/secret|192\.0\.2|@|token|cookie/i);
    assert.deepEqual(Object.keys(JSON.parse(line)),line.includes("suppressed")?["event","count"]:["event","scope"]);
  }
  console.log("SECURITY_LOG_REDACTION_OK");
});

it("la excepción del emisor no cambia el presupuesto ni escapa al control de seguridad", () => {
  let now = 0;
  let calls = 0;
  const event = securityEvents(() => now, () => { calls++; throw new Error("fixture secret"); });
  assert.doesNotThrow(() => { for (let i = 0; i < 100; i++) event("credentials_rejected", "login"); });
  assert.equal(calls, 31); // 30 detalles y el resumen limitado de supresión
  now = 60_000;
  assert.doesNotThrow(() => event("abuse_limit_reached", "login.global"));
  assert.equal(calls, 33); // resumen al abrir la nueva ventana y un detalle
  console.log("SECURITY_EMITTER_FAILURE_ISOLATED_OK");
});
