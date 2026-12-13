// Baut die Suchliste. Mitglieder kommen nur hinein, wenn der Aufrufer das ausdrücklich erlaubt.
import type { Suchquelle } from './suche';
import type { HilfeArtikel } from './hilfe';
import type { Recht } from './rechte';
import type { Dokument, Mannschaft, Mitglied, News, Termin } from './typen';

export interface Suchseite { titel: string; pfad: string; text: string }

export const OEFFENTLICHE_SEITEN: Suchseite[] = [
  { titel: 'Startseite', pfad: '/', text: 'verein willkommen' },
  { titel: 'Verein', pfad: '/verein', text: 'über uns' },
  { titel: 'Vorstand', pfad: '/verein/vorstand', text: 'vorsitz' },
  { titel: 'Geschichte', pfad: '/verein/geschichte', text: 'chronik' },
  { titel: 'Satzung', pfad: '/verein/satzung', text: 'ordnung' },
  { titel: 'Trainingszeiten', pfad: '/verein/trainingszeiten', text: 'training schnuppern' },
  { titel: 'Sportstätten', pfad: '/verein/sportstaetten', text: 'halle platz' },
  { titel: 'Downloads', pfad: '/downloads', text: 'dokumente dateien formulare' },
  { titel: 'Abteilungen', pfad: '/mannschaften', text: 'mannschaften teams sportarten' },
  { titel: 'Trainer und Betreuer', pfad: '/mannschaften/trainer', text: 'ansprechpartner' },
  { titel: 'Spielplan', pfad: '/spielbetrieb/spielplan', text: 'spiele termine kalender' },
  { titel: 'Ergebnisse', pfad: '/spielbetrieb/ergebnisse', text: 'resultate' },
  { titel: 'Tabellen', pfad: '/spielbetrieb/tabellen', text: 'tabelle punkte' },
  { titel: 'Spielerstatistik', pfad: '/spielbetrieb/statistik', text: 'tore einsätze' },
  { titel: 'Archiv', pfad: '/spielbetrieb/archiv', text: 'alte saison' },
  { titel: 'Neuigkeiten', pfad: '/news', text: 'news beiträge' },
  { titel: 'Veranstaltungen', pfad: '/veranstaltungen', text: 'termine kalender fest' },
  { titel: 'Galerie', pfad: '/galerie', text: 'fotos videos alben' },
  { titel: 'Sponsoren', pfad: '/sponsoren', text: 'partner' },
  { titel: 'Mitglied werden', pfad: '/mitglied-werden', text: 'antrag aufnahme formular sepa' },
  { titel: 'Kontakt', pfad: '/kontakt', text: 'formular anfrage nachricht' },
  { titel: 'Anmeldung', pfad: '/login', text: 'login passwort' },
  { titel: 'Registrieren', pfad: '/registrieren', text: 'konto zugang' },
  { titel: 'Fanshop', pfad: '/shop', text: 'artikel warenkorb kasse' },
  { titel: 'Impressum', pfad: '/impressum', text: 'anbieter' },
  { titel: 'Datenschutz', pfad: '/datenschutz', text: 'dsgvo cookies' },
  { titel: 'Gästebuch', pfad: '/gaestebuch', text: 'grüße' },
  { titel: 'Links', pfad: '/links', text: 'verweise' },
  { titel: 'Hilfe', pfad: '/hilfe', text: 'anleitung erklärung' },
];

export interface Suchfunktion { titel: string; pfad: string; text: string; recht: Recht }

