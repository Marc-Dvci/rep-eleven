const encoder = new TextEncoder();
const decoder = new TextDecoder();

const toBase64 = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
const fromBase64 = (text: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));

/** One secret gives two keys, so that a signature can never be read as a session. */
async function key(secret: string, use: "session" | "state"): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", fromBase64(secret), "HKDF", false, ["deriveKey"]);
  const from = { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: encoder.encode(`rep-eleven ${use}`) };
  return use === "session"
    ? crypto.subtle.deriveKey(from, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"])
    : crypto.subtle.deriveKey(from, base, { name: "HMAC", hash: "SHA-256", length: 256 }, false, ["sign", "verify"]);
}

/** Encrypts a text so that only this server can read or change it. */
export async function seal(text: string, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(secret, "session"), encoder.encode(text));
  return `${toBase64(iv)}.${toBase64(new Uint8Array(data))}`;
}

/** The sealed text, or nothing if it was changed, cut or sealed with another key. */
export async function open(sealed: string, secret: string): Promise<string | undefined> {
  const [iv, data] = sealed.split(".");
  if (!iv || !data) return undefined;
  try {
    return decoder.decode(
      await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: fromBase64(iv) },
        await key(secret, "session"),
        fromBase64(data),
      ),
    );
  } catch {
    return undefined;
  }
}

export async function sign(text: string, secret: string): Promise<string> {
  const mark = await crypto.subtle.sign("HMAC", await key(secret, "state"), encoder.encode(text));
  return `${text}.${toBase64(new Uint8Array(mark))}`;
}

/** The signed text, or nothing if the signature doesn't fit. */
export async function verify(signed: string, secret: string): Promise<string | undefined> {
  const cut = signed.lastIndexOf(".");
  if (cut < 1) return undefined;
  const text = signed.slice(0, cut);
  try {
    const good = await crypto.subtle.verify(
      "HMAC",
      await key(secret, "state"),
      fromBase64(signed.slice(cut + 1)),
      encoder.encode(text),
    );
    return good ? text : undefined;
  } catch {
    return undefined;
  }
}
