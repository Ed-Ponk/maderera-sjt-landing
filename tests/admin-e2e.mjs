// Authenticated admin E2E using DevTools pipe (local Chromium only).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { createServer } from "node:http";
import { once } from "node:events";

import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync, readdirSync, realpathSync, lstatSync, mkdirSync, writeFileSync } from "node:fs";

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
const captureDir = process.env.SJT_CAPTURE_DIR;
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

  const sitemapResponse = await fetch(origin + "/sitemap.xml");
  assert.equal(sitemapResponse.status, 200);
  const sitemapXml = await sitemapResponse.text();
  console.log("F522_SITEMAP_HTTP_OBSERVATION", JSON.stringify({
    phase: "initial", status: sitemapResponse.status,
    cacheControl: sitemapResponse.headers.get("cache-control"),
    age: sitemapResponse.headers.get("age"),
    xCache: sitemapResponse.headers.get("x-cache"),
  }));
  const sitemapUrls = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  assert.ok(sitemapUrls.length > 0);
  assert.equal(new Set(sitemapUrls).size, sitemapUrls.length, "sitemap sin URLs duplicadas");
  assert.ok(sitemapUrls.includes(origin + "/"));
  assert.ok(sitemapUrls.includes(origin + "/nosotros"));
  assert.ok(sitemapUrls.includes(origin + "/sedes"));
  assert.ok(sitemapUrls.includes(origin + "/sedes/sjt-test"));
  assert.ok(!sitemapUrls.includes(origin + "/sedes/futura"));
  assert.ok(!sitemapUrls.includes(origin + "/sedes/oculta"));
  assert.ok(sitemapUrls.includes(origin + "/catalogo/maderas-en-tablones"));
  assert.ok(sitemapUrls.includes(origin + "/producto/sjt-test"));
  assert.ok(!sitemapUrls.includes(origin + "/catalogo"), "índice que redirige excluido del sitemap");
  assert.ok(!sitemapXml.includes("<lastmod>"), "sitemap omite fechas de modificación no fiables");
  const shareImageResponse = await fetch(origin + "/images/maderera-san-judas-og.png");
  assert.equal(shareImageResponse.status, 200);
  assert.match(shareImageResponse.headers.get("content-type") ?? "", /^image\/png/);
  const shareImage = Buffer.from(await shareImageResponse.arrayBuffer());
  assert.deepEqual([...shareImage.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.deepEqual([shareImage.readUInt32BE(16), shareImage.readUInt32BE(20)], [1200, 630]);
  const sedeIndexResponse = await fetch(origin + "/sedes", { redirect: "manual" });
  assert.equal(sedeIndexResponse.status, 200, "el índice de sedes es estable para rastreadores sin cookies");
  const catalogIndexResponse = await fetch(origin + "/catalogo", { redirect: "manual" });
  assert.equal(catalogIndexResponse.status, 307, "el índice de catálogo conserva la redirección comercial");
  assert.equal(new URL(catalogIndexResponse.headers.get("location"), origin).pathname, "/catalogo/maderas-en-tablones");

  const robotsResponse = await fetch(origin + "/robots.txt");
  assert.equal(robotsResponse.status, 200);
  const robotsText = await robotsResponse.text();
  assert.match(robotsText, /Disallow: \/admin/);
  assert.match(robotsText, /Disallow: \/api/);
  assert.match(robotsText, /Allow: \/uploads\//);
  assert.doesNotMatch(robotsText, /Disallow: \/uploads(?:\s|$)/);
  assert.ok(robotsText.includes("Sitemap: " + origin + "/sitemap.xml"));
  assert.equal(sitemapUrls.filter(url => url === origin + "/sedes/futura").length, 0);
  console.log("F522_SITEMAP_INITIAL_POLICY_OK");

  async function assertSeoMetadata(path, expected) {
    await goto(path);
    await waitFor(`!!document.querySelector('link[rel="canonical"]')`, "canonical " + path);
    const meta = await evaluate(`(()=>({
      title:document.title,
      description:document.querySelector('meta[name="description"]')?.content ?? null,
      canonical:document.querySelector('link[rel="canonical"]')?.href ?? null,
      robots:document.querySelector('meta[name="robots"]')?.content ?? null,
      ogTitle:document.querySelector('meta[property="og:title"]')?.content ?? null,
      ogDescription:document.querySelector('meta[property="og:description"]')?.content ?? null,
      ogUrl:document.querySelector('meta[property="og:url"]')?.content ?? null,
      ogImage:document.querySelector('meta[property="og:image"]')?.content ?? null,
      twitterCard:document.querySelector('meta[name="twitter:card"]')?.content ?? null
    }))()`);
    assert.equal(meta.title, expected.title, path + " title");
    assert.ok(meta.description && meta.description.length > 0, path + " description");
    const expectedUrl = new URL(expected.canonical, origin).href;
    assert.equal(new URL(meta.canonical).href, expectedUrl, path + " canonical");
    assert.equal(new URL(meta.ogUrl).href, expectedUrl, path + " Open Graph URL");
    assert.equal(meta.ogTitle, expected.title, path + " Open Graph title");
    assert.equal(meta.ogDescription, meta.description, path + " Open Graph description");
    assert.equal(meta.twitterCard, "summary_large_image", path + " Twitter card");
    assert.equal(meta.ogImage, origin + (expected.image || "/images/maderera-san-judas-og.png"), path + " Open Graph image");
    assert.equal(meta.robots?.includes("noindex") ?? false, expected.noindex ?? false, path + " robots");
    return meta;
  }

  async function currentJsonLd() {
    return evaluate(`Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map(node=>JSON.parse(node.textContent||"null"))`);
  }

  const hostileHostResponse = await fetch(origin + "/nosotros", {
    headers: { Host: "attacker.invalid", "X-Forwarded-Host": "attacker.invalid" },
  });
  assert.equal(hostileHostResponse.status, 200);
  const hostileHostHtml = await hostileHostResponse.text();
  assert.ok(hostileHostHtml.includes(`<link rel="canonical" href="${origin}/nosotros"`));
  assert.equal(hostileHostHtml.includes("attacker.invalid"), false);

  await assertSeoMetadata("/", {
    title: "Madera y triplay | Maderera San Judas Tadeo", canonical: "/",
  });
  await assertSeoMetadata("/nosotros", {
    title: "Nosotros | Maderera San Judas Tadeo", canonical: "/nosotros",
  });
  await assertSeoMetadata("/catalogo/maderas-en-tablones?madera=Pino", {
    title: "Prueba | Maderera San Judas Tadeo", canonical: "/catalogo/maderas-en-tablones?madera=Pino", noindex: true,
  });
  await assertSeoMetadata("/producto/relacionado?sede=beta", {
    title: "Relacionado | Maderera San Judas Tadeo", canonical: "/producto/relacionado",
  });
  await assertSeoMetadata("/producto/sjt-test?sede=beta", {
    title: "SJT sintético | Maderera San Judas Tadeo", canonical: "/producto/sjt-test",
    image: "/images/sjt-test-product.png",
  });
  await assertSeoMetadata("/sedes/sjt-test", {
    title: "Sede Sede sintética | Maderera San Judas Tadeo", canonical: "/sedes/sjt-test",
  });
  const initialStoreObjects = (await currentJsonLd()).filter(value => value["@type"] === "Store");
  assert.equal(initialStoreObjects.length, 1);
  const initialStore = initialStoreObjects[0];
  const initialOrganizationId = origin + "/#organization";
  assert.equal(initialStore["@id"], origin + "/sedes/sjt-test#store");
  assert.equal(initialStore.url, origin + "/sedes/sjt-test");
  assert.equal(initialStore.address, "Solo pruebas");
  assert.deepEqual(initialStore.parentOrganization, { "@id": initialOrganizationId });
  assert.equal(initialStore.url, await evaluate(`document.querySelector('link[rel="canonical"]')?.href`));
  assert.equal("telephone" in initialStore, false);
  assert.equal("openingHours" in initialStore, false);
  assert.equal("openingHoursSpecification" in initialStore, false);
  assert.equal("image" in initialStore, false);
  console.log("F523_STORE_OPERATIVE_POLICY_OK");
  console.log("F523_STORE_ORGANIZATION_RELATION_OK");
  console.log("F523_STORE_ADDRESS_POLICY_OK");
  console.log("F523_STORE_PHONE_HOURS_OMITTED_OK");

  async function readProductJsonLd(path) {
    await goto(path);
    const values = await currentJsonLd();
    const product = values.filter(value => value["@type"] === "Product");
    assert.equal(product.length, 1, `una entidad Product en ${path}`);
    return {
      product: product[0],
      breadcrumb: values.find(value => value["@type"] === "BreadcrumbList"),
      visible: await evaluate(`(()=>{
        const main=document.querySelector('main');
        const heading=main?.querySelector('h1');
        const category=[...main?.querySelectorAll('span')??[]].find(node=>node.textContent.trim()==="Prueba" || node.textContent.trim()==="Triplay sintético")?.textContent.trim() ?? null;
        const description=heading?.parentElement?.querySelector('p')?.textContent ?? null;
        const specs=[...main?.querySelectorAll('dl > div')??[]].map(row=>({name:row.querySelector('dt')?.textContent.trim(),value:row.querySelector('dd')?.textContent.trim()}));
        return {heading:heading?.textContent.trim() ?? null,category,description,specs,text:main?.innerText ?? '',canonical:document.querySelector('link[rel="canonical"]')?.href ?? null};
      })()`),
    };
  }

  const timberProductResult = await readProductJsonLd("/producto/sjt-test?sede=beta");
  const timberProduct = timberProductResult.product;
  assert.equal(timberProduct["@id"], origin + "/producto/sjt-test#product");
  assert.equal(timberProduct.url, origin + "/producto/sjt-test");
  assert.equal(timberProduct.url, timberProductResult.visible.canonical);
  assert.equal(timberProduct.name, timberProductResult.visible.heading);
  assert.equal(timberProduct.category, timberProductResult.visible.category);
  assert.equal(timberProduct.description, timberProductResult.visible.description);
  assert.equal(timberProduct.image, origin + "/images/sjt-test-product.png");
  assert.deepEqual(timberProduct.additionalProperty, [
    { "@type": "PropertyValue", name: "Especie", value: 'Cachimbo </script><script>window.__sjtSpeciesInjected=true</script> Ñandú' },
    { "@type": "PropertyValue", name: "Densidad", value: "0.68 g/cm³" },
    { "@type": "PropertyValue", name: "Humedad", value: "12%–15%" },
    { "@type": "PropertyValue", name: "Espesor", value: 50.8, unitCode: "MMT" },
    { "@type": "PropertyValue", name: "Ancho", value: 203.2, unitCode: "MMT" },
    { "@type": "PropertyValue", name: "Largo", value: 3048, unitCode: "MMT" },
  ]);
  assert.ok(timberProductResult.visible.specs.some(row => row.name === "Especie" && row.value.includes("Cachimbo")));
  assert.ok(timberProductResult.visible.text.includes("50.8 mm"));
  for (const field of ["brand", "manufacturer", "seller", "parentOrganization", "distributor", "sku", "mpn", "gtin", "offers", "availability", "aggregateRating", "review"]) {
    assert.equal(field in timberProduct, false, `Product no debe emitir ${field}`);
  }
  assert.deepEqual(timberProductResult.breadcrumb.itemListElement.map(item => [item.position, item.name, item.item]), [
    [1, "Inicio", origin + "/"],
    [2, "Prueba", origin + "/catalogo/maderas-en-tablones"],
    [3, "SJT sintético", origin + "/producto/sjt-test"],
  ]);
  assert.equal(await evaluate("window.__sjtJsonLdExecuted"), undefined);
  assert.equal(await evaluate("window.__sjtSpeciesInjected"), undefined);
  console.log("F523_PRODUCT_CANONICAL_ID_OK");
  console.log("F523_PRODUCT_BUSINESS_FIELDS_OMITTED_OK");
  console.log("F523_PRODUCT_VISIBLE_PROPERTIES_OK");
  console.log("F523_PRODUCT_BREADCRUMB_CONSISTENCY_OK");
  console.log("F523_PRODUCT_JSONLD_ADVERSARIAL_OK");

  const triplayResult = await readProductJsonLd("/producto/triplay-test?sede=sjt-test");
  assert.equal(triplayResult.product.name, "Triplay sintético");
  assert.equal(triplayResult.product.category, triplayResult.visible.category);
  assert.equal(triplayResult.product.description, triplayResult.visible.description);
  assert.equal("image" in triplayResult.product, false);
  assert.equal(triplayResult.product.additionalProperty.some(property => property.name === "Especie"), false);
  assert.deepEqual(triplayResult.product.additionalProperty, [
    { "@type": "PropertyValue", name: "Densidad", value: "0.55 g/cm³" },
    { "@type": "PropertyValue", name: "Humedad", value: "8%–12%" },
    { "@type": "PropertyValue", name: "Espesor", value: 18, unitCode: "MMT" },
    { "@type": "PropertyValue", name: "Ancho", value: 1220, unitCode: "MMT" },
    { "@type": "PropertyValue", name: "Largo", value: 2440, unitCode: "MMT" },
  ]);
  assert.ok(triplayResult.visible.text.includes("18 mm"));

  const emptyProductResult = await readProductJsonLd("/producto/vacio-test");
  assert.equal(emptyProductResult.product.name, "Producto sin descripción");
  assert.equal("description" in emptyProductResult.product, false);
  assert.equal("image" in emptyProductResult.product, false);
  assert.equal("additionalProperty" in emptyProductResult.product, false);

  const missingProductResponse = await fetch(origin + "/producto/no-existe-product-seo", { redirect: "manual" });
  assert.equal(missingProductResponse.status, 404);
  assert.equal((await missingProductResponse.text()).includes('"@type":"Product"'), false);
  console.log("F523_PRODUCT_NOT_FOUND_OK");

  const productIdentityByContext = [];
  await call("Network.deleteCookies", { name: "sjt-sede-v1", url: origin });
  for (const path of ["/producto/sjt-test", "/producto/sjt-test?sede=beta", "/producto/sjt-test?sede=missing"]) {
    const value = await readProductJsonLd(path);
    productIdentityByContext.push({ id: value.product["@id"], url: value.product.url, canonical: value.visible.canonical });
  }
  await call("Network.setCookie", { url: origin, name: "sjt-sede-v1", value: "beta", path: "/", sameSite: "Lax" });
  const cookieSelectedProduct = await readProductJsonLd("/producto/sjt-test");
  productIdentityByContext.push({ id: cookieSelectedProduct.product["@id"], url: cookieSelectedProduct.product.url, canonical: cookieSelectedProduct.visible.canonical });
  assert.deepEqual(productIdentityByContext, Array.from({ length: 4 }, () => ({
    id: origin + "/producto/sjt-test#product",
    url: origin + "/producto/sjt-test",
    canonical: origin + "/producto/sjt-test",
  })));
  await call("Network.deleteCookies", { name: "sjt-sede-v1", url: origin });
  console.log("F523_PRODUCT_BRANCH_INDEPENDENCE_OK");

  const productReflowMeasurements = [];
  for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1440, 900]]) {
    await call("Emulation.setDeviceMetricsOverride", {
      width, height, deviceScaleFactor: 1, mobile: width < 768, screenWidth: width, screenHeight: height,
    });
    await goto("/producto/sjt-test?sede=beta");
    await evaluate("document.fonts.ready.then(() => true)");
    const measurement = await evaluate(`(()=>({
      viewport:{innerWidth:window.innerWidth,clientWidth:document.documentElement.clientWidth,visualViewportWidth:window.visualViewport?.width ?? null,dpr:window.devicePixelRatio},
      document:{scrollWidth:document.documentElement.scrollWidth,bodyScrollWidth:document.body.scrollWidth},
      heading:document.querySelector('main h1')?.textContent.trim() ?? '',
      description:document.querySelector('main h1')?.parentElement?.querySelector('p')?.textContent ?? '',
      clipping:[...document.querySelectorAll('main h1,main h1 + p,main dd')].some(el=>el.scrollWidth>el.clientWidth && getComputedStyle(el).overflowX==='hidden')
    }))()`);
    assert.ok(Math.abs(measurement.viewport.innerWidth - width) <= 1, `viewport efectivo ${width}: ${JSON.stringify(measurement)}`);
    assert.ok(Math.abs(measurement.viewport.visualViewportWidth - measurement.viewport.clientWidth) <= 1,
      `visual viewport y clientWidth deben concordar en ${width}: ${JSON.stringify(measurement)}`);
    assert.equal(measurement.document.scrollWidth, measurement.viewport.clientWidth, `overflow en ${width}: ${JSON.stringify(measurement)}`);
    assert.equal(measurement.document.bodyScrollWidth, measurement.viewport.clientWidth, `body overflow en ${width}`);
    assert.equal(measurement.clipping, false, `texto recortado en ${width}`);
    assert.ok(measurement.description.includes("window.__sjtJsonLdExecuted"));
    productReflowMeasurements.push({ width, ...measurement });
  }
  console.log("F523_PRODUCT_RESPONSIVE_OK", JSON.stringify(productReflowMeasurements));
  await assertSeoMetadata("/sedes?sede=missing", {
    title: "Nuestras sedes | Maderera San Judas Tadeo", canonical: "/sedes",
  });
  const futureMeta = await assertSeoMetadata("/sedes/futura", {
    title: "Sede Futura (Próximamente) | Maderera San Judas Tadeo",
    canonical: "/sedes/futura", noindex: true,
  });
  assert.match(futureMeta.robots ?? "", /follow/);
  const upcomingJsonLd = await currentJsonLd();
  assert.equal(upcomingJsonLd.some(value => value["@type"] === "Store"), false);
  console.log("F523_STORE_UPCOMING_POLICY_OK");
  const inactiveResponse = await fetch(origin + "/sedes/oculta", { redirect: "manual" });
  assert.equal(inactiveResponse.status, 404);
  const missingResponse = await fetch(origin + "/sedes/no-existe-seo", { redirect: "manual" });
  assert.equal(missingResponse.status, 404);
  await goto("/sedes/oculta");
  assert.equal((await currentJsonLd()).some(value => value["@type"] === "Store"), false);
  console.log("F523_STORE_INACTIVE_POLICY_OK");
  await goto("/sedes/no-existe-seo");
  assert.equal((await currentJsonLd()).some(value => value["@type"] === "Store"), false);
  console.log("F523_STORE_NOT_FOUND_POLICY_OK");
  const adminLoginResponse = await fetch(origin + "/admin/login");
  assert.equal(adminLoginResponse.status, 200);
  assert.match(await adminLoginResponse.text(), /name="robots" content="noindex, nofollow"/);
  console.log("F522_SEO_METADATA_SITEMAP_ROBOTS_OK");

  const capture = async (name, path, width, height, fixtureState) => {
    if (!captureDir) return;
    mkdirSync(captureDir, { recursive: true, mode: 0o700 });
    await call("Emulation.setDeviceMetricsOverride", {
      width, height, deviceScaleFactor: 1, mobile: width < 768, screenWidth: width, screenHeight: height,
    });
    await goto(path);
    await evaluate("document.fonts.ready.then(() => true)");
    const { data } = await call("Page.captureScreenshot", { format: "png", fromSurface: true, captureBeyondViewport: false });
    const png = Buffer.from(data, "base64");
    const file = `${name}-${width}x${height}.png`;
    const output = captureDir + "/" + file;
    writeFileSync(output, png, { mode: 0o600 });
    const validPng = png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    assert.equal(validPng, true, `firma PNG inválida: ${file}`);
    const record = {
      file, route: path, mainHeading: await evaluate(`document.querySelector("main h1")?.textContent.trim() ?? ""`),
      viewport: { width, height }, dpr: 1, fixture: "SQLite sintética del smoke de Fase 5",
      brandAsset: "logo oficial versionado del repositorio; resto de datos sintéticos",
      session: "anónima para rutas públicas", branchContext: path.includes("sede=sjt-test") ? "sede sintética explícita" : "sin selección explícita",
      quotations: process.env.QUOTATIONS_ENABLED, photoCondition: fixtureState,
      bytes: png.length, pngDimensions: { width: png.readUInt32BE(16), height: png.readUInt32BE(20) },
      sha256: createHash("sha256").update(png).digest("hex"),
    };
    assert.deepEqual(record.pngDimensions, { width, height }, `dimensiones PNG inesperadas: ${file}`);
    captureManifest.push(record);
    writeFileSync(captureDir + "/manifest.json", JSON.stringify({ captures: captureManifest }, null, 2) + "\n", { mode: 0o600 });
  };
  const captureManifest = [];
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
  const contrastSnapshot = selectors => evaluate(`(()=>{
    const parse=value=>{const m=value.match(/rgba?\\(([^)]+)\\)/);if(!m)return null;const parts=m[1].split(/[ ,/]+/).filter(Boolean).map(Number);return parts.length>=3?{r:parts[0],g:parts[1],b:parts[2],a:parts.length>3?parts[3]:1}:null};
    const composite=(top,bottom)=>{const a=top.a+bottom.a*(1-top.a);if(!a)return {r:0,g:0,b:0,a:0};return {r:(top.r*top.a+bottom.r*bottom.a*(1-top.a))/a,g:(top.g*top.a+bottom.g*bottom.a*(1-top.a))/a,b:(top.b*top.a+bottom.b*bottom.a*(1-top.a))/a,a}};
    const luminance=color=>{const c=[color.r,color.g,color.b].map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*c[0]+.7152*c[1]+.0722*c[2]};
    return ${JSON.stringify(selectors)}.map(selector=>{const el=document.querySelector(selector);if(!el)return {selector,missing:true};const s=getComputedStyle(el);let bg={r:0,g:0,b:0,a:0},node=el,unknown=false,layers=[];for(let i=0;node&&i<20;i++,node=node.parentElement){const style=getComputedStyle(node);if(style.backgroundImage!=='none')unknown=true;const c=parse(style.backgroundColor);if(c&&c.a>0){bg=composite(c,bg);layers.push({tag:node.tagName,color:style.backgroundColor});if(bg.a>=.999)break}}const fg=parse(s.color);const size=parseFloat(s.fontSize),weight=Number.parseInt(s.fontWeight,10)||400;const large=size>=24||(size>=18.66&&weight>=700);let ratio=null;if(fg&&bg.a>=.999&&!unknown){const l1=luminance(fg),l2=luminance(bg);ratio=(Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05)}return {selector,text:(el.innerText||el.value||el.getAttribute('aria-label')||'').trim().slice(0,50),foreground:s.color,background:bg.a>=.999?('rgb('+Math.round(bg.r)+', '+Math.round(bg.g)+', '+Math.round(bg.b)+')'):null,backgroundLayers:layers,fontSize:s.fontSize,fontWeight:s.fontWeight,largeText:large,ratio:ratio===null?null:Number(ratio.toFixed(3)),threshold:large?3:4.5,backgroundUncertain:unknown,outline:getComputedStyle(el,':focus-visible').outline,outlineColor:getComputedStyle(el,':focus-visible').outlineColor}})
  })()`);
  const contrastRatio = (foreground, background) => {
    const parse = value => value.match(/rgba?\(([^)]+)\)/)?.[1].split(/[ ,/]+/).filter(Boolean).slice(0, 3).map(Number);
    const luminance = color => color.map(value => { value /= 255; return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4; }).reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
    const fg = parse(foreground), bg = parse(background);
    if (!fg || !bg) return null;
    const a = luminance(fg), b = luminance(bg);
    return Number(((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(3));
  };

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

  await goto("/");
  const organizationJsonLd = (await currentJsonLd()).filter(value => value["@type"] === "Organization");
  assert.equal(organizationJsonLd.length, 1);
  assert.deepEqual(organizationJsonLd[0], {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": origin + "/#organization",
    name: "Maderera San Judas Tadeo",
    url: origin + "/",
    logo: origin + "/images/logo_maderera_san_judas_tadeo.png",
  });
  console.log("F523_ORGANIZATION_IDENTITY_OK");
  console.log("F523_ORGANIZATION_UNCONFIRMED_FIELDS_OMITTED_OK");
  const homeCopy = await evaluate(`(()=>({
    heading: document.querySelector('main h1')?.innerText.trim(),
    description: document.querySelector('main h1')?.parentElement?.querySelector('p')?.innerText.trim(),
    actions: [...document.querySelectorAll('main h1 ~ div a')].map(a=>{
      const url=new URL(a.href,location.origin);
      return {text:a.innerText.trim(),path:url.pathname,sede:url.searchParams.get('sede')};
    }),
    visibleText: document.querySelector('main')?.innerText ?? ''
  }))()`);
  assert.equal(homeCopy.heading, "Madera y triplay para tus proyectos.");
  assert.match(homeCopy.description, /Conoce nuestros tablones de madera y triplay/);
  assert.deepEqual(homeCopy.actions, [
    { text: "EXPLORAR CATÁLOGO", path: "/catalogo", sede: "sjt-test" },
    { text: "CONOCER NUESTRAS SEDES", path: "/sedes", sede: "sjt-test" },
  ]);
  for (const unsupported of ["Calidad Garantizada", "Calidad Premium", "Precios de Fábrica", "Despacho a obra y taller", "Puntos de despacho oficiales"]) {
    assert.equal(homeCopy.visibleText.includes(unsupported), false, `afirmación visible pendiente de respaldo: ${unsupported}`);
  }
  const footerText = await evaluate(`document.querySelector('footer')?.innerText ?? ''`);
  assert.ok(footerText.includes("Consulta nuestros productos y opciones de atención comercial en nuestras sedes."));
  assert.equal(footerText.includes("Despachos directos a obra y taller"), false);
  console.log("F523_NEUTRAL_FOOTER_COPY_OK");

  await goto("/nosotros");
  const aboutCopy = await evaluate(`(()=>({
    heading: document.querySelector('main h1')?.innerText.trim(),
    visibleText: document.querySelector('main')?.innerText ?? ''
  }))()`);
  assert.equal(aboutCopy.heading, "Maderera San Judas Tadeo");
  assert.match(aboutCopy.visibleText, /empresa dedicada a la comercialización de madera y triplay/);
  assert.match(aboutCopy.visibleText, /Nuestro propósito es facilitar la elección de materiales/);
  for (const unsupported of ["referente regional", "Sostenibilidad", "Calidad Inflexible", "Entregas a Domicilio", "asesoría experta"]) {
    assert.equal(aboutCopy.visibleText.toLowerCase().includes(unsupported.toLowerCase()), false,
      `afirmación visible pendiente de respaldo: ${unsupported}`);
  }
  console.log("F521_NEUTRAL_CORPORATE_COPY_OK");

  const visualDb = new DatabaseSync(dbPath);
  const contentKeys = ["inicio_hero_imagen", "inicio_categoria_madera_imagen", "nosotros_imagen_1", "nosotros_imagen_2"];
  const originalContent = new Map(contentKeys.map(key => [key,
    visualDb.prepare("SELECT value, updatedAt FROM site_content WHERE key=?").get(key) ?? null]));
  const referenceProduct = visualDb.prepare("SELECT id, imagenUrl FROM productos WHERE slug=?").get("relacionado");
  const referenceBranch = visualDb.prepare("SELECT id, imagenUrl FROM sedes WHERE id=?").get("sjt-test");
  assert.ok(referenceProduct && referenceBranch, "las filas visuales sintéticas requeridas deben existir");
  const setContent = visualDb.prepare("INSERT INTO site_content(key,value,updatedAt) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updatedAt=excluded.updatedAt");
  const deleteContent = visualDb.prepare("DELETE FROM site_content WHERE key=?");
  try {
    await goto("/");
    const baselineVisual = await evaluate(`(()=>({
      composition:!!document.querySelector('[data-company-composition="home"]'),
      materialKinds:[...document.querySelectorAll('[data-material-illustration]')].map(node=>node.getAttribute('data-material-illustration')),
      branchFallbacks:document.querySelectorAll('[data-branch-illustration]').length,
      referentialNodes:[...document.querySelectorAll('main img')].filter(image=>image.currentSrc.includes('images.unsplash.com')).length,
      referentialRequests:performance.getEntriesByType('resource').filter(entry=>entry.name.startsWith('https://images.unsplash.com/')).length
    }))()`);
    assert.equal(baselineVisual.composition, true, "sin fotografía la portada debe presentar la composición aprobada");
    assert.ok(baselineVisual.materialKinds.includes("timber"));
    assert.ok(baselineVisual.materialKinds.includes("plywood"));
    assert.ok(baselineVisual.materialKinds.includes("generic"));
    assert.ok(baselineVisual.branchFallbacks > 0, "las sedes sin fotografía deben mostrar composición informativa");
    assert.equal(baselineVisual.referentialNodes, 0);
    assert.equal(baselineVisual.referentialRequests, 0);

    await goto("/nosotros");
    const aboutVisual = await evaluate(`(()=>({
      compositions:document.querySelectorAll('[data-company-composition="about"],[data-company-composition="details"]').length,
      referentialNodes:[...document.querySelectorAll('main img')].filter(image=>image.currentSrc.includes('images.unsplash.com')).length
    }))()`);
    assert.equal(aboutVisual.compositions, 2, "Nosotros conserva sus dos superficies tipográficas sin fotos");
    assert.equal(aboutVisual.referentialNodes, 0);

    const knownReference = "https://images.unsplash.com/photo-1472851294608-062f824d29cc?w=1600&q=80";
    setContent.run("inicio_hero_imagen", knownReference, new Date().toISOString());
    setContent.run("inicio_categoria_madera_imagen", knownReference, new Date().toISOString());
    setContent.run("nosotros_imagen_1", knownReference, new Date().toISOString());
    setContent.run("nosotros_imagen_2", knownReference, new Date().toISOString());
    await goto("/");
    assert.equal(await evaluate(`!!document.querySelector('[data-company-composition="home"]')`), true,
      "una referencia conocida persistida no sustituye la composición visual");
    assert.equal(await evaluate(`performance.getEntriesByType('resource').filter(entry=>entry.name.startsWith('https://images.unsplash.com/')).length`), 0);

    for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1440, 900]]) {
      await capture("home", "/", width, height, "sin fotografía; referencias conocidas exactas suprimidas");
      await capture("nosotros", "/nosotros", width, height, "sin fotografía; referencias conocidas exactas suprimidas");
    }
    for (const [routeName, path] of [
      ["category-timber", "/catalogo/maderas-en-tablones"],
      ["category-plywood", "/catalogo/triplays-y-procesados"],
    ]) {
      await capture(routeName, path, 390, 844, "categoría sintética; ilustración esquemática o neutral");
      if (!captureDir) await goto(path);
      assert.equal(await evaluate(`document.querySelector("main h1")?.textContent.trim()`),
        routeName === "category-plywood" ? "Triplay sintético" : "Prueba",
        `la ruta ${path} debe resolver la categoría sintética solicitada`);
      await capture(routeName, path, 1440, 900, "categoría sintética; ilustración esquemática o neutral");
    }
    await capture("product-no-photo", "/producto/relacionado", 390, 844, "imagen vacía sintética");
    await capture("product-no-photo", "/producto/relacionado", 1440, 900, "imagen vacía sintética");
    await capture("product-valid-image", "/producto/sjt-test?sede=sjt-test", 390, 844, "recurso de imagen sintético; no fotografía empresarial");
    await capture("product-valid-image", "/producto/sjt-test?sede=sjt-test", 1440, 900, "recurso de imagen sintético; no fotografía empresarial");
    await capture("branch-no-photo", "/sedes/sjt-test", 390, 844, "sede sintética sin fotografía");
    await capture("branch-no-photo", "/sedes/sjt-test", 1440, 900, "sede sintética sin fotografía");

    const approvedLocalImage = "/images/logo_maderera_san_judas_tadeo.png";
    setContent.run("inicio_hero_imagen", approvedLocalImage, new Date().toISOString());
    setContent.run("inicio_categoria_madera_imagen", approvedLocalImage, new Date().toISOString());
    await goto("/");
    const contentPrecedence = await evaluate(`(()=>{
      const sources=[...document.querySelectorAll('main img')].map(image=>decodeURIComponent(image.currentSrc));
      return {hero:sources.some(source=>source.includes('/images/logo_maderera_san_judas_tadeo.png')),
        category:!!document.querySelector('main a[href^="/catalogo/maderas-en-tablones"] img'),
        imageCount:sources.length, external:performance.getEntriesByType('resource').filter(entry=>entry.name.startsWith('https://images.unsplash.com/')).length};
    })()`);
    assert.equal(contentPrecedence.hero, true, "el contenido administrado válido mantiene precedencia");
    assert.equal(contentPrecedence.category, true, "la imagen administrada válida de categoría mantiene precedencia");
    assert.equal(contentPrecedence.external, 0);

    await goto("/nosotros");
    const aboutWithReferences = await evaluate(`!!document.querySelector('[data-company-composition="about"]')`);
    assert.equal(aboutWithReferences, true, "las referencias conocidas de Nosotros no se presentan como fotografía");

    const originalProductImage = referenceProduct.imagenUrl;
    for (const imageUrl of [knownReference, "https://invalid.example/not-an-image.png", ""]) {
      visualDb.prepare("UPDATE productos SET imagenUrl=? WHERE id=?").run(imageUrl, referenceProduct.id);
      await goto("/producto/relacionado");
      const fallback = await evaluate(`(()=>{
        const panel=document.querySelector('main > div.grid > div:first-child');
        return {illustration:!!panel?.querySelector('[data-material-illustration="generic"]'),
          remote:[...panel?.querySelectorAll('img')??[]].some(image=>image.currentSrc.includes('images.unsplash.com')),
          title:document.querySelector('main h1')?.textContent.trim()};
      })()`);
      assert.equal(fallback.illustration, true);
      assert.equal(fallback.remote, false);
      assert.equal(fallback.title, "Relacionado");
      const structured = (await currentJsonLd()).find(value => value["@type"] === "Product");
      assert.ok(structured, "la ficha del producto existente conserva Product");
      assert.equal("image" in structured, false, "imagen ausente o referencial no aparece en Product");
    }
    for (const imageUrl of ["/images/logo_maderera_san_judas_tadeo.png", "/images/maderera-san-judas-og.png"]) {
      visualDb.prepare("UPDATE productos SET imagenUrl=? WHERE id=?").run(imageUrl, referenceProduct.id);
      await goto("/producto/relacionado");
      const structured = (await currentJsonLd()).find(value => value["@type"] === "Product");
      assert.ok(structured);
      assert.equal("image" in structured, false, "logo corporativo y Open Graph no representan una fotografía de producto");
    }
    console.log("F523_PRODUCT_PUBLIC_IMAGE_POLICY_OK");
    visualDb.prepare("UPDATE productos SET imagenUrl=? WHERE id=?").run(originalProductImage, referenceProduct.id);

    visualDb.prepare("UPDATE sedes SET imagenUrl=? WHERE id=?").run(approvedLocalImage, referenceBranch.id);
    await goto("/sedes/sjt-test");
    const branchPhoto = await evaluate(`({image:!!document.querySelector('main img'),illustration:!!document.querySelector('main [data-branch-illustration]')})`);
    assert.deepEqual(branchPhoto, { image: true, illustration: false }, "la imagen válida de sede debe conservarse");
    visualDb.prepare("UPDATE sedes SET imagenUrl=? WHERE id=?").run(referenceBranch.imagenUrl, referenceBranch.id);
    await goto("/sedes/sjt-test");
    assert.equal(await evaluate(`!!document.querySelector('main [data-branch-illustration]')`), true,
      "la sede sin fotografía debe mantener su composición informativa");
    visualDb.prepare("UPDATE sedes SET imagenUrl=? WHERE id=?").run(approvedLocalImage, referenceBranch.id);
    await capture("branch-valid-image", "/sedes/sjt-test", 390, 844, "logo local sintético de fixture; no fotografía empresarial");
    await capture("branch-valid-image", "/sedes/sjt-test", 1440, 900, "logo local sintético de fixture; no fotografía empresarial");
    visualDb.prepare("UPDATE sedes SET imagenUrl=? WHERE id=?").run(referenceBranch.imagenUrl, referenceBranch.id);
    console.log("F521_PUBLIC_IMAGE_PRESENTATION_OK");
  } finally {
    for (const [key, old] of originalContent) {
      deleteContent.run(key);
      if (old) {
        setContent.run(key, old.value, old.updatedAt);
      }
    }
    visualDb.prepare("UPDATE productos SET imagenUrl=? WHERE id=?").run(referenceProduct.imagenUrl, referenceProduct.id);
    visualDb.prepare("UPDATE sedes SET imagenUrl=? WHERE id=?").run(referenceBranch.imagenUrl, referenceBranch.id);
    visualDb.close();
  }

  // Fase 5: teclado real, nombres de filtros y reflow en viewports móviles.
  await call("Emulation.setDeviceMetricsOverride", {
    width: 320, height: 568, deviceScaleFactor: 1, mobile: true, screenWidth: 320, screenHeight: 568,
  });
  await goto("/");
  console.log("F51_CONTRAST_PUBLIC_HOME", JSON.stringify(await contrastSnapshot(["body", "main h1", "main p", "main a", "header a"])));
  const selectionStyle = await evaluate(`(()=>{const s=getComputedStyle(document.body,'::selection');return {foreground:s.color,background:s.backgroundColor}})()`);
  console.log("F51_TEXT_SELECTION_CONTRAST", JSON.stringify({ ...selectionStyle, ratio: contrastRatio(selectionStyle.foreground, selectionStyle.background) }));
  assert.equal(await evaluate(`document.querySelectorAll('#main-content').length`), 1);
  await call("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
  await call("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
  assert.equal(await evaluate(`document.activeElement?.textContent?.trim()`), "Saltar al contenido principal",
    "el primer foco público debe ser el enlace para saltar al contenido");
  console.log("F51_SKIP_LINK_FOCUS", JSON.stringify(await evaluate(`(()=>{const el=document.activeElement,s=getComputedStyle(el);return {name:el.textContent.trim(),rect:el.getBoundingClientRect().toJSON(),outline:s.outline,outlineColor:s.outlineColor,outlineOffset:s.outlineOffset}})()`)));
  await call("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await call("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await waitFor(`location.hash === "#main-content"`, "skip link target");
  await evaluate(`history.replaceState(null, "", location.pathname + location.search)`);
  const focusedMenuButton = await evaluate(`(()=>{const button=document.querySelector('button[aria-label="Abrir menú"]');button?.focus();return document.activeElement===button})()`);
  assert.equal(focusedMenuButton, true, "el control del menú debe estar disponible y poder recibir foco");
  await call("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: "\r", unmodifiedText: "\r" });
  await call("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await waitFor(`document.querySelector('button[aria-label="Cerrar menú"]')?.getAttribute("aria-expanded") === "true"`, "keyboard opens menu");
  await call("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await call("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await waitFor(`document.querySelector('button[aria-label="Abrir menú"]')?.getAttribute("aria-expanded") === "false"`, "Escape closes menu");
  assert.equal(await evaluate(`document.activeElement?.getAttribute("aria-label")`), "Abrir menú",
    "cerrar el menú debe restaurar el foco a su botón");
  const publicWidths = [];
  const footerAddressMeasurements = [];
  const footerCaptures = [];
  const footerAddressFixture = 'Dirección sintética: Ñandú & "Robles" <script>window.__sjtStoreInjected=true</script> ☃';
  for (const [width, height] of [[320, 568], [375, 812], [390, 844], [768, 1024], [1024, 768], [1440, 900]]) {
    await call("Emulation.setDeviceMetricsOverride", {
      width, height, deviceScaleFactor: 1, mobile: width < 600, screenWidth: width, screenHeight: height,
    });
    for (const path of ["/", "/nosotros", "/producto/sjt-test?sede=sjt-test", "/sedes/sede-dos"]) {
      await goto(path);
      if (path === "/") await evaluate("document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))");
      const measured = await evaluate(`(()=>{const viewport=document.documentElement.clientWidth;const overflow=[...document.body.querySelectorAll('*')].filter(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&(r.left < -1||r.right>viewport+1)}).sort((a,b)=>b.getBoundingClientRect().right-a.getBoundingClientRect().right).slice(0,8).map(el=>({tag:el.tagName,className:String(el.className).slice(0,100),left:Math.round(el.getBoundingClientRect().left),right:Math.round(el.getBoundingClientRect().right)}));const footer=document.querySelector('footer');const copy=footer&&[...footer.querySelectorAll('p,li')].find(el=>el.textContent.includes('Consulta nuestros productos y opciones de atención comercial en nuestras sedes.'));const copyRect=copy?.getBoundingClientRect();return {viewport,document:document.documentElement.scrollWidth,overflow,footerCopy:copy?{text:copy.textContent.trim(),left:Math.round(copyRect.left),right:Math.round(copyRect.right),clientWidth:copy.clientWidth,scrollWidth:copy.scrollWidth}:null}})()`);
      publicWidths.push({ path, viewport: width, ...measured });
      assert.ok(measured.document <= measured.viewport + 1,
        `overflow horizontal en ${path} a ${width}px: ${JSON.stringify(measured)}`);
      if (path === "/" && [320, 390, 1440].includes(width)) {
        assert.ok(measured.footerCopy, `copy neutral del footer ausente a ${width}px`);
        assert.ok(measured.footerCopy.left >= -1 && measured.footerCopy.right <= measured.viewport + 1,
          `copy del footer fuera del viewport a ${width}px: ${JSON.stringify(measured.footerCopy)}`);
        assert.ok(measured.footerCopy.scrollWidth <= measured.footerCopy.clientWidth + 1,
          `copy del footer recortado a ${width}px: ${JSON.stringify(measured.footerCopy)}`);
      }
      if (path === "/" && [320, 375, 390, 768, 1440].includes(width)) {
        const address = await evaluate(`(()=>{const link=document.querySelector('footer a[href="/sedes/futura"]');const candidates=link?[...link.querySelectorAll('span')]:[];const node=candidates.find(el=>el.textContent===${JSON.stringify(footerAddressFixture)});if(!link||!node)return null;const rect=el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};const style=getComputedStyle(node);return {linkText:link.textContent,href:link.getAttribute('href'),addressText:node.textContent,linkRect:rect(link),addressRect:rect(node),addressClientWidth:node.clientWidth,addressScrollWidth:node.scrollWidth,style:{minWidth:style.minWidth,overflowWrap:style.overflowWrap,whiteSpace:style.whiteSpace,overflow:style.overflow,fontFamily:style.fontFamily,fontSize:style.fontSize},innerWidth:window.innerWidth,clientWidth:document.documentElement.clientWidth,documentWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,visualViewportWidth:visualViewport?.width??null,dpr:devicePixelRatio,fontStatus:document.fonts.status}})()`);
        assert.ok(address, `dirección completa de la sede futura no encontrada a ${width}px`);
        assert.equal(address.addressText, footerAddressFixture, `la dirección debe conservarse íntegra a ${width}px`);
        assert.equal(address.href, "/sedes/futura", "el enlace de sede debe conservar destino");
        assert.ok(address.documentWidth <= address.clientWidth + 1,
          `overflow horizontal con dirección larga a ${width}px: ${JSON.stringify(address)}`);
        assert.ok(address.addressRect.left >= -1 && address.addressRect.right <= address.clientWidth + 1,
          `dirección fuera del viewport a ${width}px: ${JSON.stringify(address)}`);
        assert.ok(address.addressScrollWidth <= address.addressClientWidth + 1,
          `dirección recortada a ${width}px: ${JSON.stringify(address)}`);
        assert.equal(address.fontStatus, "loaded", "las fuentes deben estar estabilizadas antes de medir");
        footerAddressMeasurements.push({ requested: { width, height }, ...address });
        if (process.env.SJT_FOOTER_CAPTURE_DIR && [320, 390, 768, 1440].includes(width)) {
          mkdirSync(process.env.SJT_FOOTER_CAPTURE_DIR, { recursive: true, mode: 0o700 });
          await evaluate(`document.querySelector('footer a[href="/sedes/futura"]')?.scrollIntoView({block:'center',inline:'nearest'})`);
          await evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))");
          const { data } = await call("Page.captureScreenshot", { format: "png", fromSurface: true, captureBeyondViewport: false });
          const png = Buffer.from(data, "base64");
          const file = `footer-long-address-${width}x${height}.png`;
          writeFileSync(`${process.env.SJT_FOOTER_CAPTURE_DIR}/${file}`, png, { mode: 0o600 });
          assert.ok(png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])));
          footerCaptures.push({ file, route: "/", viewport: { width, height }, dpr: 1, fixture: "synthetic upcoming branch with preserved adversarial address", sha256: createHash("sha256").update(png).digest("hex") });
        }
      }
    }
  }
  assert.equal(footerAddressMeasurements.length, 5, "deben verificarse los cinco viewports requeridos");
  console.log("F523_FOOTER_LONG_ADDRESS_REFLOW_OK", JSON.stringify(footerAddressMeasurements));
  if (process.env.SJT_FOOTER_CAPTURE_DIR) {
    writeFileSync(`${process.env.SJT_FOOTER_CAPTURE_DIR}/manifest.json`, JSON.stringify(footerCaptures, null, 2) + "\n", { mode: 0o600 });
  }
  await goto("/catalogo/maderas-en-tablones");
  console.log("F51_CONTRAST_CATALOG", JSON.stringify(await contrastSnapshot(["main h1", "label[for='catalogo-especie']", "#catalogo-especie", "label[for='catalogo-espesor-min']", "#catalogo-espesor-min", "main a[href^='/producto/']"])));
  const filterLabels = await evaluate(`Array.from(document.querySelectorAll('select,input[type="number"]')).map(control => ({id:control.id,labels:Array.from(control.labels??[]).map(label=>label.textContent.trim()),ariaLabel:control.getAttribute("aria-label")}))`);
  assert.ok(filterLabels.length >= 2 && filterLabels.every(control =>
    (control.id && control.labels.length === 1) || (control.ariaLabel && control.ariaLabel.trim().length > 0)),
  `controles sin nombre accesible: ${JSON.stringify(filterLabels)}`);
  console.log("F51_UX_A11Y_KEYBOARD_REFLOW_OK", JSON.stringify({ publicWidths, filterLabels }));
  await call("Emulation.clearDeviceMetricsOverride");

  async function login(email, password, loginPath = "/admin/login?expired=1") {
    await goto(loginPath);
    console.log("F51_CONTRAST_ADMIN_LOGIN", JSON.stringify(await contrastSnapshot(["main h1", "label[for='email']", "input[type='email']", "label[for='password']", "input[autocomplete='current-password']", "button[type='submit']"])));
    const passwordToggle = await evaluate(`(()=>{const button=document.querySelector('button[aria-label="Mostrar contraseña"]');if(!button)return null;const r=button.getBoundingClientRect();return {width:r.width,height:r.height}})()`);
    assert.ok(passwordToggle && passwordToggle.width >= 24 && passwordToggle.height >= 24,
      `el control para mostrar contraseña debe alcanzar 24x24 CSS px: ${JSON.stringify(passwordToggle)}`);
    await setNative('input[type="email"]', email);
    await setNative('input[autocomplete="current-password"]', password);
    await clickSel('button[type="submit"]');
    await waitFor('location.pathname.startsWith("/admin") && !location.pathname.includes("/login")', "logged in");
    await waitFor('location.pathname === "/admin/productos" && !!document.querySelector("table")', "panel");
  }
  await login(adminEmail, adminPassword, "/admin/login?callbackUrl=" + encodeURIComponent("https://example.invalid/admin"));
  const transitionDb = new DatabaseSync(dbPath);
  try {
    const futureBranch = transitionDb.prepare("SELECT id, activa, esProximamente FROM sedes WHERE slug='futura'").get();
    assert.equal(futureBranch?.id, "futura");
    assert.equal(futureBranch?.activa, 1);
    assert.equal(futureBranch?.esProximamente, 1);
    const changeFutureStatus = async ({ from, to, marker }) => {
      const current = transitionDb.prepare("SELECT activa, esProximamente FROM sedes WHERE id='futura'").get();
      assert.equal(current?.activa === 1, from.active);
      assert.equal(current?.esProximamente === 1, from.upcoming);
      await goto("/admin/sedes");
      await evaluate(`(()=>{const row=[...document.querySelectorAll('tr')].find(tr=>tr.textContent.includes('Futura'));if(!row)throw new Error('futura missing from admin list');row.querySelector('a[aria-label^="Editar"]').click()})()`);
      await waitFor('location.pathname.startsWith("/admin/sedes/")', "edit synthetic future branch");
      const formState = await evaluate(`(()=>{const checked=(fragment)=>[...document.querySelectorAll('label')].find(label=>label.textContent.includes(fragment))?.querySelector('input[type=checkbox]')?.checked??null;return {upcoming:checked('Sede en apertura próxima'),active:checked('Sede activa en el sitio')}})()`);
      assert.deepEqual(formState, from);
      await evaluate(`(()=>{const toggle=(fragment,wanted)=>{const input=[...document.querySelectorAll('label')].find(label=>label.textContent.includes(fragment))?.querySelector('input[type=checkbox]');if(!input)throw new Error('missing checkbox '+fragment);if(input.checked!==wanted)input.click()};toggle('Sede en apertura próxima',${JSON.stringify(to.upcoming)});toggle('Sede activa en el sitio',${JSON.stringify(to.activa)})})()`);
      await clickSel('button[type="submit"]');
      await waitFor('location.pathname==="/admin/sedes"', "future branch status saved");
      const persisted = transitionDb.prepare("SELECT activa, esProximamente FROM sedes WHERE id='futura'").get();
      assert.equal(persisted?.activa === 1, to.activa);
      assert.equal(persisted?.esProximamente === 1, to.upcoming);
      const pageResponse = await fetch(origin + "/sedes/futura", { redirect: "manual" });
      assert.equal(pageResponse.status, to.activa ? 200 : 404);
      if (to.activa) {
        await assertSeoMetadata("/sedes/futura", to.upcoming ? {
          title: "Sede Futura (Próximamente) | Maderera San Judas Tadeo",
          canonical: "/sedes/futura", noindex: true,
        } : {
          title: "Sede Futura | Maderera San Judas Tadeo", canonical: "/sedes/futura",
        });
      } else {
        const inactiveHtml = await pageResponse.text();
        assert.match(inactiveHtml, /name="robots" content="noindex/);
      }
      await goto("/sedes/futura");
      const transitionJsonLd = await currentJsonLd();
      const transitionStores = transitionJsonLd.filter(value => value["@type"] === "Store");
      const shouldEmitStore = to.activa && !to.upcoming;
      assert.equal(transitionStores.length, shouldEmitStore ? 1 : 0,
        "Store debe seguir la elegibilidad persistida de la sede");
      if (shouldEmitStore) {
        const store = transitionStores[0];
        assert.equal(store["@id"], origin + "/sedes/futura#store");
        assert.equal(store.url, origin + "/sedes/futura");
        assert.equal(store.url, await evaluate(`document.querySelector('link[rel="canonical"]')?.href`));
        assert.deepEqual(store.parentOrganization, { "@id": origin + "/#organization" });
        assert.equal(store.address, 'Dirección sintética: Ñandú & "Robles" <script>window.__sjtStoreInjected=true</script> ☃');
        assert.equal(await evaluate("window.__sjtStoreInjected"), undefined, "la dirección JSON-LD adversarial no debe ejecutarse");
        assert.equal("telephone" in store, false, "teléfono sintético no se publica como telephone");
        assert.equal("openingHours" in store, false);
        assert.equal("openingHoursSpecification" in store, false);
        assert.equal("specialOpeningHoursSpecification" in store, false);
        assert.equal("image" in store, false, "referencia conocida no se publica como foto de sede");
      }
      const refreshedSitemapResponse = await fetch(origin + "/sitemap.xml");
      const refreshedSitemap = await refreshedSitemapResponse.text();
      const sitemapLocations = [...refreshedSitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
      const locationCount = sitemapLocations.filter(url => url === origin + "/sedes/futura").length;
      const expectedSitemapPresence = to.activa && !to.upcoming;
      console.log("F522_SITEMAP_HTTP_OBSERVATION", JSON.stringify({
        phase: marker,
        status: refreshedSitemapResponse.status,
        cacheControl: refreshedSitemapResponse.headers.get("cache-control"),
        age: refreshedSitemapResponse.headers.get("age"),
        xCache: refreshedSitemapResponse.headers.get("x-cache"),
        persisted: to,
        pageStatus: pageResponse.status,
        containsTransitionedSede: locationCount === 1,
        storeCount: transitionStores.length,
      }));
      assert.equal(refreshedSitemapResponse.status, 200);
      assert.equal(locationCount, expectedSitemapPresence ? 1 : 0,
        "la invalidación del sitemap sigue el estado operativo persistido");
      assert.equal(new Set(sitemapLocations).size, sitemapLocations.length);
      console.log(marker);
    };
    await changeFutureStatus({ from: { upcoming: true, active: true }, to: { upcoming: false, activa: true }, marker: "F522_SITEMAP_UPCOMING_TO_OPERATIVE_OK" });
    await changeFutureStatus({ from: { upcoming: false, active: true }, to: { upcoming: true, activa: true }, marker: "F522_SITEMAP_OPERATIVE_TO_UPCOMING_OK" });
    await changeFutureStatus({ from: { upcoming: true, active: true }, to: { upcoming: false, activa: true }, marker: "F522_SITEMAP_TRANSITION_SETUP_OK" });
    await changeFutureStatus({ from: { upcoming: false, active: true }, to: { upcoming: false, activa: false }, marker: "F522_SITEMAP_OPERATIVE_TO_INACTIVE_OK" });
    await changeFutureStatus({ from: { upcoming: false, active: false }, to: { upcoming: false, activa: true }, marker: "F522_SITEMAP_INACTIVE_TO_OPERATIVE_OK" });
    await changeFutureStatus({ from: { upcoming: false, active: true }, to: { upcoming: true, activa: true }, marker: "F522_SITEMAP_FIXTURE_RESTORED_OK" });
    console.log("F523_STORE_DYNAMIC_TRANSITIONS_OK");
    console.log("F523_STORE_IMAGE_POLICY_OK");
  } finally {
    transitionDb.close();
  }
  console.log("F522_SITEMAP_DYNAMIC_RESOURCE_CONSISTENCY_OK");
  await goto("/admin/productos/nuevo");
  console.log("F51_CONTRAST_ADMIN_PRODUCT_FORM", JSON.stringify(await contrastSnapshot(["#admin-main h1", "form label", "form input", "form select", "form button[type='submit']", "form p.text-error"])));
  for (const [width, height] of [[320, 568], [768, 1024]]) {
    await call("Emulation.setDeviceMetricsOverride", {
      width, height, deviceScaleFactor: 1, mobile: width < 600, screenWidth: width, screenHeight: height,
    });
    await goto("/admin/productos");
    assert.equal(await evaluate(`document.querySelectorAll('#admin-main').length`), 1);
    const dimensions = await evaluate(`(()=>{const viewport=document.documentElement.clientWidth;const overflow=[...document.body.querySelectorAll('*')].filter(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&(r.left < -1||r.right>viewport+1)}).sort((a,b)=>b.getBoundingClientRect().right-a.getBoundingClientRect().right).slice(0,8).map(el=>({tag:el.tagName,className:String(el.className).slice(0,100),left:Math.round(el.getBoundingClientRect().left),right:Math.round(el.getBoundingClientRect().right)}));return {viewport,document:document.documentElement.scrollWidth,overflow}})()`);
    assert.ok(dimensions.document <= dimensions.viewport + 1,
      `overflow horizontal del panel a ${width}px: ${JSON.stringify(dimensions)}`);
    if (width === 320) {
      await call("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
      await call("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
      assert.equal(await evaluate(`document.activeElement?.textContent?.trim()`), "Saltar al contenido principal",
        "el panel debe ofrecer salto accesible al contenido");
    }
    console.log("F51_ADMIN_REFLOW_OK", JSON.stringify({ width, ...dimensions }));
  }
  await call("Emulation.clearDeviceMetricsOverride");
  const contentLayoutDiagnostics = [];
  for (const [width, height] of [[320, 568], [375, 812], [390, 844], [768, 1024]]) {
    await call("Emulation.setDeviceMetricsOverride", {
      width, height, deviceScaleFactor: 1, mobile: width < 600, screenWidth: width, screenHeight: height,
    });
    await goto("/admin/contenido");
    if (width === 320) console.log("F51_CONTRAST_ADMIN_CONTENT", JSON.stringify(await contrastSnapshot(["#admin-main h1", "#admin-main p", "#admin-main span"])));
    const contentLayout = await evaluate(`(()=>({
      viewport:document.documentElement.clientWidth,
      documentScrollWidth:document.documentElement.scrollWidth,
      visualViewport:visualViewport?.width,
      badge:[...document.querySelectorAll('#admin-main .grid span')].find(el=>el.textContent?.trim()==='Valor por defecto')?.getBoundingClientRect().toJSON()??null
    }))()`);
    assert.ok(contentLayout.documentScrollWidth <= contentLayout.viewport + 1,
      `overflow accidental de /admin/contenido a ${width}px: ${JSON.stringify(contentLayout)}`);
    assert.ok(contentLayout.badge && contentLayout.badge.left >= 0 && contentLayout.badge.right <= contentLayout.viewport + 1,
      `la insignia de contenido debe permanecer dentro del viewport a ${width}px: ${JSON.stringify(contentLayout)}`);
    contentLayoutDiagnostics.push({ requested: width, ...contentLayout });
    console.log("F51_ADMIN_CONTENT_REFLOW_OK", JSON.stringify({ requested: width, ...contentLayout }));
  }
  console.log("F51_ADMIN_CONTENT_LAYOUT_DIAGNOSTIC", JSON.stringify(contentLayoutDiagnostics));
  await call("Emulation.clearDeviceMetricsOverride");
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

  await call("Network.deleteCookies", { name: "sjt-sede-v1", url: origin });
  await goto("/nosotros");
  const noBranchContact = await evaluate(`(()=>({forms:document.querySelectorAll("form").length,personalInputs:document.querySelectorAll("input,textarea").length,whatsapp:[...document.querySelectorAll('a[href^="https://wa.me/"]')].map(a=>a.href),chooser:document.querySelector("summary")?.innerText??""}))()`);
  assert.equal(noBranchContact.forms, 0, "atención comercial no debe simular un envío de formulario");
  assert.equal(noBranchContact.personalInputs, 0, "atención comercial no debe recopilar datos personales");
  assert.deepEqual(noBranchContact.whatsapp, [], "sin sede no debe seleccionar un contacto por fallback");
  assert.match(noBranchContact.chooser, /Elegir sede para consultar/);
  for (const [slug, name, number] of [
    ["sede-uno", "Sede Uno", "51900000101"],
    ["sede-dos", "Sede Dos", "51900000202"],
    ["sede-tres", "Sede Tres", "51900000202"],
  ]) {
    await goto(`/nosotros?sede=${slug}`);
    const contact = await evaluate(`(()=>{const region=document.querySelector('section[aria-labelledby="atencion-comercial"]');const footer=document.querySelector('footer');const links=root=>[...root.querySelectorAll('a[href^="https://wa.me/"]')].map(a=>({href:a.href,target:a.target}));return {forms:region?.querySelectorAll("form").length??-1,regionLinks:region?links(region):[],footerLinks:footer?links(footer):[],allLinks:links(document)}})()`);
    assert.equal(contact.forms, 0, "la región comercial no debe contener un formulario de envío");
    assert.equal(contact.regionLinks.length, 1, `la región Atención comercial debe tener un único canal para ${name}`);
    assert.equal(contact.footerLinks.length, 1, `el footer debe mantener un único canal para ${name}`);
    assert.equal(contact.allLinks.length, 2, "los únicos dos CTA contextuales deben ser la sección y el footer");
    for (const item of [...contact.regionLinks, ...contact.footerLinks]) {
      const link = new URL(item.href);
      assert.equal(link.pathname, "/" + number, `contacto persistido incorrecto para ${name}`);
      assert.equal(item.target, "_blank");
      assert.equal(link.searchParams.get("text"),
        `Hola, Maderera San Judas Tadeo. Quisiera recibir información sobre sus productos y atención comercial en la sede ${name}. Gracias.`);
    }
    assert.equal(new URL(await evaluate("location.href")).pathname, "/nosotros", "la consulta no debe abrirse automáticamente");
    console.log("F51_NOSOTROS_CONTACT_CONTEXT", JSON.stringify({ name, sectionLinks: contact.regionLinks.length, footerLinks: contact.footerLinks.length, number }));
  }
  await call("Network.deleteCookies", { name: "sjt-sede-v1", url: origin });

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
  const beta = db.prepare("SELECT id FROM contactos WHERE nombre=?").get("Contacto Beta");
  assert.ok(beta);
  try {
    assert.equal(db.prepare("UPDATE contactos SET activo=0 WHERE id=?").run(beta.id).changes, 1);
    await goto("/nosotros?sede=sede-dos");
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('section[aria-labelledby="atencion-comercial"] a[href^="https://wa.me/"], footer a[href^="https://wa.me/"]')).map(a=>a.href)`),
      [], "un contacto inactivo no debe producir enlaces WhatsApp activos en sus CTA contextuales");
  } finally {
    assert.equal(db.prepare("UPDATE contactos SET activo=1 WHERE id=?").run(beta.id).changes, 1);
  }
  await call("Network.deleteCookies", { name: "sjt-sede-v1", url: origin });
  console.log("F51_NOSOTROS_CONTACT_CHANNEL_OK");

  // Server pagination is exercised with disposable rows and exact cleanup.
  const paginationCategory = db.prepare("SELECT id FROM categorias WHERE slug='maderas-en-tablones'").get();
  assert.ok(paginationCategory, "synthetic pagination category exists");
  const paginationCount = db.prepare("SELECT count(*) AS count FROM productos WHERE categoriaId=?").get(paginationCategory.id).count;
    let filteredPaginationCount = 0;
  const paginationIds = Array.from({ length: Math.max(0, 50 - paginationCount) }, (_, index) => `pag-e2e-${String(index + 1).padStart(3, "0")}`);
  const insertPaginationProduct = db.prepare(`INSERT INTO productos
    (id,nombre,slug,descripcion,tipoProducto,categoriaId,imagenUrl,tipoMadera,espesorMm,createdAt,updatedAt)
    VALUES(?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`);
  try {
    db.exec("BEGIN IMMEDIATE");
    paginationIds.forEach((id, index) => insertPaginationProduct.run(
      id, `Pino paginación ${String(index + 1).padStart(3, "0")}`, id,
      "Producto sintético de paginación", "MADERA_TABLON", paginationCategory.id, "", "Pino", 25,
    ));
    db.exec("COMMIT");
    filteredPaginationCount = db.prepare("SELECT count(*) AS count FROM productos WHERE categoriaId=? AND tipoMadera='Pino'").get(paginationCategory.id).count;
    const rawPageOne = await fetch(origin + "/catalogo/maderas-en-tablones?page=1&sede=sede-uno", { redirect: "manual" });
    assert.equal(rawPageOne.status, 308, "page=1 se normaliza mediante redirect permanente interno");
    const pageOneLocation = new URL(rawPageOne.headers.get("location"), origin);
    assert.equal(pageOneLocation.origin, origin);
    assert.equal(pageOneLocation.searchParams.has("page"), false);
    assert.equal(pageOneLocation.searchParams.get("sede"), "sede-uno");
    for (const [suffix, expectedStatus] of [["?page=0", 404], ["?page=-1", 404], ["?page=1.5", 404], ["?page=02", 404], ["?page=2&page=3", 404], ["?page=9007199254740991", 404], ["?page=4", 404]]) {
      const response = await fetch(origin + "/catalogo/maderas-en-tablones" + suffix, { redirect: "manual" });
      assert.equal(response.status, expectedStatus, `invalid or out-of-range pagination ${suffix}`);
    }
    const pageTwoResponse = await fetch(origin + "/catalogo/maderas-en-tablones?page=2", { redirect: "manual" });
    assert.equal(pageTwoResponse.status, 200);
    const pageTwoHtml = await pageTwoResponse.text();
    assert.match(pageTwoHtml, new RegExp(`<link rel="canonical" href="${origin}/catalogo/maderas-en-tablones\\?page=2"`));
    assert.match(pageTwoHtml, /name="robots" content="index, follow"/);
    const filteredResponse = await fetch(origin + "/catalogo/maderas-en-tablones?madera=Pino&page=2", { redirect: "manual" });
    assert.equal(filteredResponse.status, 200);
    const filteredHtml = await filteredResponse.text();
    assert.match(filteredHtml, new RegExp(`<link rel="canonical" href="${origin}/catalogo/maderas-en-tablones\\?madera=Pino&amp;page=2"`));
    assert.match(filteredHtml, /name="robots" content="noindex, follow"/);
    const hostileCanonical = await fetch(origin + "/catalogo/maderas-en-tablones?page=2", {
      redirect: "manual", headers: { "X-Forwarded-Host": "attacker.invalid" },
    });
    assert.equal(hostileCanonical.status, 200);
    assert.ok((await hostileCanonical.text()).includes(`<link rel="canonical" href="${origin}/catalogo/maderas-en-tablones?page=2"`));
    console.log("F524_PAGINATION_ADVERSARIAL_OK");
    await call("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true, screenWidth: 390, screenHeight: 844 });
    await goto("/catalogo/maderas-en-tablones?sede=sede-uno");
    const firstPageState = await evaluate(`(()=>{const nav=document.querySelector('nav[aria-label="Paginación del catálogo"]');return {cards:document.querySelectorAll('main article').length,current:nav?.querySelector('[aria-current="page"]')?.textContent.trim()??null,next:nav?.querySelector('a[rel="next"]')?.getAttribute('href')??null,canonical:document.querySelector('link[rel="canonical"]')?.href??null,robots:document.querySelector('meta[name="robots"]')?.content??null,scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth,products:[...document.querySelectorAll('main article a[href^="/producto/"]')].map(a=>a.getAttribute('href')).filter((value,index,array)=>array.indexOf(value)===index)}})()`);
    assert.equal(firstPageState.cards, 24);
    assert.equal(firstPageState.current, "1");
    assert.match(firstPageState.next, /page=2/);
    assert.match(firstPageState.next, /sede=sede-uno/);
    assert.ok(firstPageState.scrollWidth <= firstPageState.clientWidth + 1);
    await evaluate(`document.querySelector('nav[aria-label="Paginación del catálogo"] a[rel="next"]').click()`);
    await waitFor(`new URL(location.href).searchParams.get("page")==="2"`, "client pagination to page 2");
    const secondPageState = await evaluate(`(()=>{const nav=document.querySelector('nav[aria-label="Paginación del catálogo"]');return {cards:document.querySelectorAll('main article').length,current:nav?.querySelector('[aria-current="page"]')?.textContent.trim()??null,previous:nav?.querySelector('a[rel="prev"]')?.getAttribute('href')??null,next:nav?.querySelector('a[rel="next"]')?.getAttribute('href')??null,scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth,products:[...document.querySelectorAll('main article a[href^="/producto/"]')].map(a=>a.getAttribute('href')).filter((value,index,array)=>array.indexOf(value)===index)}})()`);
    assert.equal(secondPageState.cards, 24);
    assert.equal(secondPageState.current, "2");
    assert.ok(secondPageState.previous.includes("page=1") === false, "previous link must normalize first page without page=1");
    assert.match(secondPageState.next, /page=3/);
    assert.ok(secondPageState.scrollWidth <= secondPageState.clientWidth + 1);
    assert.equal(new Set(secondPageState.products).size, 24);
    const paginationNav = await evaluate(`(()=>{const nav=document.querySelector('nav[aria-label="Paginación del catálogo"]');return {label:nav?.getAttribute('aria-label')??null,active:nav?.querySelector('[aria-current="page"]')?.textContent.trim()??null,next:nav?.querySelector('a[rel="next"]')?.getAttribute('href')??null}})()`);
    assert.equal(paginationNav.label, "Paginación del catálogo");
    assert.equal(paginationNav.active, "2");
    assert.ok(paginationNav.next);
    const keyboardPaginationMetrics = await evaluate(`(()=>{const nav=document.querySelector('nav[aria-label="Paginación del catálogo"]');const next=nav?.querySelector('a[rel="next"]');const focusable=[...document.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');const targetIndex=focusable.indexOf(next);const previous=focusable[targetIndex-1];previous?.focus();return {targetPresent:targetIndex>=0,focusableCount:focusable.length,targetIndex,previousFocused:document.activeElement===previous}})()`);
    assert.equal(keyboardPaginationMetrics.targetPresent, true, `next page link missing from the tab order: ${JSON.stringify(keyboardPaginationMetrics)}`);
    assert.equal(keyboardPaginationMetrics.previousFocused, true, `previous pagination link can receive focus: ${JSON.stringify(keyboardPaginationMetrics)}`);
    await call("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await call("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    const nextFocused = await evaluate(`document.activeElement===document.querySelector('nav[aria-label="Paginación del catálogo"] a[rel="next"]')`);
    assert.equal(nextFocused, true, `next page link is reachable by keyboard: ${JSON.stringify(keyboardPaginationMetrics)}`);
    assert.ok(await evaluate(`getComputedStyle(document.activeElement).outlineStyle !== "none" || getComputedStyle(document.activeElement).boxShadow !== "none"`), "pagination keyboard focus remains visible");
    await call("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await call("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await waitFor(`new URL(location.href).searchParams.get("page")==="3"`, "keyboard pagination to last page");
    assert.equal(await evaluate("document.querySelectorAll('main article').length"), 2);
    await goto("/catalogo/maderas-en-tablones?page=2&madera=Pino&sede=sede-uno");
    assert.equal(await evaluate("document.querySelectorAll('main article').length"), Math.min(24, Math.max(0, filteredPaginationCount - 24)),
      "filtered page count follows the actual synthetic Pino result count");
    await evaluate(`(()=>{const s=document.querySelector('#catalogo-especie');if(!s)throw new Error('species filter missing');s.value='';s.dispatchEvent(new Event('change',{bubbles:true}))})()`);
    await waitFor(`!new URL(location.href).searchParams.has("page")&&!new URL(location.href).searchParams.has("madera")&&new URL(location.href).searchParams.get("sede")==="sede-uno"`, "filter resets page and preserves branch");
    await evaluate(`(()=>{const s=document.querySelector('select[aria-label="Seleccionar Sede"]');if(!s)throw new Error('branch selector missing');s.value='sede-dos';s.dispatchEvent(new Event('change',{bubbles:true}))})()`);
    await waitFor(`!new URL(location.href).searchParams.has("page")&&new URL(location.href).searchParams.get("sede")==="sede-dos"`, "branch change resets page");
    await goto("/catalogo/maderas-en-tablones?page=2&sede=sede-uno");
    await evaluate(`document.querySelector('main article a[href^="/producto/"]')?.click()`);
    await waitFor(`location.pathname.startsWith("/producto/")`, "product navigation from paginated listing");
    await evaluate("history.back()");
    await waitFor(`location.pathname==="/catalogo/maderas-en-tablones"&&new URL(location.href).searchParams.get("page")==="2"`, "browser history restores paginated listing");
    assert.equal(await evaluate("document.querySelectorAll('main article').length"), 24);
    const pageThree = await fetch(origin + "/catalogo/maderas-en-tablones?page=3", { redirect: "manual" });
    assert.equal(pageThree.status, 200);
    const pageThreeHtml = await pageThree.text();
    assert.match(pageThreeHtml.replace(/<!-- -->/g, ""), /Mostrando 49–50 de 50 productos/);
    await goto("/catalogo/maderas-en-tablones");
    const allStaticProducts = [...firstPageState.products];
    await goto("/catalogo/maderas-en-tablones?page=2");
    allStaticProducts.push(...await evaluate(`[...document.querySelectorAll('main article a[href^="/producto/"]')].map(a=>a.getAttribute('href')).filter((value,index,array)=>array.indexOf(value)===index)`));
    await goto("/catalogo/maderas-en-tablones?page=3");
    const lastPageProducts = await evaluate(`[...document.querySelectorAll('main article a[href^="/producto/"]')].map(a=>a.getAttribute('href')).filter((value,index,array)=>array.indexOf(value)===index)`);
    assert.equal(lastPageProducts.length, 2);
    allStaticProducts.push(...lastPageProducts);
    assert.equal(allStaticProducts.length, 50);
    assert.equal(new Set(allStaticProducts).size, 50, "static pages have no duplicated or omitted products");
    const expectedStaticProducts = db.prepare("SELECT slug FROM productos WHERE categoriaId=? ORDER BY nombre ASC, id ASC")
      .all(paginationCategory.id).map(row => "/producto/" + row.slug);
    assert.deepEqual(allStaticProducts.map(href => new URL(href, origin).pathname), expectedStaticProducts,
      "HTTP pages preserve deterministic nombre/id order independent of preserved sede query");
    console.log("F524_DETERMINISTIC_ORDER_OK");
    assert.ok(sitemapUrls.every(url => !new URL(url).searchParams.has("page")), "sitemap excludes paginated category variants");
    assert.doesNotMatch(robotsText, /Disallow: \/catalogo(?:\/|\s)/, "robots keeps paginated category crawlable for noindex discovery");
    console.log("F524_PAGINATION_SITEMAP_ROBOTS_OK");
    await goto("/catalogo/maderas-en-tablones?page=2&sede=sede-uno");
    const paginatedBreadcrumbs = (await currentJsonLd()).filter(value => value["@type"] === "BreadcrumbList");
    assert.equal(paginatedBreadcrumbs.length, 1);
    assert.deepEqual(paginatedBreadcrumbs[0].itemListElement.map(item => item.position), [1, 2]);
    assert.equal(paginatedBreadcrumbs[0].itemListElement[1].item, origin + "/catalogo/maderas-en-tablones");
    console.log("F524_PAGINATION_BREADCRUMB_OK");
    const pageTwoLink = await evaluate(`document.querySelector('nav[aria-label="Paginación del catálogo"] a[href*="page=3"]')?.getAttribute('href')??null`);
    assert.match(pageTwoLink, /sede=sede-uno/);
    for (const width of [320, 375, 390, 768, 1024, 1440]) {
      await call("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 768, screenWidth: width, screenHeight: 900 });
      await goto("/catalogo/maderas-en-tablones?page=2&sede=sede-uno");
      const responsive = await evaluate(`({innerWidth:window.innerWidth,visualWidth:window.visualViewport?.width??null,clientWidth:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,cards:document.querySelectorAll('main article').length})`);
      assert.equal(responsive.innerWidth, width);
      assert.equal(responsive.visualWidth, responsive.clientWidth, `effective viewport and layout width agree at ${width}px`);
      assert.equal(responsive.cards, 24);
      assert.ok(responsive.scrollWidth <= responsive.clientWidth + 1, `pagination overflow at ${width}px: ${JSON.stringify(responsive)}`);
    }
    await call("Emulation.clearDeviceMetricsOverride");
    console.log("F524_SERVER_PAGINATION_LIMIT_OK");
    console.log("F524_PAGE_PARAMETER_VALIDATION_OK");
    console.log("F524_PAGE_ONE_NORMALIZATION_OK");
    console.log("F524_PAGE_HTTP_NOT_FOUND_OK");
    console.log("F524_STATIC_CATALOG_COVERAGE_OK");
    console.log("F524_EMPTY_AND_LAST_PAGE_OK");
    console.log("F524_FILTER_CONTEXT_OK");
    console.log("F524_BRANCH_CONTEXT_OK");
    console.log("F524_PAGINATION_CANONICAL_OK");
    console.log("F524_PAGINATION_FILTER_NOINDEX_OK");
    console.log("F524_PAGINATION_REFLOW_OK");
    console.log("F524_PAGINATION_KEYBOARD_OK");
    console.log("F524_PAGINATION_HISTORY_OK");
  } finally {
    db.prepare("DELETE FROM productos WHERE id LIKE 'pag-e2e-%'").run();
    await call("Emulation.clearDeviceMetricsOverride");
  }

  // Real ADMIN mutations change the public pagination boundary without a server restart.
  // Rows are synthetic setup; the products crossing 24/25 and 48/49 are created/deleted through the UI.
  const adminBoundaryCategory = db.prepare("SELECT id FROM categorias WHERE slug='maderas-en-tablones'").get();
  const adminBoundarySpecies = "F524AdminBoundary";
  const adminBoundaryIds = [];
  let adminCreatedId = null;
  const insertAdminBoundary = db.prepare(`INSERT INTO productos
    (id,nombre,slug,descripcion,tipoProducto,categoriaId,imagenUrl,tipoMadera,espesorMm,createdAt,updatedAt)
    VALUES(?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`);
  const createBoundaryThroughAdmin = async name => {
    await goto("/admin/productos/nuevo");
    await setNative("form input[required]", name);
    await setNative("form textarea", "Producto sintético para validar paginación administrativa.");
    await setSelect("form select", "Prueba");
    await setNative("form input[placeholder='Ej: Cachimbo']", adminBoundarySpecies);
    await clickSel("form button[type='submit']");
    await waitFor('location.pathname==="/admin/productos" && !!document.querySelector("table")', "admin-created pagination product");
    const row = db.prepare("SELECT id FROM productos WHERE nombre=?").get(name);
    assert.ok(row, "ADMIN create persisted the pagination boundary product");
    adminCreatedId = row.id;
    return row.id;
  };
  const setAdminBoundarySize = count => {
    for (let index = adminBoundaryIds.length; index < count; index++) {
      const id = `f524-admin-boundary-${String(index).padStart(3, "0")}`;
      adminBoundaryIds.push(id);
      insertAdminBoundary.run(id, `Admin boundary ${String(index).padStart(3, "0")}`, id,
        "Synthetic pagination record", "MADERA_TABLON", adminBoundaryCategory.id, "", adminBoundarySpecies, 25);
    }
  };
  try {
    assert.ok(adminBoundaryCategory);
    db.prepare("DELETE FROM productos WHERE tipoMadera=?").run(adminBoundarySpecies);
    let filteredCount = () => db.prepare("SELECT count(*) AS count FROM productos WHERE categoriaId=? AND tipoMadera=?").get(adminBoundaryCategory.id, adminBoundarySpecies).count;
    assert.equal(filteredCount(), 0);
    setAdminBoundarySize(24);
    assert.equal(filteredCount(), 24);
    let response = await fetch(origin + "/catalogo/maderas-en-tablones?madera=" + adminBoundarySpecies + "&page=2", { redirect: "manual" });
    assert.equal(response.status, 404);

    const firstCreated = await createBoundaryThroughAdmin("ZZZ F524 Admin boundary created");
    assert.equal(filteredCount(), 25);
    response = await fetch(origin + "/catalogo/maderas-en-tablones?madera=" + adminBoundarySpecies + "&page=2", { redirect: "manual" });
    assert.equal(response.status, 200, "ADMIN create makes page 2 available without server restart");
    assert.equal(((await response.text()).match(/<article\b/g) ?? []).length, 1);

    await goto("/admin/productos/" + firstCreated);
    await setNative("form input[required]", "ZZZ F524 Admin boundary renamed");
    await evaluate(`(()=>{const fs=[...document.querySelectorAll('fieldset')].find(x=>x.textContent.includes('Disponibilidad por sede'));const row=[...fs.querySelectorAll('div')].find(x=>x.textContent.includes('Sede sintética'));[...row.querySelectorAll('button')].find(x=>x.textContent.trim()==='No disponible').click()})()`);
    await clickSel("form button[type='submit']");
    await waitFor('location.pathname==="/admin/productos"', "admin-updated pagination product");
    assert.equal(db.prepare("SELECT nombre FROM productos WHERE id=?").get(firstCreated).nombre, "ZZZ F524 Admin boundary renamed");
    assert.equal(db.prepare("SELECT estado FROM producto_sedes WHERE productoId=? AND sedeId='sjt-test'").get(firstCreated).estado, "NO_DISPONIBLE");
    response = await fetch(origin + "/catalogo/maderas-en-tablones?madera=" + adminBoundarySpecies + "&page=2&sede=sjt-test", { redirect: "manual" });
    assert.equal(response.status, 200);
    assert.match(await response.text(), /No disponible en esta sede/);
    console.log("F524_COMMERCIAL_AVAILABILITY_OK");

    await goto("/admin/productos/" + firstCreated);
    await setSelect("form select", "Otra categoría");
    await clickSel("form button[type='submit']");
    await waitFor('location.pathname==="/admin/productos"', "admin category change");
    assert.equal(db.prepare("SELECT categoriaId FROM productos WHERE id=?").get(firstCreated).categoriaId,
      db.prepare("SELECT id FROM categorias WHERE slug='otra'").get().id);
    assert.equal((await fetch(origin + "/catalogo/maderas-en-tablones?madera=" + adminBoundarySpecies + "&page=2", { redirect: "manual" })).status, 404);
    assert.equal((await fetch(origin + "/catalogo/otra?madera=" + adminBoundarySpecies, { redirect: "manual" })).status, 200);

    await goto("/admin/productos/" + firstCreated);
    await setSelect("form select", "Prueba");
    await clickSel("form button[type='submit']");
    await waitFor('location.pathname==="/admin/productos"', "admin category restored");
    const adminPageSize = 15;
    let adminPage = Math.ceil(db.prepare("SELECT count(*) AS count FROM productos").get().count / adminPageSize);
    await goto("/admin/productos?page=" + adminPage);
    await clickSel('button[aria-label="Eliminar ZZZ F524 Admin boundary renamed"]');
    await waitFor('!!document.querySelector("[role=dialog]")');
    await evaluate(`[...document.querySelectorAll('[role=dialog] button')].find(b=>b.textContent.trim()==='Eliminar').click()`);
    await waitFor('!document.querySelector("[role=dialog]") && !document.body.innerText.includes("ZZZ F524 Admin boundary renamed")', "admin delete pagination product");
    adminCreatedId = null;
    assert.equal(filteredCount(), 24);
    assert.equal((await fetch(origin + "/catalogo/maderas-en-tablones?madera=" + adminBoundarySpecies + "&page=2", { redirect: "manual" })).status, 404);

    setAdminBoundarySize(48);
    assert.equal(filteredCount(), 48);
    const fortyNineId = await createBoundaryThroughAdmin("ZZZ F524 Admin boundary 49");
    assert.equal(db.prepare("SELECT tipoMadera FROM productos WHERE id=?").get(fortyNineId).tipoMadera, adminBoundarySpecies);
    assert.equal(filteredCount(), 49);
    response = await fetch(origin + "/catalogo/maderas-en-tablones?madera=" + adminBoundarySpecies + "&page=3", { redirect: "manual" });
    assert.equal(response.status, 200, "ADMIN create makes page 3 available without server restart");
    assert.equal(((await response.text()).match(/<article\b/g) ?? []).length, 1);
    adminPage = Math.ceil(db.prepare("SELECT count(*) AS count FROM productos").get().count / adminPageSize);
    await goto("/admin/productos?page=" + adminPage);
    await clickSel('button[aria-label="Eliminar ZZZ F524 Admin boundary 49"]');
    await waitFor('!!document.querySelector("[role=dialog]")');
    await evaluate(`[...document.querySelectorAll('[role=dialog] button')].find(b=>b.textContent.trim()==='Eliminar').click()`);
    await waitFor('!document.querySelector("[role=dialog]") && !document.body.innerText.includes("ZZZ F524 Admin boundary 49")', "admin delete 49th product");
    adminCreatedId = null;
    assert.equal(filteredCount(), 48);
    assert.equal((await fetch(origin + "/catalogo/maderas-en-tablones?madera=" + adminBoundarySpecies + "&page=3", { redirect: "manual" })).status, 404);
    console.log("F524_PAGINATION_ADMIN_MUTATIONS_OK");
  } finally {
    if (adminCreatedId) db.prepare("DELETE FROM productos WHERE id=?").run(adminCreatedId);
    if (adminBoundaryIds.length) db.prepare(`DELETE FROM productos WHERE id IN (${adminBoundaryIds.map(() => "?").join(",")})`).run(...adminBoundaryIds);
  }

  // Exercise the empty-catalog response with this disposable SQLite only.
  // Restore exact category rows in finally so following E2E checks keep their fixture.
  const catalogColumns = db.prepare("PRAGMA table_info('categorias')").all().map(column => column.name);
  const catalogRows = db.prepare("SELECT * FROM categorias ORDER BY id").all();
  const foreignKeysBefore = db.prepare("PRAGMA foreign_keys").get().foreign_keys;
  assert.ok(catalogRows.length > 0, "la fixture del catálogo debe comenzar con categorías sintéticas");
  const catalogInsert = db.prepare(`INSERT INTO categorias (${catalogColumns.map(name => `\"${name}\"`).join(",")}) VALUES (${catalogColumns.map(() => "?").join(",")})`);
  const emptyCatalogErrors = exceptions.length;
  let emptyCatalogResult;
  db.exec("PRAGMA foreign_keys=OFF");
  try {
    db.exec("DELETE FROM categorias");
    assert.equal(db.prepare("SELECT count(*) AS count FROM categorias").get().count, 0);
    await call("Network.deleteCookies", { name: "sjt-sede-v1", url: origin });
    await call("Emulation.setDeviceMetricsOverride", { width: 320, height: 568, deviceScaleFactor: 1, mobile: true, screenWidth: 320, screenHeight: 568 });
    await goto("/catalogo?fixture=empty-categories");
    const catalogResponse = [...documentResponses.values()].reverse().find(response => response.path === "/catalogo");
    assert.equal(catalogResponse?.status, 200, "el catálogo vacío debe responder correctamente");
    const emptyCatalog = await evaluate(`(()=>{const main=document.querySelector('main#main-content');const heading=main?.querySelector('h1');const recovery=main?.querySelector('a[href="/sedes"]');return {heading:heading?.textContent??null,visibleHeading:heading?.innerText??null,text:main?.innerText??"",recovery:recovery?{text:recovery.innerText.trim(),href:recovery.getAttribute("href")}:null,productLinks:[...main?.querySelectorAll('a[href^="/producto/"]')??[]].length,categoryLinks:[...main?.querySelectorAll('a[href^="/catalogo/"]')??[]].length,width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth}})()`);
    const normalizeVisibleText = value => value.normalize("NFC").replace(/\s+/gu, " ").trim().toLocaleLowerCase("es-PE");
    assert.equal(normalizeVisibleText(emptyCatalog.visibleHeading), normalizeVisibleText("Catálogo en preparación"),
      "el encabezado visible debe conservar el texto esperado, admitiendo solo capitalización y formato CSS");
    assert.equal(normalizeVisibleText(emptyCatalog.heading), normalizeVisibleText("Catálogo en preparación"),
      "el contenido semántico del encabezado debe preservar acentos y palabras");
    assert.match(emptyCatalog.text, /no hay categorías publicadas/i);
    assert.ok(emptyCatalog.recovery && emptyCatalog.recovery.text === "Ver sedes" && emptyCatalog.recovery.href === "/sedes");
    assert.equal(emptyCatalog.productLinks, 0, "el estado vacío no debe inventar productos");
    assert.equal(emptyCatalog.categoryLinks, 0, "el estado vacío no debe inventar categorías");
    assert.ok(emptyCatalog.scrollWidth <= emptyCatalog.width + 1, "el estado vacío debe caber en viewport de 320px");
    let recoveryFocused = false;
    for (let index = 0; index < 80 && !recoveryFocused; index++) {
      await call("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
      await call("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
      recoveryFocused = await evaluate(`document.activeElement===document.querySelector('main#main-content a[href="/sedes"]')`);
    }
    assert.equal(recoveryFocused, true, "la acción Ver sedes debe alcanzarse mediante teclado");
    await call("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await call("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await waitFor(`location.pathname === "/sedes"`, "empty catalog recovery navigation");
    assert.equal(exceptions.length, emptyCatalogErrors, "el estado vacío no debe generar excepciones inesperadas");
    emptyCatalogResult = emptyCatalog;
  } finally {
    db.exec("BEGIN IMMEDIATE");
    try {
      for (const row of catalogRows) catalogInsert.run(...catalogColumns.map(name => row[name]));
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    db.exec(`PRAGMA foreign_keys=${foreignKeysBefore ? "ON" : "OFF"}`);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), [], "la fixture restaurada debe conservar sus relaciones");
    assert.deepEqual(db.prepare("SELECT * FROM categorias ORDER BY id").all(), catalogRows, "la restauración debe conservar todas las filas originales");
    await call("Emulation.clearDeviceMetricsOverride");
  }
  console.log("F51_EMPTY_CATALOG_OK", JSON.stringify({ ...emptyCatalogResult, fixtureRowsRestored: catalogRows.length, foreignKeyCheck: "clean" }));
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
    const product = db.prepare("SELECT id, slug, imagenUrl FROM productos WHERE nombre = ?").get("Producto vendedor");
    assert.match(product.imagenUrl, /^\/uploads\/productos\/[^/]+\.webp$/);
    assert.ok(lstatSync(images + product.imagenUrl.slice(8)).isFile());
    assert.equal(db.prepare("SELECT url FROM producto_imagenes WHERE productoId=?").get(product.id).url, product.imagenUrl);
    await goto("/producto/" + product.slug);
    const uploadedProductImage = await evaluate(`(()=>{
      const image=document.querySelector('main > div.grid > div:first-child img');
      return image ? {alt:image.alt,source:decodeURIComponent(image.currentSrc)} : null;
    })()`);
    assert.ok(uploadedProductImage?.source.includes(product.imagenUrl), "la fotografía sintética válida permanece visible en la ficha");
    await capture("product-uploaded-image", "/producto/" + product.slug, 390, 844,
      "imagen PNG sintética publicada por el flujo de carga; no producto empresarial");
    console.log("F521_VALID_PRODUCT_IMAGE_PRESERVED_OK");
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
