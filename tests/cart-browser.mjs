// Optional local Chromium check using the native DevTools pipe. No external navigation.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const origin = process.env.AUTH_URL;
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const enabled = process.env.QUOTATIONS_ENABLED === "true";
const browser = spawn(process.argv[2], [
  "--headless", "--disable-background-networking", "--disable-gpu", "--remote-debugging-pipe",
  "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
  "--user-data-dir=" + process.env.TMPDIR + "/browser", "about:blank",
], { stdio: ["ignore", "ignore", "inherit", "pipe", "pipe"] });
const exceptions = [];
const pending = new Map();
let seq = 0;
let buffer = "";
browser.stdio[4].setEncoding("utf8").on("data", data => {
  const messages = (buffer + data).split("\0");
  buffer = messages.pop();
  for (const message of messages) {
    const { id, result, error, method, params } = JSON.parse(message);
    if (method === "Runtime.exceptionThrown") {
      exceptions.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    }
    pending.get(id)?.(result, error);
    pending.delete(id);
  }
});
function send(method, params = {}, sessionId) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(method)), 10000);
    pending.set(id, (result, error) => {
      clearTimeout(timeout);
      if (error) reject(new Error(error.message));
      else resolve(result);
    });
    browser.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + "\0");
  });
}

try {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const call = (method, params) => send(method, params, sessionId);
  const evaluate = async expression => {
    const { result, exceptionDetails } = await call("Runtime.evaluate", { expression, returnByValue: true });
    assert.ok(!exceptionDetails, exceptionDetails?.text);
    return result.value;
  };
  const waitFor = async expression => {
    for (let n = 0; n < 60; n++) {
      await delay(100);
      if (await evaluate(expression)) return;
    }
    throw new Error(expression);
  };
  await call("Runtime.enable");
  await call("Page.enable");
  await call("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  const saved = JSON.stringify({ state: { items: [
    { productoId: "old", productoNombre: "Anterior", cantidad: 2 },
  ] }, version: 0 });
  await call("Page.addScriptToEvaluateOnNewDocument", { source: `
    const key = "maderera-sjt-cart";
    localStorage.setItem(key, ${JSON.stringify(saved)});
    window.cartOps = [];
    for (const op of ["getItem","setItem","removeItem","clear"]) {
      const original = Storage.prototype[op];
      Storage.prototype[op] = function(...args) {
        if (args[0] === key || op === "clear") window.cartOps.push(op);
        return original.apply(this,args);
      };
    }
  ` });
  const cart = 'document.querySelector(\'[aria-label="Ver carrito de cotización"]\')';
  const add = 'document.querySelector(\'[aria-label="Cotizar producto disponible"]\')';
  for (const path of ["/", "/catalogo/maderas-en-tablones", "/producto/sjt-test?sede=sjt-test"]) {
    await call("Page.navigate", { url: origin + path });
    await waitFor(`location.href === "${origin + path}" && document.readyState === "complete"`);
    await waitFor(`document.querySelector('[aria-label="Abrir menú"]')?.click() || document.querySelector('[aria-label="Cerrar menú"]') !== null`);
    await delay(250);
    if (enabled) {
      await waitFor(`${cart}?.innerText.includes("2") && Boolean(${add})`);
      await evaluate(`${add}.click()`);
      await waitFor(`${cart}.innerText.includes("3")`);
      await evaluate(`${cart}.click()`);
      await waitFor('document.body.innerText.toLowerCase().includes("anterior") && document.body.innerText.toLowerCase().includes("ticket de corte")');
    } else {
      assert.equal(await evaluate(`Boolean(${cart} || ${add})`), false);
      await evaluate('document.querySelector("main summary")?.click()');
      await waitFor('Array.from(document.querySelectorAll("main a")).some(a => a.href.startsWith("https://wa.me/51900000001?") && a.getClientRects().length)');
      assert.deepEqual(await evaluate("window.cartOps"), []);
      assert.equal(await evaluate('localStorage["maderera-sjt-cart"]'), saved);
    }
    assert.deepEqual(exceptions, []);
    console.log("Chromium OK", path, enabled);
  }
} finally {
  browser.kill();
}
