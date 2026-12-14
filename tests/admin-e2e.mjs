// Authenticated admin E2E using DevTools pipe (local Chromium only).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const origin = process.env.AUTH_URL;
const chromium = process.env.SJT_CHROMIUM;
const adminEmail = process.env.ADMIN_EMAIL;
const adminPassword = process.env.ADMIN_PASSWORD;
assert.match(origin ?? "", /^http:\/\/localhost:\d+$/);
assert.ok(chromium && adminEmail && adminPassword);

const browser = spawn(chromium, [
  "--headless=new", "--disable-background-networking", "--disable-gpu", "--remote-debugging-pipe",
  "--host-resolver-rules=MAP localhost 127.0.0.1, MAP * ~NOTFOUND",
  "--user-data-dir=" + process.env.TMPDIR + "/browser-admin", "about:blank",
], { stdio: ["ignore", "ignore", "inherit", "pipe", "pipe"] });

const exceptions = [];
const pending = new Map();
let seq = 0;
let buffer = "";
browser.stdio[4].setEncoding("utf8").on("data", data => {
  const messages = (buffer + data).split("\0");
  buffer = messages.pop();
  for (const message of messages) {
    if (!message) continue;
    const { id, result, error, method, params } = JSON.parse(message);
    if (method === "Runtime.consoleAPICalled" && params.type === "error") {
      const message = params.args.map(a => a.description ?? a.value).join(" ");
      if (/hydrat|Minified React error/i.test(message)) exceptions.push(message);
    }
    if (method === "Network.loadingFailed" && params.type === "Document") console.error("DOCUMENT_FAILED", params.errorText);
    if (method === "Network.requestWillBeSent" && params.type === "Document") {
      const url = new URL(params.request.url);
      console.log("DOCUMENT", params.redirectResponse?.status ?? "-", url.origin, url.pathname);
    }
    if (method === "Runtime.exceptionThrown") exceptions.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    const fn = pending.get(id); if (fn) fn(result, error);
    pending.delete(id);
  }
});
function send(method, params = {}, sessionId) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(method + " timeout")), 15000);
    pending.set(id, (result, error) => { clearTimeout(timeout); if (error) reject(new Error(error.message)); else resolve(result); });
    browser.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + "\0");
  });
}

