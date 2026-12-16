"use strict";

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Next.js 15 synchronously requires its mock module.
const fs = require("node:fs");
const expectedFamilies = new Set([
  "Big Shoulders",
  "Big Shoulders Stencil",
  "Archivo",
  "JetBrains Mono",
]);

module.exports = new Proxy(Object.create(null), {
  get(_target, requestUrl) {
    if (typeof requestUrl !== "string") return undefined;

    const url = new URL(requestUrl);
    if (url.origin !== "https://fonts.googleapis.com") {
      throw new Error("Unexpected synthetic font request origin");
    }

    const family = (url.searchParams.get("family") || "").split(":", 1)[0];
    if (!expectedFamilies.has(family)) {
      throw new Error(`Unexpected next/font/google family: ${family}`);
    }

    const log = process.env.SJT_FONT_MOCK_REQUEST_LOG;
    if (log) fs.appendFileSync(log, `${family}\n`, { mode: 0o600 });

    const encodedFamily = encodeURIComponent(family);
    return [
      "/* latin */",
      "@font-face {",
      `  font-family: '${family}';`,
      "  font-style: normal;",
      "  font-weight: 100 900;",
      `  src: url(https://fonts.gstatic.com/s/sjt-synthetic/${encodedFamily}.woff2) format('woff2');`,
      "  unicode-range: U+0000-00FF;",
      "}",
    ].join("\n");
  },
});
