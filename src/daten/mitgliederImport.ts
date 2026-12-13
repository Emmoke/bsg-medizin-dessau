// Mitglieder aus dem Blatt "Mitglieder" prüfen. Reine Funktion: die Seite speichert erst nach der Vorschau.
import type { Zelle } from './excel';
import type { XlsxBlatt, XlsxZelle } from './xlsxLesen';
import type { Beitrag, Mitglied } from './typen';
import { alterAm } from './auswertung';

export const MITGLIEDER_KOPF = ['Nachname', 'Vorname', 'Geburtsdatum', 'Alter', 'E-Mail', 'Telefon', 'Straße', 'PLZ', 'Ort', 'Eintritt', 'Abteilung', 'Beitrag', 'Status', 'Geburtstagsgruß'] as const;

type Feld = 'nachname' | 'vorname' | 'geburtsdatum' | 'alter' | 'email' | 'telefon' | 'strasse' | 'plz' | 'ort' | 'eintritt' | 'abteilung' | 'beitrag' | 'status' | 'geburtstag' | 'notiz';

const KOPF: Record<string, Feld> = {
  nachname: 'nachname', vorname: 'vorname', geburtsdatum: 'geburtsdatum', alter: 'alter',
  email: 'email', 'e-mail': 'email', telefon: 'telefon', strasse: 'strasse', plz: 'plz', ort: 'ort',
  eintritt: 'eintritt', abteilung: 'abteilung', beitrag: 'beitrag', status: 'status',
  geburtstagsgruss: 'geburtstag', notiz: 'notiz',
};

const PFLICHT: (keyof typeof LABEL)[] = ['nachname', 'vorname', 'eintritt', 'status'];

const LABEL: Record<Exclude<Feld, 'alter'>, string> = {
  nachname: 'Nachname', vorname: 'Vorname', geburtsdatum: 'Geburtsdatum', email: 'E-Mail', telefon: 'Telefon',
  strasse: 'Straße', plz: 'PLZ', ort: 'Ort', eintritt: 'Eintritt', abteilung: 'Abteilung', beitrag: 'Beitrag',
  status: 'Status', geburtstag: 'Geburtstagsgruß', notiz: 'Notiz',
};

export type ImportArt = 'neu' | 'aktualisiert' | 'unverändert' | 'fehler';

export interface ImportZeile {
  zeile: number;
  art: ImportArt;
  name: string;
  meldung: string;
  geaendert: string[];
  mitglied?: Mitglied;
}

export interface ImportErgebnis {
  dateiFehler?: string;
  zeilen: ImportZeile[];
}

export function importProtokoll(zeilen: ImportZeile[]): string {
  const n = (art: ImportArt) => zeilen.filter((z) => z.art === art).length;
  return `Excel-Import: ${n('neu')} neu, ${n('aktualisiert')} aktualisiert, ${n('fehler')} Fehler`;
}

function kopfSchluessel(s: string): string {
  return s.trim().toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, '');
}

function nameSchluessel(s: string): string {
  return s.trim().toLocaleLowerCase('de-DE').replace(/\s+/g, ' ');
}

/** Excel-Seriennummer (1900-System) ab dem 1.3.1900. Davor stört der Schaltjahr-Fehler von Excel. */
export function excelSerienDatum(n: number): string | null {
  if (!Number.isFinite(n)) return null;
  const tag = Math.round(n);
  if (tag < 61 || tag > 2958465) return null;
  const d = new Date(Date.UTC(1899, 11, 30) + tag * 86400000);
  return d.toISOString().slice(0, 10);
}

function kalender(jahr: string, monat: string, tag: string): string | null {
  const iso = `${jahr}-${monat.padStart(2, '0')}-${tag.padStart(2, '0')}`;
  const y = Number(jahr);
  if (y < 1900 || y > 2100) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10) === iso ? iso : null;
}