try {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const call = (method, params) => send(method, params, sessionId);
  const evaluate = async expression => {
    const { result, exceptionDetails } = await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    assert.ok(!exceptionDetails, exceptionDetails?.exception?.description || exceptionDetails?.text);
    return result.value;
  };
  const safeEval = async (expression) => {
    try { return await evaluate(expression); } catch { return undefined; }
  };
  const waitFor = async (expression, label = expression) => {
    for (let n = 0; n < 120; n++) {
      await delay(150);
      try { if (await evaluate(expression)) return; } catch {}
    }
    const href = await safeEval("location.href");
    throw new Error("waitFor: " + label + " url=" + href);
  };
  const goto = async path => {
    for (let attempt = 0; attempt < 4; attempt++) {
      try { await call("Page.navigate", { url: origin + path }); } catch {}
      try {
        await waitFor(`location.href.startsWith(${JSON.stringify(origin + path.split("?")[0])}) && document.readyState==="complete"`, "goto " + path);
        await delay(250);
        return;
      } catch (error) {
        const href = await safeEval('location.href');
        if (attempt === 3) throw new Error("goto " + path + " failed; url=" + href + " cause=" + error.message);
        await delay(700);
      }
    }
  };
  const setNative = async (selector, value) => {
    await waitFor(`!!document.querySelector(${JSON.stringify(selector)})`, selector);
    await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)}); const proto=el.tagName==='TEXTAREA'?window.HTMLTextAreaElement.prototype:window.HTMLInputElement.prototype; const setter=Object.getOwnPropertyDescriptor(proto,'value').set; el.focus(); setter.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  };
  const setSelect = async (selector, optionText) => {
    await waitFor(`!!document.querySelector(${JSON.stringify(selector)})`, selector);
    await evaluate(`(()=>{const sel=document.querySelector(${JSON.stringify(selector)}); const opt=Array.from(sel.options).find(o=>o.textContent.includes(${JSON.stringify(optionText)})); if(!opt) throw new Error('no option '+${JSON.stringify(optionText)}); const setter=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set; setter.call(sel,opt.value); sel.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  };
  const clickSel = async selector => {
    await waitFor(`!!document.querySelector(${JSON.stringify(selector)})`, selector);
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  };
  const bodyText = () => evaluate("document.body.innerText");

  await call("Runtime.enable"); await call("Page.enable");

  // Check public hydration on the same build before creating records.
  for (const path of ["/", "/catalogo/maderas-en-tablones", "/producto/sjt-test?sede=sjt-test"]) {
    await goto(path);
    assert.equal(await evaluate("location.href"), origin + path);
  }
  await goto("/admin/login");
  await setNative('input[type="email"]', adminEmail);
  await setNative('input[autocomplete="current-password"]', adminPassword);
  await clickSel('button[type="submit"]');
  await waitFor('location.pathname.startsWith("/admin") && !location.pathname.includes("/login")', "logged in");
  console.log("LOGIN_OK");

  // Exercise Sharp through the authenticated endpoint and read anonymously.
  const image = await evaluate(`(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 600;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#407650";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const png = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    const form = new FormData();
    form.append("file", png, "sintetica.png");
    const upload = await fetch("/api/uploads?target=productos", { method: "POST", body: form });
    if (!upload.ok) throw Error("Upload HTTP " + upload.status);
    const { url } = await upload.json();
    if (!url.startsWith("/uploads/productos/") || !url.endsWith(".webp")) throw Error("Unexpected image URL");
    const read = await fetch(url, { credentials: "omit", cache: "no-store" });
    if (!read.ok || read.redirected) throw Error("Public image HTTP " + read.status);
    const bitmap = await createImageBitmap(await read.blob());
    return [read.headers.get("content-type"), bitmap.width, bitmap.height];
  })()`);
  assert.deepEqual(image, ["image/webp", 1000, 500]);
  console.log("SHARP_UPLOAD_PUBLIC_OK");

  async function createContact(name, whatsapp) {
    await goto("/admin/contactos/nuevo");
    await setNative('input[placeholder="Ej: Ventas Talara"]', name);
    await setNative('input[placeholder="+51 900 000 001"]', whatsapp);
    await clickSel('button[type="submit"]');
    await waitFor('location.pathname==="/admin/contactos"', "contact list after create");
    await waitFor(`document.body.innerText.includes(${JSON.stringify(name)})`, "contact in list " + name);
  }
  await createContact("Contacto Alfa", "+51 900 000 101");
  await createContact("Contacto Beta", "+51 900 000 202");
  console.log("CONTACTS_CREATED");

  async function fillSede({ name, address, phone, horario, contactLabel }) {
    await setNative('input[placeholder="Ej: Talara"]', name);
    await evaluate(`(()=>{const ins=Array.from(document.querySelectorAll('form input:not([type=checkbox])')); const set=(el,val)=>{const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; setter.call(el,val); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true}));}; set(ins[1], ${JSON.stringify(address)}); set(ins[2], ${JSON.stringify(phone)});})()`);
    await evaluate(`(()=>{const ta=document.querySelector('form textarea'); const setter=Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set; setter.call(ta, ${JSON.stringify(horario)}); ta.dispatchEvent(new Event('input',{bubbles:true})); ta.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await setSelect('form select', contactLabel);
  }
  async function createSede(data) {
    await goto("/admin/sedes/nuevo");
    await fillSede(data);
    await clickSel('button[type="submit"]');
    await waitFor('location.pathname==="/admin/sedes"', "sedes list after create");
    await waitFor(`document.body.innerText.includes(${JSON.stringify(data.name)})`, "sede in list " + data.name);
  }
  await createSede({ name: "Sede Uno", address: "Dir Uno 123", phone: "074-111111", horario: "Lun-Vie 8:00-17:00", contactLabel: "Contacto Alfa" });
  await createSede({ name: "Sede Dos", address: "Dir Dos 456", phone: "074-222222", horario: "Lun-Sab 8:00-13:00", contactLabel: "Contacto Beta" });
  await createSede({ name: "Sede Tres", address: "Dir Tres 789", phone: "074-333333", horario: "Lun-Vie 9:00-18:00", contactLabel: "Contacto Beta" });
  console.log("SEDES_CREATED");

  async function checkPublic(slug, expectedNumber, expectedName, expectedSchedule, expectLink) {
    await goto(`/sedes/${slug}`);
    const body = await bodyText();
    assert.ok(body.includes(expectedName), "missing name " + expectedName);
    assert.ok(body.includes(expectedSchedule), "missing schedule " + expectedSchedule);
    const links = await evaluate(`Array.from(document.querySelectorAll('a[href^="https://wa.me/"]')).map(a=>a.href)`);
    if (expectLink) {
      assert.ok(links.length > 0, "no wa links for " + slug);
      for (const href of links) {
        const u = new URL(href);
        assert.equal(u.pathname, "/" + expectedNumber);
        const text = decodeURIComponent(u.searchParams.get("text") || "");
        assert.ok(text.includes("sede " + expectedName + "."), "message missing sede name: " + text);
      }
    } else {
      assert.deepEqual(links, []);
    }
  }
  await checkPublic("sede-uno", "51900000101", "Sede Uno", "Lun-Vie 8:00-17:00", true);
  await checkPublic("sede-dos", "51900000202", "Sede Dos", "Lun-Sab 8:00-13:00", true);
  await checkPublic("sede-tres", "51900000202", "Sede Tres", "Lun-Vie 9:00-18:00", true);
  console.log("PUBLIC_INITIAL_OK");

  await goto("/admin/contactos");
  await evaluate(`(()=>{const row=Array.from(document.querySelectorAll('tr')).find(tr=>tr.textContent.includes('Contacto Beta')); row.querySelector('a[aria-label^="Editar"]').click();})()`);
  await waitFor('location.pathname.startsWith("/admin/contactos/")', "edit contact beta");
  await setNative('input[placeholder="+51 900 000 001"]', "+51 900 000 303");
  await clickSel('button[type="submit"]');
  await waitFor('location.pathname==="/admin/contactos"', "contacts after edit");
  await checkPublic("sede-dos", "51900000303", "Sede Dos", "Lun-Sab 8:00-13:00", true);
  await checkPublic("sede-tres", "51900000303", "Sede Tres", "Lun-Vie 9:00-18:00", true);
  console.log("SHARED_CONTACT_UPDATE_OK");

  await goto("/admin/sedes");
  await evaluate(`(()=>{const row=Array.from(document.querySelectorAll('tr')).find(tr=>tr.textContent.includes('Sede Tres')); row.querySelector('a[aria-label^="Editar"]').click();})()`);
  await waitFor('location.pathname.startsWith("/admin/sedes/")', "edit sede tres");
  await setSelect('form select', 'Contacto Alfa');
  await clickSel('button[type="submit"]');
  await waitFor('location.pathname==="/admin/sedes"', "sedes after reassign");
  await checkPublic("sede-tres", "51900000101", "Sede Tres", "Lun-Vie 9:00-18:00", true);
  await checkPublic("sede-dos", "51900000303", "Sede Dos", "Lun-Sab 8:00-13:00", true);
  console.log("REASSIGN_OK");

  await goto("/admin/contactos");
  await evaluate(`(()=>{const row=Array.from(document.querySelectorAll('tr')).find(tr=>tr.textContent.includes('Contacto Alfa')); row.querySelector('a[aria-label^="Editar"]').click();})()`);
  await waitFor('location.pathname.startsWith("/admin/contactos/")', "edit alfa");
  await evaluate(`(()=>{const c=Array.from(document.querySelectorAll('input[type=checkbox]')).find(x=>x.parentElement.textContent.includes('Contacto comercial activo')); if(c&&c.checked) c.click();})()`);
  await clickSel('button[type="submit"]');
  await waitFor('location.pathname==="/admin/contactos"', "contacts after deactivate");
  await checkPublic("sede-uno", "51900000101", "Sede Uno", "Lun-Vie 8:00-17:00", false);
  await checkPublic("sede-tres", "51900000101", "Sede Tres", "Lun-Vie 9:00-18:00", false);
  await checkPublic("sede-dos", "51900000303", "Sede Dos", "Lun-Sab 8:00-13:00", true);
  console.log("DEACTIVATE_OK");

  await goto("/admin/contactos");
  const betaDelete = await evaluate(`(()=>{const row=Array.from(document.querySelectorAll('tr')).find(tr=>tr.textContent.includes('Contacto Beta')); return !!Array.from(row.querySelectorAll('button')).find(b=>b.getAttribute('aria-label')?.startsWith('Eliminar'));})()`);
  assert.equal(betaDelete, false, "associated contact should not show delete");
  console.log("DELETE_PROTECTED_OK");

  // Admin availability change + cache invalidation (no server restart).
  await goto("/producto/sjt-test?sede=sjt-test");
  const beforeAvail = await bodyText();
  assert.ok(beforeAvail.includes("Disponible") && !beforeAvail.includes("Disponible bajo pedido"), "expected initial disponible label");
  await goto("/admin/productos");
  await evaluate(`(()=>{const row=Array.from(document.querySelectorAll('tr')).find(tr=>tr.textContent.includes('SJT sintético')); if(!row) throw new Error('no product row'); row.querySelector('a[aria-label^="Editar"]').click();})()`);
  await waitFor('location.pathname.startsWith("/admin/productos/")', "edit product");
  await evaluate(`(()=>{
    const blocks=[...document.querySelectorAll('fieldset')].find(fs=>fs.textContent.includes('Disponibilidad por sede'));
    if(!blocks) throw new Error('no availability fieldset');
    const row=[...blocks.querySelectorAll('div')].find(d=>d.textContent.includes('Sede sintética'));
    if(!row) throw new Error('no sede row');
    const btn=[...row.querySelectorAll('button')].find(b=>b.textContent.trim()==='No disponible');
    if(!btn) throw new Error('no no-disponible btn');
    btn.click();
  })()`);
  await clickSel('button[type="submit"]');
  await waitFor('location.pathname==="/admin/productos"', "products after save");
  await goto("/producto/sjt-test?sede=sjt-test");
  const afterAvail = await bodyText();
  assert.ok(afterAvail.includes("No disponible en esta sede"), "availability change not reflected");
  console.log("AVAILABILITY_CACHE_OK");

  await goto("/admin/contactos");
  await call("Network.enable");
  const session = () => evaluate(`fetch('/api/auth/session',{cache:'no-store'}).then(r=>{
    if (r.status !== 200 || r.redirected) throw Error("invalid session response");
    return r.json();
  })`);
  assert.equal((await session()).user.email, adminEmail);
  await evaluate(`(()=>{const btn=Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Salir')); if(!btn) throw new Error('no salir'); btn.click();})()`);
  await waitFor('location.origin === ' + JSON.stringify(origin) + ' && location.pathname === "/admin/login" && !!document.querySelector("input[type=email]")', "logout redirect");
  assert.equal(await session(), null);
  const nav = await call("Page.navigate", { url: origin + "/admin/productos" });
  assert.equal(nav.errorText, undefined);
  await waitFor('location.origin === ' + JSON.stringify(origin) + ' && location.pathname === "/admin/login" && new URL(location.href).searchParams.get("callbackUrl") === "/admin/productos" && !!document.querySelector("input[type=email]")', "protected redirect");
  assert.equal(await session(), null);
  console.log("LOGOUT_PROTECTED_OK");
  assert.deepEqual(exceptions, []);
} finally {
  if (browser.exitCode === null && !browser.signalCode) {
    const closed = new Promise(resolve => browser.once("close", resolve));
    const timer = setTimeout(() => browser.kill("SIGKILL"), 4000);
    browser.kill("SIGTERM");
    await closed;
    clearTimeout(timer);
  }
}
