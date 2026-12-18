import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { organizationStructuredData, storeStructuredData } from "../src/shared/lib/structured-data";
import { getSiteUrl } from "../src/shared/lib/site-url";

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