/** ISO-Text, TT.MM.JJJJ oder Excel-Seriennummer. Leer ergibt null, Ungültiges ebenfalls. */
export function datumLesen(wert: XlsxZelle): string | null {
  if (wert == null || wert === '') return null;
  if (typeof wert === 'boolean') return null;
  if (typeof wert === 'number') return excelSerienDatum(wert);
  const s = wert.trim();
  if (!s) return null;
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return kalender(m[1], m[2], m[3]);
  m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
  if (m) return kalender(m[3], m[2], m[1]);
  if (/^\d+(\.\d+)?$/.test(s)) return excelSerienDatum(Number(s));
  return null;
}

function text(wert: XlsxZelle): string {
  if (wert == null || typeof wert === 'boolean') return wert === true ? 'ja' : '';
  if (typeof wert === 'number') return Number.isInteger(wert) ? String(wert) : String(wert);
  return wert.trim();
}

function plzLesen(wert: XlsxZelle): string {
  if (typeof wert === 'number' && Number.isInteger(wert) && wert >= 0 && wert <= 99999) return String(wert).padStart(5, '0');
  return text(wert).replace(/\s/g, '');
}

export function mitgliederZuZeilen(liste: Mitglied[], beitraege: Beitrag[]): Zelle[][] {
  const name = (id?: string) => beitraege.find((b) => b.id === id)?.name ?? '';
  return [Array.from(MITGLIEDER_KOPF), ...liste.map((m) => [
    m.nachname, m.vorname, m.geburtsdatum ?? '', m.geburtsdatum ? alterAm(m.geburtsdatum, new Date()) : '',
    m.email ?? '', m.telefon ?? '', m.strasse ?? '', m.plz ?? '', m.ort ?? '', m.eintritt, m.abteilung,
    name(m.beitragId), m.status, m.geburtstagZeigen ? 'ja' : 'nein',
  ])];
}

export function mitgliederVorlage(beitraege: Beitrag[]): { name: string; zeilen: Zelle[][] }[] {
  const beitrag = (i: number) => beitraege[i]?.name ?? beitraege[0]?.name ?? '';
  const namen = beitraege.map((b) => b.name).join(', ') || 'noch keine Beitragsart im Portal';
  const zeilen: Zelle[][] = [
    [...MITGLIEDER_KOPF, 'Notiz'],
    ['Muster', 'Anna', '1985-04-12', '', 'anna.muster@example.org', '0340 000000', 'Beispielstraße 1', '06844', 'Dessau-Roßlau', '2024-01-01', 'Badminton', beitrag(0), 'aktiv', 'ja', 'BEISPIEL – Zeile löschen'],
    ['Muster', 'Ben', '2014-09-03', '', '', '', 'Beispielstraße 1', '06844', 'Dessau-Roßlau', '2025-03-15', 'Fußball – E-Jugend', beitrag(1), 'aktiv', 'nein', 'BEISPIEL – Zeile löschen'],
    ['Beispiel', 'Carla', '1956-11-30', '', 'carla.beispiel@example.org', '0340 111111', 'Musterweg 5', '06846', 'Dessau-Roßlau', '2019-06-01', 'Feldenkrais', beitrag(2), 'passiv', 'nein', 'BEISPIEL – Zeile löschen'],
    ['Test', 'David', '1990-02-20', '', 'david.test@example.org', '', 'Testallee 9', '06847', 'Dessau-Roßlau', '2026-12-01', 'Zumba', beitrag(3), 'aktiv', 'nein', 'BEISPIEL – Zeile löschen'],
  ];
  const anleitung: Zelle[][] = [
    ['Vorlage für den Mitglieder-Import'],
    [''],
    ['1. Die vier Beispielzeilen (Notiz: BEISPIEL) löschen. Alle Namen und Adressen darin sind erfunden.'],
    ['2. Eine Zeile pro Mitglied. Die Spaltenüberschriften nicht ändern. Die Reihenfolge der Spalten ist egal.'],
    ['3. Pflicht: Nachname, Vorname, Eintritt und Status. Alles andere ist freiwillig.'],
    ['4. Datum als JJJJ-MM-TT oder TT.MM.JJJJ. Excel darf das Datum auch als Datumszelle speichern.'],
    [`5. Beitrag genau so schreiben wie in der Beitragsordnung: ${namen}.`],
    ['6. Status: aktiv, passiv oder ausgetreten.'],
    ['7. Geburtstagsgruß: ja nur mit Einwilligung. Leer oder nein heißt ohne Gruß.'],
    ['8. Die Spalte Alter wird beim Import ignoriert.'],
    ['9. Ein vorhandenes Mitglied wird aktualisiert, wenn die E-Mail oder Nachname, Vorname und Geburtsdatum übereinstimmen.'],
    ['10. Zeilen mit Fehler werden übersprungen. Mitglieder, die in der Datei fehlen, bleiben unverändert.'],
  ];
  return [{ name: 'Mitglieder', zeilen }, { name: 'Anleitung', zeilen: anleitung }];
}

