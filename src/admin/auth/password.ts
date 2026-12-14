import { fitsBcrypt } from "./policy";
import bcrypt from "bcryptjs";

export function hashPassword(plain: string): Promise<string> {
  if (!fitsBcrypt(plain) || Array.from(plain).length < 15) throw Error("Contraseña inválida");
  return bcrypt.hash(plain, 12);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  if (!fitsBcrypt(plain)) return Promise.resolve(false);
  return bcrypt.compare(plain, hash);
}
