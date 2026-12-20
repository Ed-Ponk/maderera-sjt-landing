import { readFileSync } from "node:fs";
import { it } from "node:test";
import assert from "node:assert/strict";

// Run against the production image built with a migrated, empty SQLite database.
const readManifest = name => JSON.parse(readFileSync(".next/" + name, "utf8"));
const prerender = readManifest("prerender-manifest.json");
const routes = readManifest("routes-manifest.json");
for (const page of ["/catalogo/[categorySlug]", "/producto/[productSlug]", "/sedes/[sedeSlug]"]) {
  it(page + " accepts runtime slugs without static fallback", () => {
    assert.ok(routes.dynamicRoutes.some(route => route.page === page));
    assert.equal(Object.hasOwn(prerender.dynamicRoutes, page), false);
  });
}