interface RohZeile { zeile: number; werte: Partial<Record<Feld, XlsxZelle>>; hat: Set<Feld> }

function blattMitglieder(blaetter: XlsxBlatt[]): XlsxBlatt | undefined {
  return blaetter.find((b) => b.name.trim().toLocaleLowerCase('de-DE') === 'mitglieder');
}

export function mitgliederImportPruefen(blaetter: XlsxBlatt[], mitglieder: Mitglied[], beitraege: Beitrag[], idNeu: () => string): ImportErgebnis {
  const blatt = blattMitglieder(blaetter);
  if (!blatt) return { dateiFehler: 'Das Blatt „Mitglieder“ fehlt. Lade die Vorlage herunter und behalte die Überschriften.', zeilen: [] };
  const kopfIndex = blatt.zeilen.findIndex((z) => z?.some((zelle) => kopfSchluessel(text(zelle)) in KOPF));
  if (kopfIndex < 0) return { dateiFehler: 'Die Überschrift fehlt. In der ersten Zeile müssen die Spaltennamen aus der Vorlage stehen.', zeilen: [] };
  const spalten = new Map<Feld, number>();
  blatt.zeilen[kopfIndex].forEach((zelle, i) => {
    const feld = KOPF[kopfSchluessel(text(zelle))];
    if (feld && !spalten.has(feld)) spalten.set(feld, i);
  });
  const fehlt = PFLICHT.filter((f) => !spalten.has(f)).map((f) => LABEL[f]);
  if (fehlt.length) return { dateiFehler: `Diese Spalten fehlen: ${fehlt.join(', ')}.`, zeilen: [] };

  const roh: RohZeile[] = [];
  blatt.zeilen.forEach((zellen, index) => {
    if (!zellen || index === kopfIndex) return;
    const werte: RohZeile['werte'] = {};
    const hat = new Set<Feld>();
    for (const [feld, spalte] of spalten) {
      if (feld === 'alter') continue;
      hat.add(feld);
      werte[feld] = zellen[spalte] ?? null;
    }
    const leer = [...hat].every((f) => text(werte[f] ?? null) === '');
    if (leer) return;
    roh.push({ zeile: index + 1, werte, hat });
  });
  if (!roh.length) return { dateiFehler: 'In der Datei stehen keine Mitgliederzeilen.', zeilen: [] };

  const emailGruppen = new Map<string, number[]>();
  const nameGruppen = new Map<string, number[]>();
  roh.forEach((r, i) => {
    const email = text(r.werte.email ?? null).toLowerCase();
    if (email) emailGruppen.set(email, [...(emailGruppen.get(email) ?? []), i]);
    const geburt = datumLesen(r.werte.geburtsdatum ?? null);
    const name = `${nameSchluessel(text(r.werte.nachname ?? null))}|${nameSchluessel(text(r.werte.vorname ?? null))}|${geburt ?? ''}`;
    if (geburt && text(r.werte.nachname ?? null) && text(r.werte.vorname ?? null)) nameGruppen.set(name, [...(nameGruppen.get(name) ?? []), i]);
  });

  const zeilen = roh.map((r) => zeilePruefen(r, emailGruppen, nameGruppen, mitglieder, beitraege, idNeu));
  return { zeilen };
}

