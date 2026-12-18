import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { JsonLd } from "../src/shared/components/JsonLd";
import { organizationStructuredData, productStructuredData, storeStructuredData, type ProductStructuredDataInput } from "../src/shared/lib/structured-data";
import { getSiteUrl } from "../src/shared/lib/site-url";

Object.assign(globalThis, { React });

const origin = getSiteUrl();
const organizationId = origin + "/#organization";
const baseBranch = {
  id: "fixture-branch",
  slug: "fixture-branch",
  nombre: "Sede sintética",
  direccion: "Dirección sintética, con texto preservado. ",
  activa: true,
  esProximamente: false,
};

const baseProduct: ProductStructuredDataInput = {
  slug: "producto-sintetico",
  nombre: "Tablón sintético",
  categoriaNombre: "Maderas en tablones",
  descripcion: "Descripción sintética visible",
  imagen: null,
  tipoProducto: "MADERA_TABLON",
};

describe("Datos estructurados de Organization y Store", () => {
  it("emite identidad canónica respaldada y omite campos empresariales desconocidos", () => {
    assert.deepEqual(organizationStructuredData(), {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": organizationId,
      name: "Maderera San Judas Tadeo",
      url: origin + "/",
      logo: origin + "/images/logo_maderera_san_judas_tadeo.png",
    });
  });

  it("no construye Store para entidad ausente, inactiva o próxima", () => {
    assert.equal(storeStructuredData(null), null);
    assert.equal(storeStructuredData(undefined), null);
    assert.equal(storeStructuredData({ ...baseBranch, activa: false }), null);
    assert.equal(storeStructuredData({ ...baseBranch, esProximamente: true }), null);
  });

  it("relaciona Store con Organization y conserva solo la dirección textual", () => {
    const result = storeStructuredData({ ...baseBranch, telefono: "51900000099", horario: "06:00–18:00" } as typeof baseBranch);
    assert.ok(result);
    assert.equal(result["@context"], "https://schema.org");
    assert.equal(result["@type"], "Store");
    assert.equal(result["@id"], origin + "/sedes/fixture-branch#store");
    assert.equal(result.name, "Maderera San Judas Tadeo - Sede Sede sintética");
    assert.equal(result.url, origin + "/sedes/fixture-branch");
    assert.deepEqual(result.parentOrganization, { "@id": organizationId });
    assert.equal(result.address, baseBranch.direccion);
    assert.equal("telephone" in result, false);
    assert.equal("openingHours" in result, false);
    assert.equal("openingHoursSpecification" in result, false);
    assert.equal("specialOpeningHoursSpecification" in result, false);
    assert.equal("addressLocality" in result, false);
    assert.equal("addressRegion" in result, false);
    assert.equal("addressCountry" in result, false);
    assert.equal("postalCode" in result, false);

    const emptyAddress = storeStructuredData({ ...baseBranch, direccion: "   " });
    assert.ok(emptyAddress);
    assert.equal("address" in emptyAddress, false);
  });

  it("filtra imágenes de Store con la política pública exacta", () => {
    const referential = storeStructuredData({
      ...baseBranch,
      imagen: "https://images.unsplash.com/photo-1472851294608-062f824d29cc?w=1200&q=80",
    });
    assert.ok(referential);
    assert.equal("image" in referential, false);

    const invalid = storeStructuredData({ ...baseBranch, imagen: "javascript:alert(1)" });
    assert.ok(invalid);
    assert.equal("image" in invalid, false);

    const valid = storeStructuredData({
      ...baseBranch,
      imagen: "/uploads/sedes/1712345678901-12345678-1234-4123-8123-123456789abc.webp",
    });
    assert.ok(valid);
    assert.equal(valid.image, origin + "/uploads/sedes/1712345678901-12345678-1234-4123-8123-123456789abc.webp");
  });

  it("conserva Unicode y texto adversarial íntegros en la dirección textual", () => {
    const address = 'Calle Ñandú & "Robles" </script><script>injection</script> ☃';
    const result = storeStructuredData({ ...baseBranch, direccion: address });
    assert.ok(result);
    assert.equal(result.address, address);
  });
});

