import { lstatSync, readFileSync } from "node:fs";
import { isApprovedRemoteImage } from "./url-policy";

const CANONICAL_SITE_URL = "https://madererasanjudastadeo.com";

function originFrom(value: string | undefined): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username !== "" ||
      url.password !== "" ||
      url.pathname !== "/" ||
      url.search !== "" ||
      url.hash !== ""
    ) return null;
    return url;
  } catch {
    return null;
  }
}

function isolatedProductionTestOrigin(value: string | undefined): string | null {
  if (process.env.NODE_ENV !== "production" || process.env.SJT_ENV !== "production") return null;
  const match = process.env.SJT_DATA_ROOT?.match(/^\/tmp\/(sjt-test-[a-zA-Z0-9_-]+)\/runtime$/);
  if (!match) return null;
  try {
    const root = "/tmp/" + match[1];
    const rootStat = lstatSync(root);
    const marker = lstatSync(root + "/.synthetic");
    if (
      !rootStat.isDirectory() ||
      rootStat.uid !== process.getuid?.() ||
      (rootStat.mode & 0o077) !== 0 ||
      !marker.isFile() ||
      marker.nlink !== 1 ||
      marker.uid !== process.getuid?.() ||
      readFileSync(root + "/.synthetic", "utf8") !== "SJT-test-v1"
    ) return null;
    const site = originFrom(value);
    const auth = originFrom(process.env.AUTH_URL);
    if (
      !site ||
      !auth ||
      site.origin !== auth.origin ||
      site.protocol !== "http:" ||
      !["localhost", "127.0.0.1", "[::1]"].includes(site.hostname)
    ) return null;
    return site.origin;
  } catch {
    return null;
  }
}

export function getSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (process.env.NODE_ENV === "production" || process.env.SJT_ENV === "production") {
    const synthetic = isolatedProductionTestOrigin(configured);
    if (synthetic) return synthetic;
    if (configured === undefined || configured === "") return CANONICAL_SITE_URL;
    const site = originFrom(configured);
    if (!site || site.origin !== CANONICAL_SITE_URL) {
      throw new Error("NEXT_PUBLIC_SITE_URL debe ser el dominio canónico autorizado");
    }
    return CANONICAL_SITE_URL;
  }
  if (configured === undefined || configured === "") return "http://localhost:3000";
  const site = originFrom(configured);
  if (!site) throw new Error("NEXT_PUBLIC_SITE_URL debe ser un origen HTTP(S) explícito");
  return site.origin;
}

/** One deployment origin for uploads. Never infer it from request headers. */
export function getUploadOrigin(): string | null {
  if (process.env.NODE_ENV !== "production" && process.env.SJT_ENV !== "production") {
    return getSiteUrl();
  }
  const auth = process.env.AUTH_URL;
  if (auth === CANONICAL_SITE_URL || auth === "https://theedudev.com") return auth;
  const synthetic = isolatedProductionTestOrigin(process.env.NEXT_PUBLIC_SITE_URL);
  return auth === synthetic ? synthetic : null;
}

export function toAbsoluteUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return pathOrUrl;
  if (isApprovedRemoteImage(pathOrUrl)) return pathOrUrl;
  if (
    !pathOrUrl.startsWith("/") ||
    pathOrUrl.startsWith("//") ||
    pathOrUrl.includes("\\") ||
    /[\u0000-\u001f\u007f]/u.test(pathOrUrl)
  ) return "";
  return `${getSiteUrl()}${pathOrUrl}`;
}