function zeilePruefen(r: RohZeile, emailGruppen: Map<string, number[]>, nameGruppen: Map<string, number[]>, mitglieder: Mitglied[], beitraege: Beitrag[], idNeu: () => string): ImportZeile {
  const fehler: string[] = [];
  const nachname = text(r.werte.nachname ?? null);
  const vorname = text(r.werte.vorname ?? null);
  const name = [nachname, vorname].filter(Boolean).join(', ') || `Zeile ${r.zeile}`;
  if (!nachname) fehler.push('Nachname fehlt.');
  if (!vorname) fehler.push('Vorname fehlt.');

  const geburtRoh = r.hat.has('geburtsdatum') ? (r.werte.geburtsdatum ?? null) : null;
  const geburtLeer = !r.hat.has('geburtsdatum') || text(geburtRoh) === '';
  const geburtsdatum = geburtLeer ? undefined : datumLesen(geburtRoh) ?? undefined;
  if (!geburtLeer && !geburtsdatum) fehler.push('Geburtsdatum ist kein gültiges Datum. Schreib es als JJJJ-MM-TT oder TT.MM.JJJJ.');

  const eintrittRoh = r.werte.eintritt ?? null;
  const eintritt = text(eintrittRoh) === '' ? '' : datumLesen(eintrittRoh) ?? '';
  if (!text(eintrittRoh)) fehler.push('Eintritt fehlt.');
  else if (!eintritt) fehler.push('Eintritt ist kein gültiges Datum. Schreib es als JJJJ-MM-TT oder TT.MM.JJJJ.');

  const email = r.hat.has('email') ? text(r.werte.email ?? null) : '';
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fehler.push('E-Mail ist ungültig.');

  const plz = r.hat.has('plz') ? plzLesen(r.werte.plz ?? null) : '';
  if (plz && !/^\d{5}$/.test(plz)) fehler.push('PLZ muss 5-stellig sein.');

  const statusRoh = text(r.werte.status ?? null).toLowerCase();
  const status = (statusRoh === 'aktiv' || statusRoh === 'passiv' || statusRoh === 'ausgetreten') ? statusRoh : '';
  if (!status) fehler.push('Status muss aktiv, passiv oder ausgetreten sein.');

  let geburtstagZeigen = false;
  if (r.hat.has('geburtstag')) {
    const g = text(r.werte.geburtstag ?? null).toLowerCase();
    if (!g || g === 'nein' || g === 'nein.') geburtstagZeigen = false;
    else if (g === 'ja') geburtstagZeigen = true;
    else fehler.push('Geburtstagsgruß muss ja oder nein sein.');
  }

  let beitragId: string | undefined;
  if (r.hat.has('beitrag') && text(r.werte.beitrag ?? null)) {
    const gesucht = nameSchluessel(text(r.werte.beitrag ?? null));
    const treffer = beitraege.filter((b) => nameSchluessel(b.name) === gesucht);
    if (treffer.length === 1) beitragId = treffer[0].id;
    else if (treffer.length === 0) fehler.push(`Beitrag „${text(r.werte.beitrag ?? null)}“ steht nicht in der Beitragsordnung.`);
    else fehler.push(`Beitrag „${text(r.werte.beitrag ?? null)}“ ist mehrdeutig.`);
  }

  const emailKey = email.toLowerCase();
  const nameKey = geburtsdatum ? `${nameSchluessel(nachname)}|${nameSchluessel(vorname)}|${geburtsdatum}` : '';
  if ((emailKey && (emailGruppen.get(emailKey)?.length ?? 0) > 1) || (nameKey && (nameGruppen.get(nameKey)?.length ?? 0) > 1)) {
    fehler.push('Diese Zeile doppelt sich in der Datei (gleiche E-Mail oder gleicher Name mit Geburtsdatum).');
  }

  if (fehler.length) return { zeile: r.zeile, art: 'fehler', name, meldung: fehler.join(' '), geaendert: [] };

  const perEmail = emailKey ? mitglieder.filter((m) => (m.email ?? '').trim().toLowerCase() === emailKey) : [];
  const perName = nameKey ? mitglieder.filter((m) => `${nameSchluessel(m.nachname)}|${nameSchluessel(m.vorname)}|${m.geburtsdatum ?? ''}` === nameKey) : [];
  if (perEmail.length > 1) return { zeile: r.zeile, art: 'fehler', name, meldung: 'Die E-Mail gehört zu mehreren Mitgliedern. Trag das von Hand ein.', geaendert: [] };
  if (perName.length > 1) return { zeile: r.zeile, art: 'fehler', name, meldung: 'Name und Geburtsdatum gehören zu mehreren Mitgliedern. Trag das von Hand ein.', geaendert: [] };
  if (perEmail.length === 1 && perName.length === 1 && perEmail[0].id !== perName[0].id) {
    return { zeile: r.zeile, art: 'fehler', name, meldung: 'E-Mail und Name zeigen auf verschiedene Mitglieder. Trag das von Hand ein.', geaendert: [] };
  }
  const bisher = perEmail[0] ?? perName[0];
  const mitglied: Mitglied = {
    ...(bisher ?? { id: idNeu(), abteilung: '', geburtstagZeigen: false }),
    nachname, vorname, eintritt, status: status as Mitglied['status'],
  };
  if (r.hat.has('geburtsdatum')) mitglied.geburtsdatum = geburtsdatum;
  if (r.hat.has('email')) mitglied.email = email || undefined;
  if (r.hat.has('telefon')) mitglied.telefon = text(r.werte.telefon ?? null) || undefined;
  if (r.hat.has('strasse')) mitglied.strasse = text(r.werte.strasse ?? null) || undefined;
  if (r.hat.has('plz')) mitglied.plz = plz || undefined;
  if (r.hat.has('ort')) mitglied.ort = text(r.werte.ort ?? null) || undefined;
  if (r.hat.has('abteilung')) mitglied.abteilung = text(r.werte.abteilung ?? null);
  if (r.hat.has('beitrag')) mitglied.beitragId = beitragId;
  if (r.hat.has('geburtstag')) mitglied.geburtstagZeigen = geburtstagZeigen;
  if (r.hat.has('notiz')) mitglied.notiz = text(r.werte.notiz ?? null) || undefined;
  if (!r.hat.has('abteilung') && !bisher) mitglied.abteilung = '';

  if (!bisher) return { zeile: r.zeile, art: 'neu', name, meldung: 'Wird neu angelegt.', geaendert: [], mitglied };
  const geaendert = geaenderteFelder(bisher, mitglied, r.hat);
  if (!geaendert.length) return { zeile: r.zeile, art: 'unverändert', name, meldung: 'Keine Änderung.', geaendert: [], mitglied };
  return { zeile: r.zeile, art: 'aktualisiert', name, meldung: `Geändert: ${geaendert.join(', ')}.`, geaendert, mitglied };
}