describe("Datos estructurados de Product", () => {
  it("emite identidad canónica, datos públicos y omite relaciones empresariales no confirmadas", () => {
    const result = productStructuredData(baseProduct);
    const url = origin + "/producto/producto-sintetico";
    assert.deepEqual(result, {
      "@context": "https://schema.org",
      "@type": "Product",
      "@id": url + "#product",
      name: "Tablón sintético",
      url,
      category: "Maderas en tablones",
      description: "Descripción sintética visible",
    });
    for (const field of ["brand", "manufacturer", "seller", "parentOrganization", "distributor", "sku", "mpn", "gtin", "offers", "availability", "aggregateRating", "review"]) {
      assert.equal(field in result, false, `${field} no debe emitirse`);
    }
  });

  it("omite la descripción vacía sin alterar la política de URL", () => {
    for (const descripcion of ["", "   ", null, undefined]) {
      const result = productStructuredData({ ...baseProduct, descripcion });
      assert.equal("description" in result, false);
      assert.equal(result.url, origin + "/producto/producto-sintetico");
    }
  });

  it("acepta solo imágenes públicas apropiadas y excluye recursos corporativos", () => {
    const validLocal = productStructuredData({ ...baseProduct, imagen: "/uploads/productos/1712345678901-12345678-1234-4123-8123-123456789abc.webp" });
    assert.equal(validLocal.image, origin + "/uploads/productos/1712345678901-12345678-1234-4123-8123-123456789abc.webp");

    const validExternal = productStructuredData({ ...baseProduct, imagen: "https://images.unsplash.com/photo-1234567890?w=800" });
    assert.equal(validExternal.image, "https://images.unsplash.com/photo-1234567890?w=800");

    const omittedImages = [
      "https://images.unsplash.com/photo-1472851294608-062f824d29cc?w=1200&q=80",
      "/images/logo_maderera_san_judas_tadeo.png",
      "/images/logo_maderera_san_judas_tadeo_white.png",
      "/images/maderera-san-judas-og.png",
      "javascript:alert(1)",
      "",
      null,
      undefined,
    ];
    for (const imagen of omittedImages) {
      const result = productStructuredData({ ...baseProduct, imagen });
      assert.equal("image" in result, false, `imagen no apropiada: ${String(imagen)}`);
    }
  });

  it("representa únicamente atributos públicos con condiciones, valores y unidades visibles", () => {
    const result = productStructuredData({
      ...baseProduct,
      tipoMadera: "  Cachimbo " ,
      densidad: "0.68 g/cm³",
      humedad: "12%–15%",
      espesorMm: 50.8,
      anchoMm: 203.2,
      largoMm: 3048,
      medidasDisplay: '2\" x 8\" x 10\'',
    });
    assert.deepEqual(result.additionalProperty, [
      { "@type": "PropertyValue", name: "Especie", value: "  Cachimbo " },
      { "@type": "PropertyValue", name: "Densidad", value: "0.68 g/cm³" },
      { "@type": "PropertyValue", name: "Humedad", value: "12%–15%" },
      { "@type": "PropertyValue", name: "Espesor", value: 50.8, unitCode: "MMT" },
      { "@type": "PropertyValue", name: "Ancho", value: 203.2, unitCode: "MMT" },
      { "@type": "PropertyValue", name: "Largo", value: 3048, unitCode: "MMT" },
    ]);

    const processed = productStructuredData({
      ...baseProduct,
      tipoProducto: "TABLERO_PROCESADO",
      tipoMadera: "No se muestra como especie",
      espesorMm: 0,
      anchoMm: Number.NaN,
      largoMm: null,
      densidad: "  ",
      humedad: null,
      medidasDisplay: "  1.22m x 2.44m x 18mm  ",
    });
    assert.deepEqual(processed.additionalProperty, [
      { "@type": "PropertyValue", name: "Medidas", value: "  1.22m x 2.44m x 18mm  " },
    ]);

    const empty = productStructuredData({ ...baseProduct, tipoMadera: " ", densidad: "", humedad: "\t", espesorMm: 0 });
    assert.equal("additionalProperty" in empty, false);
  });

  it("conserva Unicode y serializa contenido adversarial sin crear otro script", () => {
    const product = {
      ...baseProduct,
      nombre: 'Ñandú & "Robles" </script><script>name()</script> ☃',
      categoriaNombre: "Triplay <script>category()</script>",
      descripcion: '</script><script>window.__productInjected=true</script> & "comillas" ☃',
      tipoMadera: "Madera </script><script>species()</script>",
    };
    const result = productStructuredData(product);
    const html = renderToStaticMarkup(React.createElement(JsonLd, { data: result }));
    const scripts = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert.equal(scripts.length, 1);
    const parsed = JSON.parse(scripts[0][1]);
    assert.deepEqual(parsed, result);
    assert.equal(parsed.name, product.nombre);
    assert.equal(parsed.category, product.categoriaNombre);
    assert.equal(parsed.description, product.descripcion);
    assert.ok(Array.isArray(parsed.additionalProperty));
    assert.equal(parsed.additionalProperty[0].value, product.tipoMadera);
    assert.equal(html.includes("<script>window.__productInjected"), false);
  });
});
