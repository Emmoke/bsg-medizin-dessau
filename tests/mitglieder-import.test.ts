// Excel-Import: Parser, Prüfung, Datumswerte und Round-Trip über den eigenen xlsx-Schreiber.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zipErstellen, xlsxErstellen } from '../src/daten/excel.ts';
import { excelSerienDatum, importProtokoll, mitgliederImportPruefen, mitgliederVorlage, mitgliederZuZeilen, datumLesen } from '../src/daten/mitgliederImport.ts';
import { xlsxLesen, zipLesen } from '../src/daten/xlsxLesen.ts';
import type { Beitrag, Mitglied } from '../src/daten/typen.ts';

const beitraege: Beitrag[] = [
  { id: 'b1', name: 'Einzelmitglied Erwachsene (Betrieb)', betrag: 11, intervall: 'monatlich' },
  { id: 'b2', name: 'Einzelmitglied Kinder u. Jugendliche', betrag: 7, intervall: 'monatlich' },
];

function mitglied(teil: Partial<Mitglied> = {}): Mitglied {
  return {
    id: 'm1', vorname: 'Anna', nachname: 'Muster', geburtsdatum: '1985-04-12', email: 'anna.muster@example.org',
    telefon: '0340 000000', strasse: 'Beispielstraße 1', plz: '06844', ort: 'Dessau-Roßlau', eintritt: '2024-01-01',
    abteilung: 'Badminton', beitragId: 'b1', status: 'aktiv', geburtstagZeigen: true, notiz: 'intern', ...teil,
  };
}

const kopf = ['Nachname', 'Vorname', 'Geburtsdatum', 'Alter', 'E-Mail', 'Telefon', 'Straße', 'PLZ', 'Ort', 'Eintritt', 'Abteilung', 'Beitrag', 'Status', 'Geburtstagsgruß'];

async function pruefen(zeilen: (string | number | null)[][], vorhanden: Mitglied[] = [], extraBeitraege = beitraege) {
  const datei = xlsxErstellen([{ name: 'Mitglieder', zeilen }, { name: 'Beiträge', zeilen: [['nur Export']] }]);
  const blaetter = await xlsxLesen(datei);
  return mitgliederImportPruefen(blaetter, vorhanden, extraBeitraege, () => 'm-neu');
}

test('Excel-Seriennummer und Text-Daten', () => {
  assert.equal(excelSerienDatum(31149), '1985-04-12');
  assert.equal(datumLesen('12.04.1985'), '1985-04-12');
  assert.equal(datumLesen('1985-04-12'), '1985-04-12');
  assert.equal(datumLesen('32.13.2020'), null);
  assert.equal(datumLesen(60), null);
});

test('Round-Trip: eigener Export kommt unverändert zurück und behält die Notiz', async () => {
  const m = mitglied();
  const datei = xlsxErstellen([{ name: 'Mitglieder', zeilen: mitgliederZuZeilen([m], beitraege) }]);
  const erg = mitgliederImportPruefen(await xlsxLesen(datei), [m], beitraege, () => 'm-neu');
  assert.equal(erg.dateiFehler, undefined);
  assert.equal(erg.zeilen.length, 1);
  assert.equal(erg.zeilen[0].art, 'unverändert');
  assert.equal(erg.zeilen[0].mitglied?.notiz, 'intern');
  assert.equal(erg.zeilen[0].mitglied?.id, 'm1');
});

test('Spalten über die Überschrift, Seriennummer, TT.MM.JJJJ und PLZ mit führender Null', async () => {
  const gedreht = ['Status', 'Beitrag', 'Eintritt', 'PLZ', 'Geburtsdatum', 'Vorname', 'Nachname', 'E-Mail', 'Geburtstagsgruß'];
  const erg = await pruefen([
    gedreht,
    ['aktiv', 'einzelmitglied erwachsene (betrieb)', '15.03.2020', 6847, 31149, 'Nora', 'Neu', 'nora@example.org', 'ja'],
  ]);
  assert.equal(erg.zeilen[0].art, 'neu');
  assert.equal(erg.zeilen[0].mitglied?.geburtsdatum, '1985-04-12');
  assert.equal(erg.zeilen[0].mitglied?.eintritt, '2020-03-15');
  assert.equal(erg.zeilen[0].mitglied?.plz, '06847');
  assert.equal(erg.zeilen[0].mitglied?.beitragId, 'b1');
  assert.equal(erg.zeilen[0].name, 'Neu, Nora');
});

