// Rollen- und Rechtekonzept. Die Standardverteilung ist im Adminbereich unter "Rechte" änderbar.
import type { Benutzer, Datenbestand } from './typen';

/** Die festen Grundrollen. Eigene Rollen (z. B. Kassenwart) bauen auf einer Grundrolle auf („Art“). */
export type Grundrolle = 'admin' | 'vorstand' | 'buchhaltung' | 'trainer' | 'redakteur' | 'mitglied';
/** Rolle eines Benutzers: eine Grundrolle oder die ID einer eigenen Rolle („r-…“) */
export type Rolle = string;
/** Grundrollen, auf denen eigene Rollen aufbauen dürfen – nie „admin“ (Sicherheit) */
export type RollenArt = Exclude<Grundrolle, 'admin' | 'buchhaltung'>;
export const GRUNDROLLEN: Grundrolle[] = ['admin', 'vorstand', 'buchhaltung', 'trainer', 'redakteur', 'mitglied'];

/** Eigene Rolle, im Adminbereich unter „Rechteverwaltung“ angelegt (meta/verein.rollen) */
export interface EigeneRolle { name: string; beschreibung?: string; art: RollenArt; bereich?: string; pos?: number }

export const ROLLEN: { id: Grundrolle; name: string; beschreibung: string }[] = [
  { id: 'admin', name: 'Administrator', beschreibung: 'Alles, inkl. Benutzer, Rechte und Datensicherung' },
  { id: 'vorstand', name: 'Vorstand', beschreibung: 'Vereinsverwaltung, Mitglieder, Anträge, Sponsoren' },
  { id: 'buchhaltung', name: 'Buchhaltung', beschreibung: 'Kasse, Rechnungen und Spendenbescheinigungen' },
  { id: 'trainer', name: 'Trainer', beschreibung: 'Eigene Mannschaften: Kader, Training, Spieltage, Berichte' },
  { id: 'redakteur', name: 'Redakteur', beschreibung: 'News, Termine, Galerie' },
  { id: 'mitglied', name: 'Mitglied', beschreibung: 'Mitgliederbereich: Dokumente, Termine, Mitteilungen' },
];

export const RECHTE = {
  'intern.zugang': 'Mitgliederbereich öffnen',
  'trainer.zugang': 'Trainerbereich öffnen',
  'admin.zugang': 'Adminbereich öffnen',
  'news.verwalten': 'News schreiben und veröffentlichen',
  'termine.verwalten': 'Veranstaltungen verwalten',
  'medien.verwalten': 'Galerie und Videos verwalten',
  'mannschaften.verwalten': 'Alle Mannschaften verwalten',
  'spiele.verwalten': 'Alle Spiele und Tabellen verwalten',
  'sponsoren.verwalten': 'Sponsoren verwalten',
  'verein.verwalten': 'Vereinsdaten, Vorstand, Satzung',
  'mitglieder.verwalten': 'Mitgliederliste',
  'formulare.verwalten': 'Mitgliedsanträge und Kontaktanfragen',
  'dokumente.verwalten': 'Dokumente hochladen',
  'mitteilungen.senden': 'Interne Mitteilungen senden',
  'email.senden': 'Rundschreiben und E-Mails versenden',
  'finanzen.verwalten': 'Finanzen: Kasse, Rechnungen, Spendenbescheinigungen',
  'werbung.erstellen': 'Werbung und Social-Media-Beiträge erstellen',
  'shop.verwalten': 'Fanshop: Artikel und Bestellungen',
  'vertraege.verwalten': 'Verträge mit Laufzeiten und Kündigungsfristen',
  'aufgaben.verwalten': 'Aufgaben für den Vorstand anlegen und verteilen',
  'assistent.nutzen': 'Vereins-Assistent (KI) nutzen',
  'statistik.sehen': 'Statistiken und Auswertungen',
  'benutzer.verwalten': 'Benutzer anlegen und Rollen vergeben',
  'rechte.verwalten': 'Rechte der Rollen ändern',
  'sicherung.verwalten': 'Datensicherung und Wiederherstellung',
} as const;
export type Recht = keyof typeof RECHTE;
export const ALLE_RECHTE = Object.keys(RECHTE) as Recht[];

