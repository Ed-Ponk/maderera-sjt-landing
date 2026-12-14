import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    rol?: string;
    sessionVersion?: number;
  }

  interface Session {
    user: {
      id: string;
      rol?: string;
      sessionVersion?: number;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    rol?: string;
    sessionVersion?: number;
  }
}
