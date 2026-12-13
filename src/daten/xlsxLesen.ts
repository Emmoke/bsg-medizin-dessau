// xlsx lesen ohne Zusatzbibliothek. Der eigene Schreiber in excel.ts erzeugt unkomprimierte Dateien;
// Excel selbst speichert die Einträge deflatiert (ZIP-Methode 8) und oft mit Shared Strings.
// SheetJS aus npm ist veraltet, deshalb bleibt das Lesen hier bei dem kleinen Ausschnitt, den der Import braucht.

export type XlsxZelle = string | number | boolean | null;
export interface XlsxBlatt { name: string; zeilen: XlsxZelle[][] }

const textDecoder = new TextDecoder();

function utf8(daten: Uint8Array): string {
  return textDecoder.decode(daten).replace(/^\uFEFF/, '');
}

function u16(d: DataView, o: number): number { return d.getUint16(o, true); }
function u32(d: DataView, o: number): number { return d.getUint32(o, true); }

function eocd(daten: Uint8Array): number {
  const start = Math.max(0, daten.length - 22 - 65535);
  for (let i = daten.length - 22; i >= start; i--) {
    if (daten[i] !== 0x50 || daten[i + 1] !== 0x4b || daten[i + 2] !== 0x05 || daten[i + 3] !== 0x06) continue;
    const kommentar = daten[i + 20] | (daten[i + 21] << 8);
    if (i + 22 + kommentar === daten.length) return i;
  }
  throw new Error('Die Datei ist keine lesbare Excel-Datei (.xlsx).');
}

async function entpacken(daten: Uint8Array, methode: number): Promise<Uint8Array> {
  if (methode === 0) return daten;
  if (methode !== 8) throw new Error('Die Excel-Datei verwendet eine Zip-Methode, die das Portal nicht liest.');
  if (typeof DecompressionStream === 'undefined') throw new Error('Dieser Browser kann die Excel-Datei nicht entpacken.');
  const roh = daten.buffer.slice(daten.byteOffset, daten.byteOffset + daten.byteLength) as ArrayBuffer;
  const strom = new Blob([roh]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(strom).arrayBuffer());
}

/** ZIP lesen (Methode 0 und 8). Pfade mit ".." werden verworfen. */
export async function zipLesen(daten: Uint8Array): Promise<Map<string, Uint8Array>> {
  if (daten.length < 22 || daten.length > 12_000_000) throw new Error('Die Datei ist keine lesbare Excel-Datei (.xlsx).');
  const sicht = new DataView(daten.buffer, daten.byteOffset, daten.byteLength);
  const ende = eocd(daten);
  const anzahl = u16(sicht, ende + 10);
  let pos = u32(sicht, ende + 16);
  if (anzahl > 500 || pos > daten.length) throw new Error('Die Datei ist keine lesbare Excel-Datei (.xlsx).');
  const dateien = new Map<string, Uint8Array>();
  let summe = 0;
  for (let i = 0; i < anzahl; i++) {
    if (pos + 46 > daten.length || u32(sicht, pos) !== 0x02014b50) throw new Error('Die Datei ist keine lesbare Excel-Datei (.xlsx).');
    const methode = u16(sicht, pos + 10);
    const groesse = u32(sicht, pos + 20);
    const roh = u32(sicht, pos + 24);
    const nameLen = u16(sicht, pos + 28);
    const extraLen = u16(sicht, pos + 30);
    const kommentarLen = u16(sicht, pos + 32);
    const local = u32(sicht, pos + 42);
    const name = utf8(daten.subarray(pos + 46, pos + 46 + nameLen));
    pos += 46 + nameLen + extraLen + kommentarLen;
    if (name.endsWith('/') || name.includes('..')) continue;
    if (local + 30 > daten.length || u32(sicht, local) !== 0x04034b50) throw new Error('Die Datei ist keine lesbare Excel-Datei (.xlsx).');
    const lokalName = u16(sicht, local + 26);
    const lokalExtra = u16(sicht, local + 28);
    const start = local + 30 + lokalName + lokalExtra;
    if (roh > 8_000_000 || groesse > daten.length || start + groesse > daten.length) throw new Error('Die Datei ist zu groß.');
    summe += roh;
    if (summe > 20_000_000) throw new Error('Die Datei ist zu groß.');
    dateien.set(name.replace(/^\/+/, ''), await entpacken(daten.subarray(start, start + groesse), methode));
  }
  return dateien;
}

function xmlLokal(xml: string): string {
  return xml.replace(/<(\/?)[\w.-]+:/g, '<$1');
}

function xmlText(s: string): string {
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h: string) => String.fromCodePoint(Number.parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}