export const STANDARD_RECHTE: Record<Grundrolle, Recht[]> = {
  admin: ALLE_RECHTE,
  vorstand: ['intern.zugang', 'trainer.zugang', 'admin.zugang', 'news.verwalten', 'termine.verwalten', 'medien.verwalten', 'mannschaften.verwalten',
    'spiele.verwalten', 'sponsoren.verwalten', 'verein.verwalten', 'mitglieder.verwalten', 'formulare.verwalten', 'dokumente.verwalten',
    'mitteilungen.senden', 'statistik.sehen', 'email.senden', 'finanzen.verwalten', 'werbung.erstellen', 'shop.verwalten', 'vertraege.verwalten', 'aufgaben.verwalten', 'assistent.nutzen'],
  buchhaltung: ['intern.zugang', 'finanzen.verwalten'],
  trainer: ['intern.zugang', 'trainer.zugang', 'mitteilungen.senden'],
  redakteur: ['intern.zugang', 'admin.zugang', 'news.verwalten', 'termine.verwalten', 'medien.verwalten', 'werbung.erstellen'],
  mitglied: ['intern.zugang'],
};

/** Rechte, die für eine Rolle nie entzogen werden dürfen (sonst sperrt man sich aus) */
export const FESTE_RECHTE: Partial<Record<Grundrolle, Recht[]>> = { admin: ['admin.zugang', 'benutzer.verwalten', 'rechte.verwalten'] };

export function hatRecht(benutzer: Benutzer | null | undefined, recht: Recht, daten: Pick<Datenbestand, 'verein'>): boolean {
  if (!benutzer || !benutzer.aktiv) return false;
  // Admins dürfen immer alles (wie in firestore.rules)
  if (benutzer.rolle === 'admin') return true;
  // Verknüpftes Kassenwart-Konto: Kassenrechte, auch bevor die Rollenmatrix geschrieben ist
  if (benutzer.id && daten.verein.finanzen?.kassenwartId === benutzer.id && (recht === 'intern.zugang' || recht === 'finanzen.verwalten')) return true;
  if (FESTE_RECHTE[benutzer.rolle as Grundrolle]?.includes(recht)) return true;
  return (daten.verein.rechte[benutzer.rolle] ?? STANDARD_RECHTE[benutzer.rolle as Grundrolle] ?? []).includes(recht);
}

/** Trainer dürfen nur ihre eigenen Mannschaften bearbeiten – wer "mannschaften.verwalten" hat, alle */
export function darfMannschaft(benutzer: Benutzer | null | undefined, mannschaftId: string, daten: Pick<Datenbestand, 'verein'>): boolean {
  if (!benutzer) return false;
  if (hatRecht(benutzer, 'mannschaften.verwalten', daten)) return true;
  return hatRecht(benutzer, 'trainer.zugang', daten) && benutzer.mannschaftIds.includes(mannschaftId);
}

// ---- Eigene Rollen ----
// Die Liste der eigenen Rollen kommt mit den Vereinsdaten (speicher.ts meldet sie bei jeder Änderung hierher),
// damit artVon()/rollenName() überall ohne Vereinsdaten aufrufbar sind.
let EIGENE: Record<string, EigeneRolle> = {};
export function eigeneRollenSetzen(r: Record<string, EigeneRolle> | undefined) { EIGENE = r && typeof r === 'object' ? r : {}; }

export const istGrundrolle = (r: string): r is Grundrolle => (GRUNDROLLEN as string[]).includes(r);

/** Grundrolle, nach der sich eine Rolle verhält (Trainerbereich, Dokument-Sichtbarkeit, Zwei-Faktor).
 *  Eigene Rollen werden nie zu „admin“ – unbekannte Rollen gelten als „mitglied“ (wie in firestore.rules). */
export function artVon(rolle: Rolle, eigene: Record<string, EigeneRolle> = EIGENE): Grundrolle {
  if (istGrundrolle(rolle)) return rolle;
  const a = eigene[rolle]?.art;
  return a && a !== ('admin' as string) && istGrundrolle(a) ? a : 'mitglied';
}

export function rollenName(rolle: Rolle, eigene: Record<string, EigeneRolle> = EIGENE): string {
  return ROLLEN.find((r) => r.id === rolle)?.name ?? eigene[rolle]?.name ?? rolle;
}

export interface RollenEintrag { id: Rolle; name: string; beschreibung: string; art: Grundrolle; eigen: boolean; bereich?: string }
/** Alle Rollen zum Auswählen: erst die Grundrollen, dann die eigenen (nach Reihenfolge) */
export function alleRollen(eigene: Record<string, EigeneRolle> = EIGENE): RollenEintrag[] {
  const e = Object.entries(eigene).sort(([, a], [, b]) => (a.pos ?? 999) - (b.pos ?? 999) || a.name.localeCompare(b.name))
    .map(([id, r]) => ({ id, name: r.name, beschreibung: r.beschreibung || ROLLEN.find((g) => g.id === r.art)?.beschreibung || '', art: artVon(id, eigene), eigen: true, bereich: r.bereich }));
  return [...ROLLEN.map((r) => ({ ...r, art: r.id, eigen: false })), ...e];
}

