// Dec 14 (Jonathan: "you have to be a member to even use Y Combinator, right?"): a founder confirms their email with a
// 6-digit code before they can talk to the interviewer or send the form, like an account at the door. The page keeps a
// signed pass (email and expiry, signed with AUTH_SECRET) and sends it in the X-Founder-Pass header; a header rather than
// a cookie, so it also works when /apply sits inside a firm's own site.
const enc = new TextEncoder();
const b64 = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function mac(secret, text) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode("founder-pass:" + text)));
}

export const PASS_DAYS = 30;

export async function makePass(secret, email, nowSecs, days = PASS_DAYS) {
  const body = b64(enc.encode(JSON.stringify({ e: email, x: nowSecs + days * 86400 })));
  return body + "." + b64(await mac(secret, body));
}

// The email the pass was made for, or null if it is missing, forged or expired.
export async function readPass(secret, token, nowSecs) {
  if (typeof token !== "string" || token.length > 600 || !/^[\w-]+\.[\w-]+$/.test(token)) return null;
  const [body, sig] = token.split(".");
  let given; try { given = unb64(sig); } catch { return null; }
  const want = await mac(secret, body);
  if (given.length !== want.length || given.reduce((d, c, i) => d | (c ^ want[i]), 0) !== 0) return null;
  let p; try { p = JSON.parse(new TextDecoder().decode(unb64(body))); } catch { return null; }
  return p && typeof p.e === "string" && Number.isFinite(p.x) && p.x > nowSecs ? p.e : null;
}
