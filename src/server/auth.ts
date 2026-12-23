import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "wardrobe_session";
const DAYS = 90;
const secret = () => process.env.APP_PASSWORD?.trim() || null;

export const authEnabled = () => secret() !== null;
const sign = (exp: string, key: string) => createHmac("sha256", key).update(`wardrobe:${exp}`).digest("hex");
const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

export const checkPassword = (input: string) => secret() === null || same(input, secret()!);
export function createSession() {
  const exp = String(Date.now() + DAYS * 86400000);
  return { value: `${exp}.${sign(exp, secret()!)}`, maxAge: DAYS * 86400 };
}
export function isValidSession(cookie: string | undefined): boolean {
  const key = secret();
  if (key === null) return true;
  const [exp, sig] = (cookie ?? "").split(".");
  return Boolean(exp && sig) && Number(exp) > Date.now() && same(sig, sign(exp, key));
}
