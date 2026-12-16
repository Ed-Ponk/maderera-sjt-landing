"use strict";

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Node preload must remain CommonJS.
const fs = require("node:fs");
// eslint-disable-next-line @typescript-eslint/no-require-imports -- Node preload must remain CommonJS.
const net = require("node:net");
// eslint-disable-next-line @typescript-eslint/no-require-imports -- Node preload must remain CommonJS.
const dns = require("node:dns");

const attemptLog = process.env.SJT_BUILD_NETWORK_ATTEMPT_LOG;
if (!attemptLog) throw new Error("Build network guard requires an attempt log");

function isLoopback(host) {
  const normalized = String(host || "").replace(/^\[|\]$/g, "").toLowerCase();
  if (normalized === "localhost" || normalized.endsWith(".localhost")) return true;
  const family = net.isIP(normalized);
  return family === 4
    ? normalized.startsWith("127.")
    : family === 6 && (normalized === "::1" || normalized.startsWith("::ffff:127."));
}

function record(kind, host) {
  fs.appendFileSync(attemptLog, `${kind} ${String(host)}\n`, { mode: 0o600 });
  const error = new Error(`External network blocked during synthetic build: ${host}`);
  error.code = "SJT_EXTERNAL_NETWORK_BLOCKED";
  return error;
}

function socketHost(args) {
  const first = args[0];
  if (first && typeof first === "object") {
    if (first.path || first.socketPath) return null;
    return first.host || first.hostname || (first.port ? "localhost" : null);
  }
  if (typeof first === "number") return args[1] || "localhost";
  if (typeof first === "string") {
    if (args.length === 1 && (first.startsWith("/") || first.includes("\\0"))) return null;
    return first;
  }
  return null;
}

const originalConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function guardedConnect(...args) {
  const host = socketHost(args);
  if (host && !isLoopback(host)) throw record("socket.connect", host);
  return originalConnect.apply(this, args);
};

const originalLookup = dns.lookup;
dns.lookup = function guardedLookup(hostname, options, callback) {
  if (!isLoopback(hostname)) {
    const cb = typeof options === "function" ? options : callback;
    const error = record("dns.lookup", hostname);
    if (typeof cb === "function") {
      queueMicrotask(() => cb(error));
      return undefined;
    }
    throw error;
  }
  return originalLookup.call(this, hostname, options, callback);
};

for (const method of ["resolve", "resolve4", "resolve6", "resolveAny", "resolveCname",
  "resolveMx", "resolveNaptr", "resolveNs", "resolvePtr", "resolveSoa", "resolveSrv", "resolveTxt"]) {
  const original = dns[method];
  if (typeof original !== "function") continue;
  dns[method] = function guardedResolve(hostname, ...args) {
    if (isLoopback(hostname)) return original.call(this, hostname, ...args);
    const callback = args.at(-1);
    const error = record(`dns.${method}`, hostname);
    if (typeof callback === "function") {
      queueMicrotask(() => callback(error));
      return undefined;
    }
    throw error;
  };
}