function gleich(a?: string, b?: string): boolean {
  return (a ?? '').trim() === (b ?? '').trim();
}

function geaenderteFelder(alt: Mitglied, neu: Mitglied, hat: Set<Feld>): string[] {
  const paar: [Feld, boolean][] = [
    ['nachname', !gleich(alt.nachname, neu.nachname)],
    ['vorname', !gleich(alt.vorname, neu.vorname)],
    ['geburtsdatum', hat.has('geburtsdatum') && !gleich(alt.geburtsdatum, neu.geburtsdatum)],
    ['email', hat.has('email') && !gleich(alt.email, neu.email)],
    ['telefon', hat.has('telefon') && !gleich(alt.telefon, neu.telefon)],
    ['strasse', hat.has('strasse') && !gleich(alt.strasse, neu.strasse)],
    ['plz', hat.has('plz') && !gleich(alt.plz, neu.plz)],
    ['ort', hat.has('ort') && !gleich(alt.ort, neu.ort)],
    ['eintritt', !gleich(alt.eintritt, neu.eintritt)],
    ['abteilung', hat.has('abteilung') && !gleich(alt.abteilung, neu.abteilung)],
    ['beitrag', hat.has('beitrag') && !gleich(alt.beitragId, neu.beitragId)],
    ['status', alt.status !== neu.status],
    ['geburtstag', hat.has('geburtstag') && alt.geburtstagZeigen !== neu.geburtstagZeigen],
    ['notiz', hat.has('notiz') && !gleich(alt.notiz, neu.notiz)],
  ];
  return paar.filter(([, anders]) => anders).map(([feld]) => LABEL[feld as Exclude<Feld, 'alter'>]);
}
