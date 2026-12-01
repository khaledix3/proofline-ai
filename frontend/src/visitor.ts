/** Anonymous per-browser id so your uploads stay visible only to you. */
const KEY = "proofline-visitor";
let token = "";
export function visitorToken(): string {
  if (token) return token;
  try {
    token = localStorage.getItem(KEY) ?? "";
  } catch {
    /* Storage may be unavailable. */
  }
  if (token.length < 16) {
    token =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `v-${Date.now()}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
    try {
      localStorage.setItem(KEY, token);
    } catch {
      /* Session-only token. */
    }
  }
  return token;
}