/** ID für eine neue eigene Rolle: „r-“ + Name ohne Umlaute/Sonderzeichen, eindeutig */
export function neueRollenId(name: string, vorhanden: string[]): string {
  const b = 'r-' + (name.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28) || 'rolle');
  let id = b, i = 2;
  while (vorhanden.includes(id) || istGrundrolle(id)) id = `${b}-${i++}`;
  return id;
}

/** Vorschläge für typische Vereinsrollen – mit passender Grundrolle und Rechten zum Übernehmen */
export interface RollenVorschlag { name: string; bereich: string; art: RollenArt; beschreibung: string; rechte: Recht[] }
const LESEN: Recht[] = ['intern.zugang'];
export const ROLLEN_VORSCHLAEGE: RollenVorschlag[] = [
  { name: 'Vorsitzende/r', bereich: 'Vorstand', art: 'vorstand', beschreibung: 'Leitet den Verein, vertritt ihn nach außen', rechte: STANDARD_RECHTE.vorstand },
  { name: 'Stellvertretender Vorstand', bereich: 'Vorstand', art: 'vorstand', beschreibung: 'Vertritt den Vorsitz', rechte: STANDARD_RECHTE.vorstand },
  { name: 'Kassenwart', bereich: 'Vorstand', art: 'vorstand', beschreibung: 'Finanzen, Beiträge, Rechnungen, Spendenbescheinigungen',
    rechte: [...LESEN, 'admin.zugang', 'finanzen.verwalten', 'mitglieder.verwalten', 'formulare.verwalten', 'vertraege.verwalten', 'shop.verwalten', 'email.senden', 'statistik.sehen', 'aufgaben.verwalten', 'mitteilungen.senden'] },
  { name: 'Schriftführer', bereich: 'Vorstand', art: 'vorstand', beschreibung: 'Protokolle, Dokumente, Rundschreiben',
    rechte: [...LESEN, 'admin.zugang', 'dokumente.verwalten', 'mitteilungen.senden', 'email.senden', 'termine.verwalten', 'aufgaben.verwalten', 'formulare.verwalten'] },
  { name: 'Beisitzer', bereich: 'Vorstand', art: 'vorstand', beschreibung: 'Arbeitet im Vorstand mit, ohne eigenes Ressort',
    rechte: [...LESEN, 'admin.zugang', 'mitteilungen.senden', 'aufgaben.verwalten', 'statistik.sehen'] },
  { name: 'Kassenprüfer', bereich: 'Kontrolle', art: 'mitglied', beschreibung: 'Prüft die Kasse – sieht Finanzen, gehört nicht zum Vorstand',
    rechte: [...LESEN, 'admin.zugang', 'finanzen.verwalten'] },
  { name: 'Datenschutzbeauftragte/r', bereich: 'Kontrolle', art: 'mitglied', beschreibung: 'Achtet auf Datenschutz, sieht das Protokoll',
    rechte: [...LESEN, 'admin.zugang', 'statistik.sehen'] },
  { name: 'Kinderschutzbeauftragte/r', bereich: 'Beauftragte', art: 'mitglied', beschreibung: 'Ansprechperson für Kinder- und Jugendschutz',
    rechte: [...LESEN, 'mitteilungen.senden'] },
  { name: 'Inklusions- und Integrationsbeauftragte/r', bereich: 'Beauftragte', art: 'mitglied', beschreibung: 'Ansprechperson für Inklusion und Integration',
    rechte: [...LESEN, 'mitteilungen.senden'] },
  { name: 'Abteilungsleiter/in', bereich: 'Sport', art: 'trainer', beschreibung: 'Leitet eine Abteilung: Mannschaften, Spiele, Termine',
    rechte: [...LESEN, 'trainer.zugang', 'admin.zugang', 'mitteilungen.senden', 'termine.verwalten', 'spiele.verwalten'] },
  { name: 'Trainer/in / Übungsleiter/in', bereich: 'Sport', art: 'trainer', beschreibung: 'Eigene Mannschaften: Kader, Training, Spieltage',
    rechte: STANDARD_RECHTE.trainer },
  { name: 'Co-Trainer/in', bereich: 'Sport', art: 'trainer', beschreibung: 'Unterstützt beim Training der eigenen Mannschaft', rechte: ['intern.zugang', 'trainer.zugang'] },
  { name: 'Jugendwart/in', bereich: 'Sport', art: 'trainer', beschreibung: 'Kümmert sich um alle Jugendmannschaften',
    rechte: [...LESEN, 'trainer.zugang', 'admin.zugang', 'mitteilungen.senden', 'termine.verwalten'] },
  { name: 'Sportwart/in', bereich: 'Sport', art: 'trainer', beschreibung: 'Spielbetrieb: Spiele, Tabellen, Gegner',
    rechte: [...LESEN, 'trainer.zugang', 'admin.zugang', 'spiele.verwalten', 'mitteilungen.senden'] },
  { name: 'Schießsportleiter/in / Standaufsicht', bereich: 'Sport', art: 'trainer', beschreibung: 'Verantwortlich für Training und Aufsicht im Sportschießen',
    rechte: [...LESEN, 'trainer.zugang', 'mitteilungen.senden'] },
  { name: 'Mannschaftsbetreuer/in', bereich: 'Sport', art: 'trainer', beschreibung: 'Organisiert rund um die eigene Mannschaft', rechte: ['intern.zugang', 'trainer.zugang'] },
  { name: 'Schiedsrichter/in', bereich: 'Sport', art: 'mitglied', beschreibung: 'Pfeift Spiele des Vereins', rechte: LESEN },
  { name: 'Zeugwart / Gerätewart', bereich: 'Organisation', art: 'mitglied', beschreibung: 'Trikots, Bälle, Geräte und Fanshop-Artikel', rechte: [...LESEN, 'admin.zugang', 'shop.verwalten'] },
  { name: 'Veranstaltungswart/in', bereich: 'Organisation', art: 'redakteur', beschreibung: 'Feste, Turniere, Veranstaltungen und Fotos',
    rechte: [...LESEN, 'admin.zugang', 'termine.verwalten', 'medien.verwalten', 'news.verwalten'] },
  { name: 'Presse- / Social-Media-Wart', bereich: 'Organisation', art: 'redakteur', beschreibung: 'News, Galerie, Werbung und Social Media', rechte: STANDARD_RECHTE.redakteur },
  { name: 'Webmaster', bereich: 'Organisation', art: 'redakteur', beschreibung: 'Pflegt die Webseite', rechte: [...LESEN, 'admin.zugang', 'news.verwalten', 'termine.verwalten', 'medien.verwalten', 'statistik.sehen'] },
  { name: 'Sponsoring-Beauftragte/r', bereich: 'Organisation', art: 'mitglied', beschreibung: 'Betreut Sponsoren und Partner', rechte: [...LESEN, 'admin.zugang', 'sponsoren.verwalten', 'werbung.erstellen'] },
  { name: 'Mitgliederverwaltung', bereich: 'Organisation', art: 'mitglied', beschreibung: 'Mitgliederliste, Anträge, Geburtstage', rechte: [...LESEN, 'admin.zugang', 'mitglieder.verwalten', 'formulare.verwalten'] },
  { name: 'Elternvertreter/in', bereich: 'Mitglieder', art: 'mitglied', beschreibung: 'Vertritt die Eltern einer Jugendmannschaft', rechte: LESEN },
  { name: 'Ehrenmitglied', bereich: 'Mitglieder', art: 'mitglied', beschreibung: 'Mitgliederbereich', rechte: LESEN },
];

