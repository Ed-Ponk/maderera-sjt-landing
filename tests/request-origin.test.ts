import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readdirSync } from "node:fs";
import { it } from "node:test";
import { isAllowedRequestOrigin } from "../src/admin/auth/origin-policy";

it("compara un único Origin serializado con el origen configurado", () => {
  const allowed = "https://madererasanjudastadeo.com";
  for (const valid of [allowed, "HTTPS://MADERERASANJUDASTADEO.COM", "https://madererasanjudastadeo.com:443"]) {
    assert.equal(isAllowedRequestOrigin(valid, allowed), true, valid);
  }
  for (const invalid of [
    null,
    "",
    "null",
    "https://attacker.invalid",
    "http://madererasanjudastadeo.com",
    "https://madererasanjudastadeo.com:444",
    "https://madererasanjudastadeo.com:0443",
    "https://%6dadererasanjudastadeo.com",
    "https://user@madererasanjudastadeo.com",
    "https://madererasanjudastadeo.com/path",
    "https://madererasanjudastadeo.com/?q=x",
    "https://madererasanjudastadeo.com/#x",
    "https://madererasanjudastadeo.com, https://attacker.invalid",
    "https:\\madererasanjudastadeo.com",
    " https://madererasanjudastadeo.com",
    "https://madererasanjudastadeo.com\n",
    "not a URL",
  ]) assert.equal(isAllowedRequestOrigin(invalid, allowed), false, String(invalid));
});

it("rechaza Origin antes de leer multipart o adquirir procesamiento", async () => {
  let pulls = 0;
  const calls = { auth: 0, userBudget: 0, slot: 0, formData: 0, arrayBuffer: 0, sharp: 0, publish: 0 };
  const require = createRequire(import.meta.url);
  const restore: Array<() => void> = [];
  const substitute = (id: string, exports: object) => {
    const path = require.resolve(id);
    require(path);
    const entry = require.cache[path];
    assert.ok(entry);
    const original = entry.exports;
    entry.exports = exports;
    restore.push(() => { entry.exports = original; });
  };
  substitute("../src/admin/auth/current-user", { getCurrentUser: async () => { calls.auth++; return null; } });
  substitute("../src/admin/auth/rate-limit", { protection: () => ({
    upload: () => 0,
    uploadUser: () => { calls.userBudget++; return 0; },
    event: () => undefined,
  }) });
  substitute("../src/admin/lib/images", {
    IMAGE_TARGETS: ["productos", "sedes", "contenido"],
    publishImage: async () => { calls.publish++; throw new Error("unexpected publish"); },
  });
  substitute("../src/admin/lib/image-input", {
    ImageError: class ImageError extends Error { status = 400; reason = "invalid"; },
    readImage: async () => { calls.formData++; throw new Error("unexpected read"); },
  });
  substitute("../src/admin/lib/image-processing", {
    withImageSlot: async (job: () => Promise<unknown>) => { calls.slot++; return job(); },
    transformImage: async () => { calls.sharp++; throw new Error("unexpected Sharp"); },
  });
  const body = new ReadableStream<Uint8Array>({
    pull() { pulls++; },
  }, { highWaterMark: 0 });
  const slotsKey = Symbol.for("sjt.admin.images.active.v1");
  const registry = globalThis as typeof globalThis & { [slotsKey]?: Set<symbol> };
  const beforeSlots = registry[slotsKey]?.size ?? 0;
  try {
    const { POST } = await import("../src/app/api/uploads/route");
    const request = new Request("http://localhost:3000/api/uploads?target=productos", {
      method: "POST",
      headers: {
        origin: "https://attacker.invalid",
        "content-type": "multipart/form-data; boundary=synthetic",
      },
      body,
      duplex: "half",
    } as RequestInit);
    Object.defineProperties(request, {
      formData: { value: async () => { calls.formData++; throw new Error("unexpected formData"); } },
      arrayBuffer: { value: async () => { calls.arrayBuffer++; throw new Error("unexpected arrayBuffer"); } },
    });
    const beforeFiles = readdirSync(process.env.IMAGES_ROOT!, { recursive: true }).sort();
    const { prisma } = await import("../src/shared/lib/prisma");
    const beforeUsers = await prisma.usuario.count();
    const response = await POST(request);
    assert.equal(response.status, 403);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { error: "Origen de solicitud no permitido" });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(pulls, 0);
    assert.equal(registry[slotsKey]?.size ?? 0, beforeSlots);
    assert.deepEqual(calls, { auth: 0, userBudget: 0, slot: 0, formData: 0, arrayBuffer: 0, sharp: 0, publish: 0 });
    assert.deepEqual(readdirSync(process.env.IMAGES_ROOT!, { recursive: true }).sort(), beforeFiles);
    assert.equal(await prisma.usuario.count(), beforeUsers);
  } finally {
    for (const reset of restore.reverse()) reset();
  }
});