test('Aktualisierung nennt nur geänderte Felder, fehlende Dateizeilen löschen nichts', async () => {
  const m = mitglied();
  const erg = await pruefen([kopf, ['Muster', 'Anna', '1985-04-12', 40, 'anna.muster@example.org', '0340 999999', 'Beispielstraße 1', '06844', 'Dessau-Roßlau', '2024-01-01', 'Badminton', 'Einzelmitglied Erwachsene (Betrieb)', 'aktiv', 'ja']], [m, mitglied({ id: 'm2', vorname: 'Bleibt', nachname: 'Weg', email: 'bleibt@example.org', geburtsdatum: '2001-01-01' })]);
  assert.equal(erg.zeilen.length, 1);
  assert.equal(erg.zeilen[0].art, 'aktualisiert');
  assert.deepEqual(erg.zeilen[0].geaendert, ['Telefon']);
  assert.equal(erg.zeilen[0].mitglied?.id, 'm1');
  assert.equal(importProtokoll(erg.zeilen), 'Excel-Import: 0 neu, 1 aktualisiert, 0 Fehler');
});

test('Fehler: Pflicht, Datum, Beitrag, Status, E-Mail, PLZ, Dublette und Mehrdeutigkeit', async () => {
  const erg = await pruefen([
    kopf,
    ['', 'Anna', '1985-04-12', '', 'keine-mail', '', '', '1234', '', '', '', 'Unbekannt', 'gast', 'vielleicht'],
    ['Doppelt', 'Eva', '1990-01-01', '', 'eva@example.org', '', '', '', '', '01.01.2020', '', '', 'aktiv', 'nein'],
    ['Doppelt', 'Eva', '1990-01-01', '', 'eva@example.org', '', '', '', '', '01.01.2020', '', '', 'aktiv', 'nein'],
    ['Zweite', 'Ida', '32.01.2020', '', 'ida@example.org', '', '', '', '', 'kein-datum', '', '', 'aktiv', 'nein'],
  ]);
  assert.equal(erg.zeilen.length, 4);
  assert.ok(erg.zeilen.every((z) => z.art === 'fehler'));
  assert.match(erg.zeilen[0].meldung, /Nachname fehlt/);
  assert.match(erg.zeilen[0].meldung, /E-Mail ist ungültig/);
  assert.match(erg.zeilen[0].meldung, /PLZ muss 5-stellig/);
  assert.match(erg.zeilen[0].meldung, /Unbekannt/);
  assert.match(erg.zeilen[0].meldung, /Status muss aktiv/);
  assert.match(erg.zeilen[0].meldung, /Geburtstagsgruß/);
  assert.match(erg.zeilen[0].meldung, /Eintritt fehlt/);
  assert.match(erg.zeilen[1].meldung, /doppelt/i);
  assert.match(erg.zeilen[3].meldung, /Geburtsdatum/);
  assert.match(erg.zeilen[3].meldung, /Eintritt/);

  const kreuz = await pruefen(
    [kopf, ['Test', 'Ben', '2000-01-01', '', 'anna.muster@example.org', '', '', '', '', '2020-01-01', '', '', 'aktiv', 'nein']],
    [mitglied(), mitglied({ id: 'm2', vorname: 'Ben', nachname: 'Test', geburtsdatum: '2000-01-01', email: 'ben@example.org' })],
  );
  assert.equal(kreuz.zeilen[0].art, 'fehler');
  assert.match(kreuz.zeilen[0].meldung, /verschiedene Mitglieder/);
});

test('E-Mail oder Name mit Geburtsdatum trifft dasselbe Mitglied, sonst neu', async () => {
  const perMail = await pruefen(
    [kopf, ['Muster', 'Annabelle', '1985-04-12', '', 'anna.muster@example.org', '', '', '', '', '2024-01-01', 'Badminton', '', 'aktiv', 'ja']],
    [mitglied()],
  );
  assert.equal(perMail.zeilen[0].art, 'aktualisiert');
  assert.equal(perMail.zeilen[0].mitglied?.vorname, 'Annabelle');
  const perName = await pruefen(
    [kopf, ['Muster', 'Anna', '1985-04-12', '', 'neu@example.org', '', '', '', '', '2024-01-01', 'Badminton', '', 'aktiv', 'ja']],
    [mitglied({ email: '' })],
  );
  assert.equal(perName.zeilen[0].art, 'aktualisiert');
  assert.equal(perName.zeilen[0].mitglied?.email, 'neu@example.org');
});

