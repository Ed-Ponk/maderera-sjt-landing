import { isIP } from "node:net";

export function ipMode(value = process.env.SJT_CLIENT_IP_MODE ?? "off") {
  if (value === "off" || value === "single-proxy") return value;
  throw new Error("SJT_CLIENT_IP_MODE inválido");
}

// null: sin dimensión IP. undefined: frontera configurada pero incumplida.
export function clientIP(headers: Pick<Headers, "get">, mode: ReturnType<typeof ipMode>) {
  if (mode === "off") return null;
  const raw = headers.get("x-sjt-client-ip");
  if (!raw || raw.length > 45 || raw.includes("%")) return undefined;
  switch (isIP(raw)) {
    case 4: return raw;
    case 6: {
      const ip = new URL("http://[" + raw + "]/").hostname.slice(1, -1);
      if (!ip.startsWith("::ffff:")) return ip;
      const [hi, lo] = ip.slice(7).split(":").map(word => parseInt(word, 16));
      return [hi >> 8, hi & 255, lo >> 8, lo & 255].join(".");
    }
    default: return undefined;
  }
}