function texteIn(block: string): string {
  const ohne = block.replace(/<rPh\b[^>]*>[\s\S]*?<\/rPh>/g, '');
  let s = '';
  const re = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(ohne))) s += xmlText(m[1]);
  return s;
}

function gemeinsameTexte(xml: string | undefined): string[] {
  if (!xml) return [];
  const out: string[] = [];
  const re = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m: RegExpExecArray | null;
  const lokal = xmlLokal(xml);
  while ((m = re.exec(lokal))) out.push(texteIn(m[1]));
  return out;
}

function spaltenIndex(ref: string): number {
  const buchstaben = /^([A-Z]+)/i.exec(ref)?.[1];
  if (!buchstaben) return -1;
  let n = 0;
  for (const ch of buchstaben.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function zelleLesen(innen: string, art: string, texte: string[]): XlsxZelle {
  if (art === 'inlineStr' || innen.includes('<is')) return texteIn(innen);
  const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(innen);
  if (!v) return null;
  const roh = xmlText(v[1]).trim();
  if (art === 's') return texte[Number(roh)] ?? '';
  if (art === 'b') return roh === '1';
  if (art === 'str' || art === 'd') return roh;
  if (roh === '') return null;
  const zahl = Number(roh);
  return Number.isFinite(zahl) ? zahl : roh;
}

function blattZeilen(xml: string, texte: string[]): XlsxZelle[][] {
  const lokal = xmlLokal(xml);
  const zeilen: XlsxZelle[][] = [];
  const rowRe = /<row\b([^>]*)>([\s\S]*?)<\/row>/g;
  let row: RegExpExecArray | null;
  while ((row = rowRe.exec(lokal))) {
    const nr = Number(/r="(\d+)"/.exec(row[1])?.[1] ?? zeilen.length + 1);
    const felder = new Map<number, XlsxZelle>();
    const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cell: RegExpExecArray | null;
    while ((cell = cellRe.exec(row[2]))) {
      const ref = /r="([A-Z]+\d+)"/i.exec(cell[1])?.[1] ?? '';
      const spalte = spaltenIndex(ref);
      if (spalte < 0 || spalte > 80) continue;
      const art = /t="([^"]+)"/.exec(cell[1])?.[1] ?? '';
      felder.set(spalte, zelleLesen(cell[2] ?? '', art, texte));
    }
    if (!felder.size) continue;
    const breite = Math.max(...felder.keys()) + 1;
    const liste: XlsxZelle[] = Array.from({ length: breite }, () => null);
    for (const [spalte, wert] of felder) liste[spalte] = wert;
    zeilen[nr - 1] = liste;
  }
  return zeilen;
}

function blaetterAus(dateien: Map<string, Uint8Array>): XlsxBlatt[] {
  const buch = dateien.get('xl/workbook.xml');
  if (!buch) throw new Error('Die Datei ist keine lesbare Excel-Datei (.xlsx).');
  const rels = utf8(dateien.get('xl/_rels/workbook.xml.rels') ?? new Uint8Array());
  const texte = gemeinsameTexte(dateien.has('xl/sharedStrings.xml') ? utf8(dateien.get('xl/sharedStrings.xml')!) : undefined);
  const ziel = new Map<string, string>();
  const relRe = /<Relationship\b([^>]*)\/?>/g;
  let rel: RegExpExecArray | null;
  const relXml = xmlLokal(rels);
  while ((rel = relRe.exec(relXml))) {
    const id = /Id="([^"]+)"/.exec(rel[1])?.[1];
    const target = /Target="([^"]+)"/.exec(rel[1])?.[1];
    if (!id || !target) continue;
    ziel.set(id, `xl/${target.replace(/^\//, '').replace(/^xl\//, '')}`);
  }
  const out: XlsxBlatt[] = [];
  const sheetRe = /<sheet\b([^>]*)\/?>/g;
  let sheet: RegExpExecArray | null;
  const workbook = xmlLokal(utf8(buch));
  while ((sheet = sheetRe.exec(workbook))) {
    const name = xmlText(/name="([^"]*)"/.exec(sheet[1])?.[1] ?? '');
    const id = /r:id="([^"]+)"/.exec(sheet[1])?.[1] ?? /\sid="([^"]+)"/.exec(` ${sheet[1]}`)?.[1] ?? '';
    const pfad = ziel.get(id);
    const inhalt = pfad ? dateien.get(pfad) : undefined;
    if (!name || !inhalt) continue;
    out.push({ name, zeilen: blattZeilen(utf8(inhalt), texte) });
  }
  if (!out.length) throw new Error('Die Excel-Datei enthält kein Blatt.');
  return out;
}

export async function xlsxLesen(daten: Uint8Array): Promise<XlsxBlatt[]> {
  return blaetterAus(await zipLesen(daten));
}