/** Vorschläge passend zur Eingabe (Name oder Bereich, ohne Groß/Klein und Umlaut-Schreibweise), ohne schon vorhandene */
export function vorschlaegeFuer(eingabe: string, vorhandeneNamen: string[]): RollenVorschlag[] {
  const norm = (x: string) => x.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  const q = norm(eingabe.trim()), da = new Set(vorhandeneNamen.map(norm));
  return ROLLEN_VORSCHLAEGE.filter((v) => !da.has(norm(v.name)) && (!q || norm(v.name).includes(q) || norm(v.bereich).includes(q) || norm(v.beschreibung).includes(q)));
}

/** Version der Rechte-Liste: bei neuen Rechten erhöhen, damit gespeicherte Vereine sie für ihre Rollen nachträglich bekommen */
export const RECHTE_VERSION = 4;
const NEU_IN: Record<number, Recht[]> = { 2: ['email.senden', 'finanzen.verwalten', 'werbung.erstellen'], 3: ['shop.verwalten'], 4: ['vertraege.verwalten', 'aufgaben.verwalten', 'assistent.nutzen'] };

/** Neue Rechte (seit der gespeicherten Version) den Rollen geben, die sie standardmäßig haben */
export function rechteErgaenzen(rechte: Record<Rolle, Recht[]>, version = 1): Record<Rolle, Recht[]> {
  const neu = { ...rechte };
  for (let v = version + 1; v <= RECHTE_VERSION; v++)
    for (const recht of NEU_IN[v] ?? [])
      for (const rolle of Object.keys(STANDARD_RECHTE) as Grundrolle[])
        if (STANDARD_RECHTE[rolle].includes(recht) && !(neu[rolle] ?? []).includes(recht)) neu[rolle] = [...(neu[rolle] ?? []), recht];
  for (const rolle of Object.keys(STANDARD_RECHTE) as Grundrolle[])
    if (!neu[rolle]) neu[rolle] = [...STANDARD_RECHTE[rolle]];
  return neu;
}