test('Deflate-Zip und Shared Strings', async () => {
  const original = xlsxErstellen([{ name: 'Mitglieder', zeilen: mitgliederZuZeilen([mitglied()], beitraege) }]);
  const dateien = await zipLesen(original);
  const neu = await zipMitDeflate(dateien);
  const wieder = mitgliederImportPruefen(await xlsxLesen(neu), [mitglied()], beitraege, () => 'x');
  assert.equal(wieder.zeilen[0].art, 'unverändert');

  const kopfXml = kopf.map((name, i) => `<c r="${spalte(i)}1" t="inlineStr"><is><t>${name}</t></is></c>`).join('');
  const datenXml = `<c r="A2" t="s"><v>0</v></c><c r="B2" t="inlineStr"><is><t>Eva</t></is></c><c r="J2" t="inlineStr"><is><t>01.02.2021</t></is></c><c r="M2" t="inlineStr"><is><t>passiv</t></is></c>`;
  const sheet = `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1">${kopfXml}</row><row r="2">${datenXml}</row></sheetData></worksheet>`;
  const sst = `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Schmidt</t></si></sst>`;
  const gepackt = zipErstellen([
    { name: 'xl/workbook.xml', inhalt: `<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Mitglieder" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', inhalt: `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>` },
    { name: 'xl/sharedStrings.xml', inhalt: sst },
    { name: 'xl/worksheets/sheet1.xml', inhalt: sheet },
  ]);
  const gelesen = await xlsxLesen(gepackt);
  assert.equal(gelesen[0].zeilen[1][0], 'Schmidt');
  const erg = mitgliederImportPruefen(gelesen, [], beitraege, () => 'm-eva');
  assert.equal(erg.zeilen[0].art, 'neu');
  assert.equal(erg.zeilen[0].mitglied?.nachname, 'Schmidt');
  assert.equal(erg.zeilen[0].mitglied?.status, 'passiv');
  assert.equal(erg.zeilen[0].mitglied?.eintritt, '2021-02-01');
});

test('Vorlage nutzt die Beitragsnamen des Vereins und markiert Beispiele', () => {
  const blaetter = mitgliederVorlage([{ id: 'x', name: 'Schnupperbeitrag', betrag: 1, intervall: 'jährlich' }]);
  assert.deepEqual(blaetter.map((b) => b.name), ['Mitglieder', 'Anleitung']);
  const text = blaetter.flatMap((b) => b.zeilen.flat()).join('\n');
  assert.match(text, /Schnupperbeitrag/);
  assert.match(text, /BEISPIEL/);
  assert.equal(text.includes('Einzelmitglied Erwachsene (Betrieb)'), false);
});

test('Fehlendes Blatt', async () => {
  const datei = xlsxErstellen([{ name: 'Andere', zeilen: [kopf] }]);
  const erg = mitgliederImportPruefen(await xlsxLesen(datei), [], beitraege, () => 'x');
  assert.match(erg.dateiFehler ?? '', /Blatt/);
});

function spalte(i: number): string {
  return String.fromCharCode(65 + i);
}

async function zipMitDeflate(dateien: Map<string, Uint8Array>): Promise<Uint8Array> {
  const teile: { name: string; daten: Uint8Array; roh: number }[] = [];
  for (const [name, inhalt] of dateien) {
    const cs = new CompressionStream('deflate-raw');
    const gepackt = new Uint8Array(await new Response(new Blob([inhalt]).stream().pipeThrough(cs)).arrayBuffer());
    teile.push({ name, daten: gepackt, roh: inhalt.length });
  }
  const encoder = new TextEncoder();
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let versatz = 0;
  for (const teil of teile) {
    const name = encoder.encode(teil.name);
    const kopf = new DataView(new ArrayBuffer(30));
    kopf.setUint32(0, 0x04034b50, true); kopf.setUint16(8, 8, true); kopf.setUint32(18, teil.daten.length, true); kopf.setUint32(22, teil.roh, true); kopf.setUint16(26, name.length, true);
    const lokal = new Uint8Array(kopf.buffer);
    local.push(lokal, name, teil.daten);
    const z = new DataView(new ArrayBuffer(46));
    z.setUint32(0, 0x02014b50, true); z.setUint16(10, 8, true); z.setUint32(20, teil.daten.length, true); z.setUint32(24, teil.roh, true); z.setUint16(28, name.length, true); z.setUint32(42, versatz, true);
    central.push(new Uint8Array(z.buffer), name);
    versatz += 30 + name.length + teil.daten.length;
  }
  const groesse = central.reduce((s, x) => s + x.length, 0);
  const ende = new DataView(new ArrayBuffer(22));
  ende.setUint32(0, 0x06054b50, true); ende.setUint16(8, teile.length, true); ende.setUint16(10, teile.length, true); ende.setUint32(12, groesse, true); ende.setUint32(16, versatz, true);
  const alle = [...local, ...central, new Uint8Array(ende.buffer)];
  const out = new Uint8Array(alle.reduce((s, x) => s + x.length, 0));
  let p = 0;
  for (const x of alle) { out.set(x, p); p += x.length; }
  return out;
}