/** Funktionen, die im Verwaltungsmenü wirklich stehen. Excel-Import gibt es nicht. */
export const FUNKTIONEN: Suchfunktion[] = [
  { titel: 'E-Mail und Rundschreiben', pfad: '/admin/email', text: 'postausgang vorlagen mail newsletter', recht: 'email.senden' },
  { titel: 'Mitgliederliste', pfad: '/admin/mitglieder', text: 'mitglieder excel export csv beitrag', recht: 'mitglieder.verwalten' },
  { titel: 'Veranstaltungen verwalten', pfad: '/admin/termine', text: 'termine kalender', recht: 'termine.verwalten' },
  { titel: 'Finanzen und Kasse', pfad: '/admin/finanzen', text: 'zahlungen rechnungen beiträge spenden kasse', recht: 'finanzen.verwalten' },
  { titel: 'Anträge und Anfragen', pfad: '/admin/formulare', text: 'formulare aufnahme kontakt', recht: 'formulare.verwalten' },
  { titel: 'Aufgaben', pfad: '/admin/aufgaben', text: 'todo fristen', recht: 'aufgaben.verwalten' },
  { titel: 'Verträge', pfad: '/admin/vertraege', text: 'kündigung frist', recht: 'vertraege.verwalten' },
  { titel: 'Fanshop verwalten', pfad: '/admin/shop', text: 'bestellungen artikel', recht: 'shop.verwalten' },
  { titel: 'Werbung', pfad: '/admin/werbung', text: 'social media bild', recht: 'werbung.erstellen' },
  { titel: 'Datenschutz und Sicherheit', pfad: '/admin/datenschutz', text: 'auskunft löschung dsgvo', recht: 'verein.verwalten' },
  { titel: 'Benutzer und Rollen', pfad: '/admin/benutzer', text: 'zugang freischalten', recht: 'benutzer.verwalten' },
  { titel: 'Rechteverwaltung', pfad: '/admin/rechte', text: 'berechtigung matrix', recht: 'rechte.verwalten' },
  { titel: 'Datensicherung', pfad: '/admin/sicherung', text: 'backup wiederherstellen', recht: 'sicherung.verwalten' },
  { titel: 'Änderungsprotokoll', pfad: '/admin/protokoll', text: 'historie wer hat geändert', recht: 'statistik.sehen' },
  { titel: 'Hilfe zur Verwaltung', pfad: '/admin/hilfe', text: 'anleitung erklärung', recht: 'admin.zugang' },
];

export function indexBauen(input: {
  seiten: Suchseite[];
  mannschaften: Pick<Mannschaft, 'id' | 'name' | 'sportart' | 'kurz'>[];
  news: Pick<News, 'id' | 'titel' | 'anriss'>[];
  termine: Pick<Termin, 'id' | 'titel' | 'ort'>[];
  dokumente: Pick<Dokument, 'id' | 'titel' | 'kategorie'>[];
  dokumentPfad?: string;
  hilfe: Pick<HilfeArtikel, 'id' | 'titel' | 'was' | 'pfad' | 'woerter'>[];
  funktionen: Suchfunktion[];
  /** null = nicht erlaubt. Niemals die ganze Liste ohne diese Freigabe übergeben. */
  mitglieder: Pick<Mitglied, 'id' | 'vorname' | 'nachname' | 'abteilung' | 'email'>[] | null;
}): Suchquelle[] {
  const aus: Suchquelle[] = [
    ...input.seiten.map((s) => ({ id: `seite:${s.pfad}`, gruppe: 'Seiten', titel: s.titel, text: s.text, pfad: s.pfad })),
    ...input.mannschaften.map((m) => ({ id: `team:${m.id}`, gruppe: 'Abteilungen', titel: m.name, text: `${m.sportart} ${m.kurz}`, pfad: `/mannschaften/${m.id}` })),
    ...input.news.map((n) => ({ id: `news:${n.id}`, gruppe: 'Neuigkeiten', titel: n.titel, text: n.anriss, pfad: `/news/${n.id}` })),
    ...input.termine.map((t) => ({ id: `termin:${t.id}`, gruppe: 'Termine', titel: t.titel, text: t.ort ?? '', pfad: '/veranstaltungen' })),
    ...input.dokumente.map((d) => ({ id: `dok:${d.id}`, gruppe: 'Dokumente', titel: d.titel, text: d.kategorie, pfad: input.dokumentPfad ?? '/downloads' })),
    ...input.hilfe.map((h) => ({ id: `hilfe:${h.id}`, gruppe: 'Hilfe', titel: h.titel, text: `${h.was} ${h.woerter ?? ''}`, pfad: h.pfad.startsWith('/admin') ? `/admin/hilfe#${h.id}` : `/hilfe#${h.id}` })),
    ...input.funktionen.map((f, i) => ({ id: `fn:${i}:${f.pfad}`, gruppe: 'Funktionen', titel: f.titel, text: f.text, pfad: f.pfad })),
  ];
  if (input.mitglieder) {
    for (const m of input.mitglieder) {
      aus.push({
        id: `mitglied:${m.id}`, gruppe: 'Mitglieder', titel: `${m.nachname}, ${m.vorname}`,
        text: `${m.abteilung} ${m.email ?? ''}`, pfad: '/admin/mitglieder',
      });
    }
  }
  return aus;
}
