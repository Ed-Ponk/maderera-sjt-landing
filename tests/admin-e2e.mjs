// Authenticated admin E2E using DevTools pipe (local Chromium only).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { createServer } from "node:http";
import { once } from "node:events";

import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync, readdirSync, realpathSync, lstatSync } from "node:fs";

const root = process.env.TMPDIR;
assert.match(root ?? "", /^\/tmp\/sjt-test-[a-zA-Z0-9_-]+$/);
assert.equal(process.cwd(), root + "/app");
assert.equal(readFileSync(root + "/.synthetic", "utf8"), "SJT-test-v1");
const data = root + "/runtime";
const dbPath = data + "/prod.db";
const images = data + "/images";
assert.equal(process.env.SJT_DATA_ROOT, data);
assert.equal(process.env.DATABASE_URL, "file:" + dbPath);
assert.equal(process.env.IMAGES_ROOT, images);
assert.equal(realpathSync(dbPath), dbPath);
assert.equal(realpathSync(images), images);
assert.equal(lstatSync(dbPath).nlink, 1);
const seller = "ventas@example.invalid";
const sellerPassword = process.env.SELLER_PASSWORD;
assert.ok(sellerPassword);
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
], { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] });

const exceptions = [];
const hydrationTrace = [];
let diagnosticScenario = "initial";
let currentDocumentPath = "";
const documentResponses = new Map();
const cspViolations = [];
const cspBlockedUrls = [];
const cspBrowserMessages = [];
const rscResponses = [];
let browserStderrRemainder = "";
const requestUrls = new Map();
const cspFrameNavigations = [];
const cspDocumentFailures = [];
const cspFrameNavigationsCompleted = [];
const serverActionRequests = [];
const pending = new Map();
let seq = 0;
let buffer = "";
browser.stderr.setEncoding("utf8").on("data", chunk => {
  process.stderr.write(chunk);
  const lines = (browserStderrRemainder + chunk).split("\n");
  browserStderrRemainder = lines.pop() ?? "";
  for (const line of lines) {
    if (/violates the following Content Security Policy directive/i.test(line)) cspBrowserMessages.push(line);
  }
});
browser.stdio[4].setEncoding("utf8").on("data", data => {
  const messages = (buffer + data).split("\0");
  buffer = messages.pop();
  for (const message of messages) {
    if (!message) continue;
    const { id, result, error, method, params, sessionId } = JSON.parse(message);
    if (method === "Runtime.consoleAPICalled" && params.type === "error") {
      const message = params.args.map(a => a.description ?? a.value).join(" ");
      if (/violates the following Content Security Policy directive/i.test(message)) cspBrowserMessages.push(message);
      if (/hydrat|Minified React error/i.test(message)) exceptions.push({
        scenario: diagnosticScenario, path: currentDocumentPath, kind: "console.error", message,
      });
    }
    if (method === "Log.entryAdded" && /violates the following Content Security Policy directive/i.test(params.entry.text ?? "")) {
      cspBrowserMessages.push(params.entry.text);
    }
    if (method === "Network.loadingFailed" && params.type === "Document") console.error("DOCUMENT_FAILED", params.errorText);
    if (method === "Page.frameRequestedNavigation") cspFrameNavigations.push({ sessionId, frameId: params.frameId, url: params.url, reason: params.reason });
    if (method === "Page.frameNavigated") cspFrameNavigationsCompleted.push({ sessionId, frameId: params.frame.id, url: params.frame.url });
    if (method === "Network.loadingFailed" && params.type === "Document" && params.errorText === "net::ERR_BLOCKED_BY_CSP") {
      cspDocumentFailures.push({ sessionId, requestId: params.requestId, errorText: params.errorText });
    }
    if (method === "Network.requestWillBeSent" && params.type === "Document") {
      const url = new URL(params.request.url);
      currentDocumentPath = url.pathname;
      hydrationTrace.push({ scenario: diagnosticScenario, event: "document-request", path: url.pathname });
      console.log("DOCUMENT", params.redirectResponse?.status ?? "-", url.origin, url.pathname);
    }
    if (method === "Network.responseReceived" && params.type === "Document") {
      const url = new URL(params.response.url);
      documentResponses.set(params.requestId, { path: url.pathname, status: params.response.status });
    }
    if (method === "Network.responseReceived" && (params.response.url.includes("_rsc=") || params.response.headers?.RSC)) {
      const url = new URL(params.response.url);
      rscResponses.push({ scenario: diagnosticScenario, path: url.pathname, status: params.response.status });
    }
    if (method === "Runtime.bindingCalled" && params.name === "__sjtReportCsp") {
      cspViolations.push(JSON.parse(params.payload));
    }
    if (method === "Network.requestWillBeSent") {
      requestUrls.set(params.requestId, params.request.url);
    }
    if (method === "Network.loadingFailed" && (params.blockedReason === "csp" || params.errorText === "net::ERR_BLOCKED_BY_CSP")) {
      cspBlockedUrls.push(requestUrls.get(params.requestId) ?? "");
    }
    if (method === "Network.requestWillBeSent" && params.request.method === "POST") {
      const headers = params.request.headers ?? {};
      const actionHeader = Object.entries(headers).find(([name]) => name.toLowerCase() === "next-action");
      if (actionHeader) serverActionRequests.push({
        url: params.request.url,
        requestId: params.requestId,
        headers,
        postData: params.request.postData,
        sessionId,
      });
    }
    if (method === "Runtime.exceptionThrown") exceptions.push({
      scenario: diagnosticScenario,
      path: params.exceptionDetails.url ? new URL(params.exceptionDetails.url, origin).pathname : currentDocumentPath,
      kind: "exceptionThrown",
      message: params.exceptionDetails.exception?.description ?? params.exceptionDetails.text,
      stack: params.exceptionDetails.exception?.stack?.callFrames?.slice(0, 5).map(frame => ({
        url: frame.url ? new URL(frame.url, origin).pathname : "",
        line: frame.lineNumber,
        column: frame.columnNumber,
      })),
    });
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
  let { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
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
        const documentEntry = [...documentResponses.entries()].reverse().find(([, response]) => response.path === path.split("?")[0]);
        let html = null;
        if (documentEntry) {
          try { html = await call("Network.getResponseBody", { requestId: documentEntry[0] }); } catch {}
        }
        const dom = await evaluate("document.body.innerText");
        const branch = await evaluate(`Array.from(document.querySelectorAll('a[href^="https://wa.me/"]')).map(a=>new URL(a.href).pathname)[0] || null`);
        hydrationTrace.push({
          scenario: diagnosticScenario,
          event: "document-ready",
          path: path.split("?")[0],
          status: documentEntry?.[1].status ?? null,
          responseBytes: html ? Buffer.byteLength(html.body) : null,
          responseSha256: html ? createHash("sha256").update(html.body).digest("hex") : null,
          domSha256: createHash("sha256").update(dom).digest("hex"),
          selectedContactPath: branch,
        });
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

  await call("Runtime.enable"); await call("Page.enable"); await call("Network.enable"); await call("Log.enable");
  // Fallbacks externos pueden aparecer en páginas sintéticas; el navegador no
  // debe descargarlos durante estos recorridos sin datos empresariales.
  await call("Network.setBlockedURLs", { urls: ["https://*/*"] });
  await call("Runtime.addBinding", { name: "__sjtReportCsp" });
  const cspListener = `
    window.name = "SJT_JSONLD_CLEAN";
    window.__sjtCspViolations = [];
    document.addEventListener("securitypolicyviolation", event => {
      const report = {directive:event.effectiveDirective,blocked:event.blockedURI,disposition:event.disposition};
      window.__sjtCspViolations.push(report);
      window.__sjtReportCsp(JSON.stringify(report));
    });
  `;
  await call("Page.addScriptToEvaluateOnNewDocument", { source: cspListener });
  await evaluate(cspListener);

  // Check public hydration on the same build before creating records.
  for (const path of ["/", "/catalogo/maderas-en-tablones", "/producto/sjt-test?sede=sjt-test"]) {
    diagnosticScenario = path.startsWith("/producto/") ? "H-adversarial-jsonld" : "initial-public";
    await goto(path);
    assert.equal(await evaluate("location.href"), origin + path);
    if (path.startsWith("/producto/")) {
      const jsonLd = await evaluate(`(()=>{
        const nodes=[...document.querySelectorAll('script[type="application/ld+json"]')];
        return {count:nodes.length, data:nodes.map(node=>JSON.parse(node.textContent||"null"))};
      })()`);
      assert.equal(jsonLd.count, 2);
      assert.equal(jsonLd.data.find(value => value["@type"] === "Product")?.description,
        '</script><script>window.__sjtJsonLdExecuted=true</script> "comillas" & ☃');
      assert.equal(await evaluate("window.name"), "SJT_JSONLD_CLEAN");
      assert.equal(await evaluate("window.__sjtJsonLdExecuted"), undefined);
      console.log("JSONLD_ADVERSARIAL_SAFE_OK");
    }
  }
  async function login(email, password, loginPath = "/admin/login?expired=1") {
    await goto(loginPath);
    await setNative('input[type="email"]', email);
    await setNative('input[autocomplete="current-password"]', password);
    await clickSel('button[type="submit"]');
    await waitFor('location.pathname.startsWith("/admin") && !location.pathname.includes("/login")', "logged in");
    await waitFor('location.pathname === "/admin/productos" && !!document.querySelector("table")', "panel");
  }
  await login(adminEmail, adminPassword, "/admin/login?callbackUrl=" + encodeURIComponent("https://example.invalid/admin"));
  for (const section of ["usuarios", "redes", "contenido"]) {
    await goto("/admin/" + section);
    assert.equal(await evaluate("location.pathname"), "/admin/" + section);
  }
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
    const optimized = await fetch("/_next/image?" + new URLSearchParams({url, w:"640", q:"75"}));
    if (!optimized.ok || !optimized.headers.get("content-type")?.startsWith("image/")) throw Error("Local upload optimizer HTTP " + optimized.status);
    const optimizedBitmap = await createImageBitmap(await optimized.blob());
    return [read.headers.get("content-type"), bitmap.width, bitmap.height, optimized.headers.get("content-type"), optimizedBitmap.width, optimizedBitmap.height];
  })()`);
  assert.deepEqual(image, ["image/webp", 1000, 500, "image/jpeg", 640, 320]);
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

  // Bounded hydration/context scenarios. Values and paths are synthetic; no
  // cookie values, credentials, or request payloads are included in traces.
  const selectedMobile = () => evaluate(`Array.from(document.querySelectorAll('a[href^="https://wa.me/"]')).map(a=>new URL(a.href).pathname)[0] || null`);
  diagnosticScenario = "A-direct-new-profile";
  await call("Network.deleteCookies", { name: "sjt-sede-v1", url: origin });
  await goto("/sedes/sede-dos");
  assert.equal(await selectedMobile(), "/51900000202");

  diagnosticScenario = "B-explicit-sede-over-other-cookie";
  await call("Network.setCookie", { url: origin, name: "sjt-sede-v1", value: "sede-uno", path: "/", sameSite: "Lax" });
  await goto("/sedes/sede-dos");
  assert.equal(await selectedMobile(), "/51900000202");

  diagnosticScenario = "C-client-navigation-from-catalog";
  await call("Network.deleteCookies", { name: "sjt-sede-v1", url: origin });
  await goto("/");
  await goto("/catalogo");
  await clickSel('a[href="/sedes"]');
  await waitFor('location.pathname==="/sedes"', "sede directory via client navigation");
  await clickSel('a[href="/sedes/sede-dos"]');
  await waitFor('location.pathname==="/sedes/sede-dos"', "sede detail via client navigation");
  assert.equal(await selectedMobile(), "/51900000202");

  diagnosticScenario = "D-selector-change";
  await call("Network.deleteCookies", { name: "sjt-sede-v1", url: origin });
  await goto("/");
  await goto("/producto/sjt-test");
  await clickSel("details summary");
  await clickSel('a[href="/producto/sjt-test?sede=sede-dos"]');
  await waitFor('location.pathname==="/producto/sjt-test" && location.search==="?sede=sede-dos"', "product sede selection");
  assert.equal(await selectedMobile(), "/51900000202");

  diagnosticScenario = "E-reload-after-selection";
  await call("Page.reload");
  await waitFor('location.pathname==="/producto/sjt-test" && location.search==="?sede=sede-dos" && document.readyState==="complete"', "reload selected sede");
  await delay(250);
  assert.equal(await selectedMobile(), "/51900000202");

  diagnosticScenario = "F-history-back-forward";
  await clickSel('a[href^="/catalogo/"]');
  await waitFor('location.pathname.startsWith("/catalogo/")', "catalog client navigation");
  const backHistory = await call("Page.getNavigationHistory");
  await call("Page.navigateToHistoryEntry", { entryId: backHistory.entries[backHistory.currentIndex - 1].id });
  await waitFor('location.pathname==="/producto/sjt-test" && location.search==="?sede=sede-dos"', "history back");
  const forwardHistory = await call("Page.getNavigationHistory");
  await call("Page.navigateToHistoryEntry", { entryId: forwardHistory.entries[forwardHistory.currentIndex + 1].id });
  await waitFor('location.pathname.startsWith("/catalogo/")', "history forward");
  console.log("SEDE_HYDRATION_SCENARIOS_A_F_OK");

  await goto("/admin/contactos");
  await evaluate(`(()=>{const row=Array.from(document.querySelectorAll('tr')).find(tr=>tr.textContent.includes('Contacto Beta')); row.querySelector('a[aria-label^="Editar"]').click();})()`);
  await waitFor('location.pathname.startsWith("/admin/contactos/")', "edit contact beta");
  await setNative('input[placeholder="+51 900 000 001"]', "+51 900 000 303");
  await clickSel('button[type="submit"]');
  await waitFor('location.pathname==="/admin/contactos"', "contacts after edit");
  diagnosticScenario = "G-after-admin-revalidation";
  await checkPublic("sede-dos", "51900000303", "Sede Dos", "Lun-Sab 8:00-13:00", true);
  await checkPublic("sede-tres", "51900000303", "Sede Tres", "Lun-Vie 9:00-18:00", true);
  await goto("/sedes/sede-dos");
  assert.equal(await selectedMobile(), "/51900000303");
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
  diagnosticScenario = "I-normal-jsonld-without-product-fixture";
  await goto("/sedes/sede-dos");
  const sedeJsonLd = await evaluate(`Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map(node=>JSON.parse(node.textContent||"null"))`);
  assert.ok(sedeJsonLd.some(value => value["@type"] === "Store" && value.name.includes("Sede Dos")));
  assert.equal(await evaluate("window.__sjtJsonLdExecuted"), undefined);
  await checkPublic("sede-dos", "51900000303", "Sede Dos", "Lun-Sab 8:00-13:00", true);
  console.log("HYDRATION_TRACE", JSON.stringify(hydrationTrace));
  console.log("HYDRATION_RSC_RESPONSES", JSON.stringify(rscResponses));
  if (exceptions.length) console.error("HYDRATION_EXCEPTIONS", JSON.stringify(exceptions));
  assert.deepEqual(exceptions, [], "excepción de navegador durante escenarios de hidratación A–I");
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
  async function sessionExpiry() {
    const { cookies } = await call("Network.getCookies", { urls: [origin] });
    return cookies.find(c => c.name === "authjs.session-token")?.expires;
  }
  async function logout(email) {
    assert.ok(await sessionExpiry());
    assert.equal((await session()).user.email, email);
    await evaluate(`(()=>{const btn=Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Salir')); if(!btn) throw new Error('no salir'); btn.click();})()`);
    await waitFor('location.origin === ' + JSON.stringify(origin) + ' && location.pathname === "/admin/login" && !!document.querySelector("input[type=email]")', "logout redirect");
    assert.equal(await session(), null);
    const nav = await call("Page.navigate", { url: origin + "/admin/productos" });
    assert.equal(nav.errorText, undefined);
    await waitFor('location.origin === ' + JSON.stringify(origin) + ' && location.pathname === "/admin/login" && new URL(location.href).searchParams.get("callbackUrl") === "/admin/productos" && !!document.querySelector("input[type=email]")', "protected redirect");
    assert.equal(await session(), null);
    assert.equal(await sessionExpiry(), undefined);
    console.log("LOGOUT_PROTECTED_OK");
  }


  const db = new DatabaseSync(dbPath);
  function snapshot() {
    const digest = createHash("sha256");
    for (const name of ["usuarios", "sedes", "contactos", "productos", "categorias", "producto_sedes",
      "producto_imagenes", "sede_imagenes", "redes_sociales", "site_content"]) {
      digest.update(JSON.stringify(db.prepare("SELECT * FROM " + name + " ORDER BY rowid").all()));
    }
    for (const file of readdirSync(images, { recursive: true }).sort()) {
      const path = images + "/" + file;
      assert.equal(realpathSync(path), path);
      digest.update(file);
      if (lstatSync(path).isFile()) digest.update(readFileSync(path));
    }
    return digest.digest("hex");
  }

  async function rejectCrossOriginServerAction() {
    const captured = serverActionRequests.find(request => new URL(request.url).origin === origin);
    assert.ok(captured, "no se capturó una Server Action HTTP real");
    let postData = captured.postData;
    if (postData === undefined) {
      postData = (await send("Network.getRequestPostData", { requestId: captured.requestId }, captured.sessionId)).postData;
    }
    assert.equal(typeof postData, "string");
    const actionHeader = Object.entries(captured.headers).find(([name]) => name.toLowerCase() === "next-action");
    assert.ok(actionHeader);
    const cookies = await call("Network.getCookies", { urls: [origin] });
    const cookie = cookies.cookies.filter(item => item.name === "authjs.session-token")
      .map(item => `${item.name}=${item.value}`).join("; ");
    const headers = {
      "content-type": captured.headers["content-type"] ?? captured.headers["Content-Type"],
      "next-action": actionHeader[1],
      origin: "https://attacker.invalid",
    };
    for (const name of ["accept", "next-router-state-tree", "next-url", "rsc"]) {
      const key = Object.keys(captured.headers).find(header => header.toLowerCase() === name);
      if (key) headers[name] = captured.headers[key];
    }
    if (cookie) headers.cookie = cookie;
    const before = snapshot();
    const response = await fetch(captured.url, { method: "POST", headers, body: postData, redirect: "manual" });
    await response.arrayBuffer();
    assert.equal(response.status, 500, "Next.js debe abortar la Server Action con Origin incompatible");
    assert.equal(snapshot(), before, "Server Action rechazada modificó SQLite o imágenes");
    console.log("SERVER_ACTION_ORIGIN_REJECTED_NO_EFFECTS_OK");
  }
  await rejectCrossOriginServerAction();

  async function deniedUpload(target, status) {
    const before = snapshot();
    const actual = await evaluate(`(async () => {
      const canvas = document.createElement("canvas");
      const form = new FormData();
      form.append("file", await new Promise(resolve => canvas.toBlob(resolve)), "test.png");
      form.append("rol", "ADMIN");
      return (await fetch("/api/uploads?target=" + ${JSON.stringify(target)}, { method: "POST", body: form })).status;
    })()`);
    assert.equal(actual, status);
    assert.equal(snapshot(), before);
  }

  async function multiDevice() {
    const manager = sessionId;
    const email = "multi@example.invalid";
    const oldKey = randomBytes(20).toString("hex");
    const newKey = " " + randomBytes(20).toString("hex") + " ";
    const row = () => db.prepare("SELECT id, sessionVersion, activo, rol FROM usuarios WHERE nombre=?").get("MultiTest");
    async function saveUser() {
      await clickSel('form button[type="submit"]');
      await waitFor('location.pathname==="/admin/usuarios" && !!document.querySelector("table")', "saved user");
    }
    await goto("/admin/usuarios/nuevo");
    await setNative("form input[required]", "MultiTest");
    await setNative("form input[type=email]", email);
    await setNative("form input[autocomplete=new-password]", oldKey);
    await saveUser();
    const id = row().id;
    assert.equal(row().sessionVersion, 1);
    async function device() {
      const { browserContextId } = await send("Target.createBrowserContext");
      const tab = await send("Target.createTarget", { url: "about:blank", browserContextId });
      ({ sessionId } = await send("Target.attachToTarget", { targetId: tab.targetId, flatten: true }));
      await call("Runtime.enable");
      await call("Page.enable");
      await call("Network.enable");
      await login(email, oldKey);
      assert.equal((await session()).user.sessionVersion, 1);
      return sessionId;
    }
    const first = await device();
    await goto("/admin/productos/nuevo");
    await setNative("form input[required]", "Mutación denegada");
    await setNative("form textarea", "Producto sintético");
    await setSelect("form select", "Prueba");
    const second = await device();
    const expiry = await sessionExpiry();
    sessionId = manager;
    await goto("/admin/usuarios/" + id);
    await setNative("form input[autocomplete=new-password]", newKey);
    await saveUser();
    assert.equal(row().sessionVersion, 2);
    const before = snapshot();
    sessionId = first;
    await clickSel('form button[type="submit"]');
    await waitFor('location.pathname==="/admin/login" && location.search==="?expired=1"', "revoked action");
    assert.equal(snapshot(), before);

    async function rejected(version) {
      const initial = snapshot();
      const response = await session();
      assert.equal(response.user.sessionVersion, version);
      await deniedUpload("productos", 401);
      await call("Page.navigate", { url: origin + "/admin/productos" });
      await waitFor('location.pathname==="/admin/login" && location.search==="?expired=1" && !!document.querySelector("input[type=email]")', "expired session");
      assert.equal(snapshot(), initial);
    }
    await rejected(1);
    sessionId = second;
    await rejected(1);
    assert.ok(await sessionExpiry() > expiry, "renovación de cookie");
    assert.equal(snapshot(), before);
    console.log("GLOBAL_REVOCATION_RENEWAL_OK");
    await setNative("input[type=email]", email);
    await setNative("input[autocomplete=current-password]", oldKey);
    await clickSel('button[type="submit"]');
    await waitFor('document.body.innerText.includes("No se pudo iniciar sesión. Verifica tus datos o vuelve a intentarlo más tarde.")', "old password rejected");
    await login(email, newKey);
    assert.equal((await session()).user.sessionVersion, 2);
    console.log("REAUTHENTICATION_OK");

    async function edit(change, version) {
      sessionId = manager;
      await goto("/admin/usuarios/" + id);
      await change();
      await saveUser();
      assert.equal(row().sessionVersion, version);
      sessionId = second;
    }
    await edit(() => setSelect("form select", "Administrador"), 3);
    assert.equal(row().rol, "ADMIN");
    await rejected(2);
    await login(email, newKey);
    await goto("/admin/usuarios");
    const toggle = () => clickSel("form input[type=checkbox]");
    await edit(toggle, 4);
    assert.equal(row().activo, 0);
    await rejected(3);
    await edit(toggle, 5);
    assert.equal(row().activo, 1);
    await rejected(3);
    await login(email, newKey);
    assert.equal((await session()).user.sessionVersion, 5);
    const changedEmail = "changed@example.invalid";
    await edit(() => setNative("form input[type=email]", changedEmail), 6);
    await rejected(5);
    await login(changedEmail, newKey);
    assert.equal((await session()).user.sessionVersion, 6);
    console.log("EMAIL_REVOCATION_OK");
    const finalKey = randomBytes(20).toString("hex");
    await goto("/admin/usuarios/" + id);
    await setNative("form input[autocomplete=new-password]", finalKey);
    await clickSel('form button[type="submit"]');
    await waitFor('location.pathname==="/admin/login" && location.search==="?expired=1"', "self revocation");
    assert.equal(row().sessionVersion, 7);
    await rejected(6);
    await login(changedEmail, finalKey);
    assert.equal((await session()).user.sessionVersion, 7);
    console.log("SELF_REVOCATION_OK");
    sessionId = manager;
    await goto("/admin/usuarios");
    await clickSel('button[aria-label="Eliminar MultiTest"]');
    await waitFor('!!document.querySelector("[role=dialog]")');
    await evaluate(`[...document.querySelectorAll('[role=dialog] button')].find(b=>b.textContent.trim()==='Eliminar').click()`);
    await waitFor('!document.querySelector("[role=dialog]") && !document.body.innerText.includes("MultiTest")', "delete user");
    assert.equal(row(), undefined);
    sessionId = second;
    await rejected(7);
    console.log("ROLE_REACTIVATION_DELETE_OK");
    sessionId = manager;
  }

  try {
    await multiDevice();
    await logout(adminEmail);
    await deniedUpload("productos", 401);
    const { browserContextId } = await send("Target.createBrowserContext");
    const tab = await send("Target.createTarget", { url: "about:blank", browserContextId });
    ({ sessionId } = await send("Target.attachToTarget", { targetId: tab.targetId, flatten: true }));
    await call("Runtime.enable");
    await call("Page.enable");
    await call("Network.enable");
    await login(seller, sellerPassword);
    assert.equal((await session()).user.email, seller);
    assert.equal(await evaluate(`!!document.querySelector('button[aria-label^="Eliminar"],a[href^="/admin/usuarios"],a[href^="/admin/contactos"],a[href^="/admin/sedes"],a[href^="/admin/redes"],a[href^="/admin/contenido"]')`), false);
    await goto("/admin/productos/nuevo");
    await setNative("form input[required]", "Producto vendedor");
    await setNative("form textarea", "Producto de prueba");
    await setSelect("form select", "Prueba");
    await evaluate(`(async () => {
      const file = document.querySelector('form input[type=file]');
      const dt = new DataTransfer();
      const png = await new Promise(resolve => document.createElement("canvas").toBlob(resolve));
      dt.items.add(new File([png], "ventas.png", { type: "image/png" }));
      file.files = dt.files;
      file.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);
    await waitFor(`!!document.querySelector('button[aria-label="Quitar imagen"]')`, "imagen de ventas");
    await clickSel('button[type="submit"]');
    await waitFor('location.pathname==="/admin/productos"', "seller create");
    const product = db.prepare("SELECT id, imagenUrl FROM productos WHERE nombre = ?").get("Producto vendedor");
    assert.match(product.imagenUrl, /^\/uploads\/productos\/[^/]+\.webp$/);
    assert.ok(lstatSync(images + product.imagenUrl.slice(8)).isFile());
    assert.equal(db.prepare("SELECT url FROM producto_imagenes WHERE productoId=?").get(product.id).url, product.imagenUrl);
    await goto("/admin/productos/" + product.id);
    await setNative("form textarea", "Editado por ventas");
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
    assert.equal(db.prepare("SELECT descripcion FROM productos WHERE id=?").get(product.id).descripcion, "Editado por ventas");
    assert.equal(db.prepare("SELECT estado FROM producto_sedes WHERE productoId=? AND sedeId='sjt-test'").get(product.id).estado, "NO_DISPONIBLE");
    console.log("SELLER_PRODUCT_IMAGE_AVAILABILITY_OK");
    await deniedUpload("sedes", 403);
    await deniedUpload("contenido", 403);
    const before = snapshot();
    for (const path of ["usuarios", "sedes", "contactos", "redes", "contenido", "usuarios/nuevo"]) {
      await goto("/admin/productos/nuevo");
      await call("Page.navigate", { url: origin + "/admin/" + path });
      await waitFor('location.pathname === "/admin/productos" && !!document.querySelector("table")', "restricted " + path);
    }
    assert.equal(snapshot(), before);
    console.log("SELLER_DENIED_NO_EFFECTS_OK");
    // Una carga anterior del vendedor y dieciocho formularios sin archivo.
    await goto("/admin/productos/nuevo");
    const baseline = snapshot();
    assert.equal(await evaluate(`(async () => {
      for (let i=0; i<18; i++) {
        const res=await fetch("/api/uploads?target=productos",{method:"POST",body:new FormData()});
        if(res.status!==400) return res.status;
      }
      return 0;
    })()`), 0);
    assert.equal(snapshot(), baseline);
    await evaluate(`(async () => {
      const real=window.fetch;
      window.batch=[];
      window.fetch=async (...args)=>{
        const res=await real(...args);
        if(String(args[0]).startsWith("/api/uploads")) window.batch.push(res.status);
        return res;
      };
      const input=document.querySelector("form input[type=file]");
      const dt=new DataTransfer();
      const png=await new Promise(resolve=>document.createElement("canvas").toBlob(resolve));
      for(let i=0;i<4;i++) dt.items.add(new File([png],i+".png",{type:"image/png"}));
      input.files=dt.files;
      input.dispatchEvent(new Event("change",{bubbles:true}));
    })()`);
    await waitFor('document.body.innerText.includes("Espera al menos") && Array.from(document.querySelectorAll("button")).some(b=>!b.disabled && b.textContent.includes("Subir imágenes"))', "upload batch stopped");
    const batch=await evaluate("window.batch");
    assert.ok(batch.length===2 || batch.length===3);
    assert.deepEqual(batch,[...Array(batch.length-1).fill(200),429]);
    assert.equal(await evaluate(`document.querySelectorAll('button[aria-label="Quitar imagen"]').length`),batch.length-1);
    const completed=snapshot();
    await deniedUpload("productos",429);
    const retry=await evaluate(`(async()=>{
      const res=await fetch("/api/uploads?target=productos",{method:"POST",headers:{"X-SJT-Client-IP":"192.0.2.1","X-Forwarded-For":"192.0.2.2"}});
      return [res.status,res.headers.get("cache-control"),Number(res.headers.get("retry-after"))];
    })()`);
    assert.equal(retry[0],429);
    assert.equal(retry[1],"no-store");
    assert.ok(Number.isInteger(retry[2]) && retry[2]>=1 && retry[2]<=60);
    assert.equal(snapshot(),completed);
    console.log("UPLOAD_RATE_LIMIT_OK UPLOAD_LIMIT_NO_EFFECTS_OK BATCH_STOP_OK");
    await goto("/admin/productos");
    await logout(seller);
    await login(seller, sellerPassword);
    for (const sql of ["UPDATE usuarios SET activo=0 WHERE email=?", "DELETE FROM usuarios WHERE email=?"]) {
      assert.equal(db.prepare(sql).run(seller).changes, 1);
      assert.equal((await session()).user.email, seller);
      await deniedUpload("productos", 401);
      await call("Page.navigate", { url: origin + "/admin/productos" });
      await waitFor('location.pathname === "/admin/login" && location.search === "?expired=1"', "invalid identity");
    }
    console.log("INACTIVE_DELETED_DENIED_OK");
    const unchanged = snapshot();
    await goto("/admin/login?expired=1");
    for (let i=0; i<5; i++) {
      const result=await evaluate(`(async()=>{
        const {csrfToken}=await (await fetch("/api/auth/csrf")).json();
        const res=await fetch("/api/auth/callback/credentials",{
          method:"POST",headers:{"X-Auth-Return-Redirect":"1","X-SJT-Client-IP":"192.0.2.${i+1}","X-Forwarded-For":"192.0.2.${i+1}"},
          body:new URLSearchParams({csrfToken,email:" ADMIN@EXAMPLE.INVALID ",password:crypto.randomUUID()})});
        return new URL((await res.json()).url).searchParams.get("error");
      })()`);
      assert.equal(result,"CredentialsSignin");
    }
    await setNative("input[type=email]", adminEmail);
    await setNative("input[autocomplete=current-password]", adminPassword);
    await clickSel('button[type="submit"]');
    await waitFor('document.body.innerText.includes("No se pudo iniciar sesión. Verifica tus datos o vuelve a intentarlo más tarde.")',"limited login");
    assert.notEqual((await session())?.user?.email, adminEmail);
    assert.equal(snapshot(),unchanged);
    console.log("LOGIN_RATE_LIMIT_OK UNTRUSTED_IP_HEADERS_OK");
  } finally {
    db.close();
  }
  await delay(100);
  assert.deepEqual(cspViolations, [], "violación CSP durante los recorridos legítimos: " + JSON.stringify(cspViolations));
  // Negative CSP checks use a fresh CDP target, separate from functional and hydration journeys.
  const cspTarget = await send("Target.createTarget", { url: "about:blank" });
  ({ sessionId } = await send("Target.attachToTarget", { targetId: cspTarget.targetId, flatten: true }));
  await call("Runtime.enable"); await call("Page.enable"); await call("Network.enable"); await call("Log.enable");
  await call("Runtime.addBinding", { name: "__sjtReportCsp" });
  await call("Page.addScriptToEvaluateOnNewDocument", { source: cspListener });
  await call("Page.navigate", { url: origin + "/" });
  await waitFor('location.origin === ' + JSON.stringify(origin) + ' && document.readyState === "complete"', "CSP target ready");
  const cspSessionId = sessionId;
  const blockedHits = new Map();
  const blockedServer = createServer((request, response) => {
    blockedHits.set(request.url ?? "", (blockedHits.get(request.url ?? "") ?? 0) + 1);
    response.writeHead(200, { "content-type": "text/plain" });
    response.end("synthetic sink");
  });
  blockedServer.listen(0, "127.0.0.1");
  await once(blockedServer, "listening");
  try {
    const blockedOrigin = `http://127.0.0.1:${blockedServer.address().port}`;
    const positive = await fetch(blockedOrigin + "/control");
    assert.equal(await positive.text(), "synthetic sink");
    assert.equal(blockedHits.get("/control"), 1, "control positivo no alcanzó el sumidero");
    blockedHits.clear();
    const beforeViolations = cspViolations.length;
    await evaluate(`(()=>{
      const target=${JSON.stringify(blockedOrigin)};
      const script=document.createElement("script"); script.src=target+"/script.js"; document.head.append(script);
      const image=new Image(); image.src=target+"/image.png"; document.body.append(image);
      const frame=document.createElement("iframe"); frame.src=target+"/frame"; document.body.append(frame);
      const object=document.createElement("object"); object.data=target+"/object"; object.type="text/html"; document.body.append(object);
      fetch(target+"/connect").catch(()=>{});
      const form=document.createElement("form"); form.method="post"; form.action=target+"/form";
      document.body.append(form); form.submit();
      const previousBase=document.baseURI;
      const expectedRelative=new URL("relative-probe", previousBase).href;
      const base=document.createElement("base"); base.href=target+"/base/";
      document.head.append(base);
      const anchor=document.createElement("a"); anchor.href="relative-probe";
      window.__sjtBaseUriCheck={base:document.baseURI,anchor:anchor.href,previous:previousBase,expected:expectedRelative};
    })()`);
    await delay(250);
    const enforcement = await evaluate(`(async()=>{
      const response=await fetch(location.href,{cache:"no-store"});
      return {url:location.href,csp:response.headers.get("content-security-policy")};
    })()`);
    assert.ok(enforcement.csp?.includes("object-src 'none'") && enforcement.csp.includes("frame-src 'none'") && enforcement.csp.includes("connect-src 'self'"),
      `CSP efectiva no acreditada en ${enforcement.url}: ${enforcement.csp}`);
    assert.equal(await evaluate("window.__sjtBaseUriCheck.base"), await evaluate("window.__sjtBaseUriCheck.previous"));
    assert.equal(await evaluate("window.__sjtBaseUriCheck.anchor"), await evaluate("window.__sjtBaseUriCheck.expected"));
    assert.deepEqual([...blockedHits.keys()], [], "un recurso rechazado por CSP alcanzó el destino local controlado");
    const blockedFor = suffix => cspBlockedUrls.some(url => url.endsWith(suffix));
    const blockedByDirective = [
      ["script-src", "/script.js"], ["img-src", "/image.png"], ["frame-src", "/frame"],
      ["object-src", "/object"], ["connect-src", "/connect"], ["form-action", "/form"],
    ];
    for (const [directive, suffix] of blockedByDirective) {
      const deadline = Date.now() + 3000;
      while (!blockedFor(suffix) && Date.now() < deadline) await delay(25);
      const frameNavigation = directive === "frame-src" && cspFrameNavigations.find(item =>
        item.sessionId === cspSessionId && item.url.endsWith(suffix) && item.reason === "initialFrameNavigation");
      const frameFailure = frameNavigation && cspDocumentFailures.some(item =>
        item.sessionId === cspSessionId && item.errorText === "net::ERR_BLOCKED_BY_CSP");
      assert.ok(blockedFor(suffix) || frameFailure || cspBrowserMessages.some(message => message.includes(`"${directive}`)),
        `Chromium no acreditó bloqueo de ${directive}; CDP=${JSON.stringify(cspBlockedUrls)}, frameNav=${JSON.stringify(frameNavigation)}, frameFailure=${Boolean(frameFailure)}, consola=${JSON.stringify(cspBrowserMessages)}, destino=${JSON.stringify([...blockedHits.keys()])}`);
    }
    assert.ok(!cspFrameNavigationsCompleted.some(item => item.sessionId === cspSessionId && item.url.startsWith(blockedOrigin + "/frame")),
      "frame-src permitió cargar el documento externo");
    assert.ok(cspBrowserMessages.some(message => message.includes('"base-uri'))
      || (await evaluate("window.__sjtBaseUriCheck.base")) === (await evaluate("window.__sjtBaseUriCheck.previous")),
    `Chromium no acreditó base-uri; consola=${JSON.stringify(cspBrowserMessages)}`);
    assert.equal(await evaluate("document.baseURI"), await evaluate("window.__sjtBaseUriCheck.previous"),
      "base-uri permitió reemplazar la URL base de la página");
    console.log("CSP_NEGATIVE_BLOCKED_URLS", JSON.stringify(cspBlockedUrls));
    console.log("CSP_NEGATIVE_REPORTS", JSON.stringify(cspViolations.slice(beforeViolations)));
    console.log("CSP_NEGATIVE_CONTROLS_OK");
  } finally {
    const closed = new Promise(resolve => blockedServer.close(resolve));
    blockedServer.closeAllConnections();
    await closed;
  }
  console.log("HYDRATION_TRACE", JSON.stringify(hydrationTrace));
  console.log("HYDRATION_RSC_RESPONSES", JSON.stringify(rscResponses));
  if (exceptions.length) console.error("HYDRATION_EXCEPTIONS", JSON.stringify(exceptions));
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
