// Notfallcodes, E-Mail-Codes und TOTP-Prüfung. Klartext wird nicht gespeichert, nur SHA-256.
// Die Authenticator-App ist der vorgesehene Weg. Der E-Mail-Code ist der schwächere Ersatz.
import { sha256 } from './sha256';

export const NOTFALL_ANZAHL = 8;
export const EMAIL_GUELTIG_MS = 10 * 60 * 1000;
export const MAX_VERSUCHE = 5;

export interface Notfallcode { hash: string; benutzt: boolean }
export interface EmailCode { hash: string; ablauf: number; versuche: number }

const NOTFALL_ZEICHEN = 'abcdefghijkmnpqrstuvwxyz23456789';

export function codeHash(art: 'notfall' | 'email', code: string): string {
  return sha256(`${art}:${art === 'email' ? code.replace(/\s/g, '') : code.replace(/[\s-]/g, '').toLowerCase()}`);
}

export function zufaelligerNotfallcode(bytes: Uint8Array = crypto.getRandomValues(new Uint8Array(8))): string {
  const zeichen = [...bytes].map((b) => NOTFALL_ZEICHEN[b % NOTFALL_ZEICHEN.length]).join('');
  return `${zeichen.slice(0, 4)}-${zeichen.slice(4)}`;
}

/** Neue Codes. Die alten Hashes werden vom Aufrufer ersetzt und gelten damit nicht mehr. */
export function notfallcodesErzeugen(zufall: () => string = zufaelligerNotfallcode): { klartext: string[]; eintraege: Notfallcode[] } {
  const klartext = Array.from({ length: NOTFALL_ANZAHL }, zufall);
  return { klartext, eintraege: klartext.map((klar) => ({ hash: codeHash('notfall', klar), benutzt: false })) };
}

export function notfallcodePruefen(eintraege: Notfallcode[], code: string, versuche: number):
  { ok: true; eintraege: Notfallcode[] } | { ok: false; versuche: number; fehler: string } {
  if (versuche >= MAX_VERSUCHE) return { ok: false, versuche, fehler: 'Zu viele Versuche. Bitte neue Notfallcodes erzeugen oder einen Administrator bitten.' };
  const hash = codeHash('notfall', code);
  const index = eintraege.findIndex((e) => !e.benutzt && e.hash === hash);
  if (index < 0) {
    const neu = versuche + 1;
    return { ok: false, versuche: neu, fehler: neu >= MAX_VERSUCHE ? 'Zu viele Versuche. Bitte neue Notfallcodes erzeugen oder einen Administrator bitten.' : 'Notfallcode stimmt nicht oder wurde schon benutzt.' };
  }
  return { ok: true, eintraege: eintraege.map((e, i) => (i === index ? { ...e, benutzt: true } : e)) };
}

export function emailCodeErzeugen(jetzt: number, zufall: () => string = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0')):
  { klartext: string; eintrag: EmailCode } {
  const klartext = zufall();
  return { klartext, eintrag: { hash: codeHash('email', klartext), ablauf: jetzt + EMAIL_GUELTIG_MS, versuche: 0 } };
}

export function emailCodePruefen(eintrag: EmailCode | undefined, code: string, jetzt: number):
  { ok: true } | { ok: false; eintrag?: EmailCode; fehler: string } {
  if (!eintrag) return { ok: false, fehler: 'Zuerst einen E-Mail-Code anfordern.' };
  if (jetzt > eintrag.ablauf) return { ok: false, fehler: 'Der E-Mail-Code ist abgelaufen. Bitte einen neuen anfordern.' };
  if (eintrag.versuche >= MAX_VERSUCHE) return { ok: false, eintrag, fehler: 'Zu viele Versuche. Bitte einen neuen E-Mail-Code anfordern.' };
  if (codeHash('email', code) !== eintrag.hash) {
    const versuche = eintrag.versuche + 1;
    return { ok: false, eintrag: { ...eintrag, versuche }, fehler: versuche >= MAX_VERSUCHE ? 'Zu viele Versuche. Bitte einen neuen E-Mail-Code anfordern.' : 'E-Mail-Code stimmt nicht.' };
  }
  return { ok: true };
}

/** Pflicht bleibt aus, solange das Administratorkonto keinen zweiten Faktor hat. */
export function pflichtDarfAn(adminHatFaktor: boolean): boolean {
  return adminHatFaktor;
}

const BASIS32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32(bytes: Uint8Array): string {
  let bits = 0;
  let wert = 0;
  let aus = '';
  for (const byte of bytes) {
    wert = (wert << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      aus += BASIS32[(wert >>> bits) & 31];
    }
  }
  if (bits > 0) aus += BASIS32[(wert << (5 - bits)) & 31];
  return aus;
}

export function base32Decodieren(text: string): Uint8Array {
  let bits = 0;
  let wert = 0;
  const aus: number[] = [];
  for (const c of text.toUpperCase().replace(/[^A-Z2-7]/g, '')) {
    wert = (wert << 5) | BASIS32.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      aus.push((wert >>> bits) & 255);
    }
  }
  return Uint8Array.from(aus);
}

function zaehlerBytes(zaehler: number): Uint8Array {
  const b = new Uint8Array(8);
  let n = Math.floor(zaehler);
  for (let i = 7; i >= 0; i--) { b[i] = n & 255; n = Math.floor(n / 256); }
  return b;
}

/** HOTP/TOTP (SHA-1, 6 Stellen, 30 Sekunden), wie es Authenticator-Apps erwarten. */
function roh(bytes: Uint8Array): ArrayBuffer {
  const kopie = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(kopie).set(bytes);
  return kopie;
}

export async function hotp(key: Uint8Array, zaehler: number): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey('raw', roh(key), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, roh(zaehlerBytes(zaehler))));
  const o = sig[sig.length - 1] & 15;
  const bin = ((sig[o] & 0x7f) << 24) | (sig[o + 1] << 16) | (sig[o + 2] << 8) | sig[o + 3];
  return String(bin % 1_000_000).padStart(6, '0');
}

export async function totpPruefen(secretBase32: string, code: string, jetzt = Date.now()): Promise<boolean> {
  const nackt = code.replace(/\s/g, '');
  const schritt = Math.floor(jetzt / 1000 / 30);
  const key = base32Decodieren(secretBase32);
  for (let delta = -1; delta <= 1; delta++) if (await hotp(key, schritt + delta) === nackt) return true;
  return false;
}

export function otpauthUrl(konto: string, aussteller: string, secret: string): string {
  return `otpauth://totp/${encodeURIComponent(aussteller)}:${encodeURIComponent(konto)}?secret=${secret}&issuer=${encodeURIComponent(aussteller)}&algorithm=SHA1&digits=6&period=30`;
}

export function totpSchluesselName(id: string): string {
  return `vereinsportal:totp:${id}`;
}
