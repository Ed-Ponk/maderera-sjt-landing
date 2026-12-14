import { validVersion } from "./policy";
import type { NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";

/**
 * Configuración de Auth.js. Edge-safe: NO importa prisma/bcrypt en top-level.
 * El único punto de entrada a Node (BD + hash) es verify-credentials,
 * cargado dinámicamente dentro del callback authorize.
 */
export const authConfig: NextAuthConfig = {
  logger: {
    error(error) {
      // Nunca registrar el cuerpo del callback ni su causa interna.
      if ("type" in error && error.type === "CredentialsSignin") return;
      console.error("Auth.js", error instanceof Error ? error.name : "AuthError");
    },
  },
  pages: {
    signIn: "/admin/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 86400,
  },
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Contraseña", type: "password" },
      },
      authorize: async (credentials) => {
        const [{ headers }, { verifyCredentials }, rateLimit] = await Promise.all([
          import("next/headers"),
          import("./verify-credentials"),
          import("./rate-limit"),
        ]);

        const hdrs = await headers();
        return rateLimit.protection().login(hdrs, credentials?.email, () => verifyCredentials(credentials));
      },
    }),
  ],
  callbacks: {
    authorized() {
      return true;
    },
    jwt({ token, user }) {
      if (user) {
        token.sessionVersion = user.sessionVersion;
        token.id = user.id;
        token.rol = user.rol;
      }
      return validVersion(token.sessionVersion) && typeof token.id === "string" && token.id.trim() ? token : null;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.sessionVersion = token.sessionVersion;
        session.user.id = token.id as string;
        session.user.rol = token.rol as string;
      }
      return session;
    },
  },
};
