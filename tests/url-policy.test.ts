import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isApprovedRemoteImage, isSafeSocialUrl, safeAdminRedirectPath } from "../src/shared/lib/url-policy";
import { getSiteUrl, toAbsoluteUrl } from "../src/shared/lib/site-url";
import { redSocialFormSchema } from "../src/admin/redes/schema";
import { authConfig } from "../src/admin/auth/config";

describe("política contextual de URLs del Grupo 2", () => {
  it("acepta HTTPS legítimo y conserva query y fragmento", () => {
    const value = "https://example.invalid/perfil?from=panel#contacto";
    assert.equal(isSafeSocialUrl(value), true);
    assert.equal(redSocialFormSchema.safeParse({ nombre: "Red", url: value, icono: "facebook" }).success, true);
  });

  it("aplica el máximo UTF-16 y rechaza valores ambiguos o no HTTPS", () => {
    for (const value of [
      "http://example.invalid", "javascript:alert(1)", "data:text/html,x", "file:///tmp/a",
      "ftp://example.invalid/a", "/perfil", "//example.invalid/a", "https:\\\\example.invalid",
      "https://user:secret@example.invalid", "https://example.invalid:8443/a", "https://example.invalid/a b",
      "https://example.invalid/%0a", "https://example.invalid/%zz", "https://exa\u0000mple.invalid",
      "https://example.invalid/" + "x".repeat(2048),
    ]) assert.equal(isSafeSocialUrl(value), false, value);
    assert.equal(isSafeSocialUrl("https://example.invalid/" + "x".repeat(2048 - "https://example.invalid/".length)), true);
    assert.equal(isSafeSocialUrl("https://example.invalid/🪵".repeat(1024)), false);
  });

  it("solo clasifica como externas las referencias de los dos hosts exactos", () => {
    assert.equal(isApprovedRemoteImage("https://images.unsplash.com/photo-1?w=400"), true);
    assert.equal(isApprovedRemoteImage("https://lh3.googleusercontent.com/a/photo"), true);
    for (const value of [
      "https://sub.images.unsplash.com/a", "https://images.unsplash.com.evil.invalid/a",
      "https://user@images.unsplash.com/a", "https://images.unsplash.com:444/a",
      "http://images.unsplash.com/a", "//images.unsplash.com/a",
    ]) assert.equal(isApprovedRemoteImage(value), false, value);
  });

  it("restringe destinos a rutas administrativas inequívocas y preserva query", () => {
    assert.equal(safeAdminRedirectPath("/admin"), "/admin");
    assert.equal(safeAdminRedirectPath("/admin/productos?estado=activo#lista"), "/admin/productos?estado=activo#lista");
    for (const value of [
      "//example.invalid/admin", "https://example.invalid/admin", "/administrator", "/admin-falso",
      "/admin\\\\example.invalid", "/admin//productos", "/admin/../login", "/admin/%2e%2e/login",
      "/admin/%252e%252e/login", "/admin%2f..%2flogin", "/admin\u0000/usuarios", "not-a-path",
    ]) assert.equal(safeAdminRedirectPath(value), null, value);
  });

  it("aplica la misma frontera a callbacks Auth.js y conserva logout interno", async () => {
    const redirect = authConfig.callbacks?.redirect;
    assert.ok(redirect);
    const run = (url: string) => redirect({ url, baseUrl: "http://localhost:3000" });
    assert.equal(await run("/admin/productos?estado=activo"), "http://localhost:3000/admin/productos?estado=activo");
    assert.equal(await run("http://localhost:3000/admin/login"), "http://localhost:3000/admin/login");
    for (const url of [
      "https://example.invalid/admin", "//example.invalid/admin", "/administrator", "/admin-falso",
      "/admin/%2e%2e/login", "http://localhost:3000/admin\\\\example.invalid",
    ]) assert.equal(await run(url), "http://localhost:3000/admin/productos", url);
  });

  it("usa el origen explícito en entorno no productivo y el dominio canónico en producción", () => {
    const keys = ["NODE_ENV", "SJT_ENV", "NEXT_PUBLIC_SITE_URL"] as const;
    const env = process.env as Record<string, string | undefined>;
    const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
    try {
      env.NODE_ENV = "test";
      env.SJT_ENV = "test";
      env.NEXT_PUBLIC_SITE_URL = "http://127.0.0.1:3210";
      assert.equal(getSiteUrl(), "http://127.0.0.1:3210");
      assert.equal(toAbsoluteUrl("/producto/madera"), "http://127.0.0.1:3210/producto/madera");
      assert.equal(toAbsoluteUrl("https://example.invalid/image.png"), "");
      env.NODE_ENV = "production";
      env.SJT_ENV = "production";
      delete env.NEXT_PUBLIC_SITE_URL;
      assert.equal(getSiteUrl(), "https://madererasanjudastadeo.com");
      env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
      assert.throws(() => getSiteUrl(), /dominio canónico autorizado/);
    } finally {
      for (const key of keys) {
        if (previous[key] === undefined) delete env[key];
        else env[key] = previous[key]!;
      }
    }
  });
});
