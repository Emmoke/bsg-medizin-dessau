// Postfach: gemeinsames Vereinspostfach im Portal – eingehende E-Mails lesen, beantworten, weiterleiten, zuweisen,
// neue E-Mails schreiben, Gesendetes sehen und die Verbindung zum Postfach einrichten.
// Abgeholt wird alle 10 Minuten vom GitHub-Job werkzeuge/posteingang.mjs (IMAP); verschickt wird über den
// Postausgang (werkzeuge/postausgang.mjs, SMTP). Zugangsdaten: Reiter „Verbindung“ (Passwort nur schreibbar).
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, Check, CheckCheck, Download, Forward, Inbox, Mail, MailOpen, Paperclip, PenSquare, Plug, RotateCcw, Reply, ReplyAll, Search, Send, Trash2, X,
} from 'lucide-react';
import { aktualisieren, entfernen, hinzufuegen, jetztIso, neueId, vereinAendern } from '../daten/speicher';
import { postanhangLaden, postanhangLoeschen, postfachPasswortSetzen, postfachStatus, type PostfachStatus } from '../daten/cloud';
import { CLOUD } from '../daten/modus';
import { hatRecht } from '../daten/rechte';
import type { EmailKonto, PosteingangMail, Postausgang } from '../daten/typen';
import { Auswahl, Eingabe, Feld, Karte, Knopf, Kopf, Leer, Marke, Reiter, Schalter, Textbereich, bestaetigen, hinweis } from '../ui/bausteine';
import type { SeitenProps } from './Portal';

type Ansicht = 'eingang' | 'gesendet' | 'verfassen' | 'verbindung';
type Filter = 'offen' | 'ungelesen' | 'mir' | 'alle' | 'erledigt';
interface Entwurf { an: string; cc: string; betreff: string; text: string; anhaenge: { name: string; daten: string }[]; bezug?: PosteingangMail; art: string }

const LEER: Entwurf = { an: '', cc: '', betreff: '', text: '', anhaenge: [], art: 'E-Mail' };
const MAX_DATEI = 750 * 1024;

/** Voreinstellungen gängiger Anbieter (Port 465 = SSL, 587 = STARTTLS) */
export const ANBIETER: { id: string; name: string; smtp: string; smtpPort: number; imap: string; hinweis: string; schritte?: { text: string; link?: string }[] }[] = [
  { id: 'ionos', name: 'IONOS (1&1)', smtp: 'smtp.ionos.de', smtpPort: 465, imap: 'imap.ionos.de',
    hinweis: 'Es muss ein echtes E-Mail-Postfach sein – eine reine Weiterleitung (z. B. an Gmail) hat kein Passwort und funktioniert nicht.',
    schritte: [
      { text: 'Im IONOS-Kundenkonto die E-Mail-Übersicht öffnen', link: 'https://mein.ionos.de/email-overview' },
      { text: 'Steht bei der Adresse „Typ: Weiterleitung“, über „Weitere E-Mail-Adresse anlegen“ ein Postfach anlegen (z. B. postfach@…) und ein Passwort vergeben. Steht dort ein Preis, vorher im Vorstand klären.' },
      { text: 'Hier die Adresse des Postfachs und sein Passwort eintragen und speichern.' },
    ] },
  { id: 'gmail', name: 'Gmail (kostenloses Google-Konto)', smtp: 'smtp.gmail.com', smtpPort: 465, imap: 'imap.gmail.com',
    hinweis: 'Kostenlos – bitte nichts bei „Google Workspace“ buchen. Eingetragen wird ein App-Passwort (16 Buchstaben), nicht das normale Passwort.',
    schritte: [
      { text: 'Ein privates Browserfenster öffnen (Strg + Umschalt + N) und mit dem Vereins-Gmail-Konto anmelden – nicht mit einem anderen Konto.', link: 'https://mail.google.com' },
      { text: 'Bestätigung in zwei Schritten einschalten (falls noch aus).', link: 'https://myaccount.google.com/signinoptions/twosv' },
      { text: 'App-Passwort erstellen: Name „Vereinsportal“ → Erstellen → die 16 Buchstaben kopieren.', link: 'https://myaccount.google.com/apppasswords' },
      { text: 'Hier die Gmail-Adresse und das App-Passwort eintragen und speichern.' },
    ] },
  { id: 'strato', name: 'Strato', smtp: 'smtp.strato.de', smtpPort: 465, imap: 'imap.strato.de', hinweis: 'Passwort des Postfachs bei Strato.' },
  { id: 'gmx', name: 'GMX', smtp: 'mail.gmx.net', smtpPort: 465, imap: 'imap.gmx.net', hinweis: 'In den GMX-Einstellungen unter „POP3/IMAP Abruf“ den Zugriff per IMAP erlauben.' },
  { id: 'webde', name: 'WEB.DE', smtp: 'smtp.web.de', smtpPort: 587, imap: 'imap.web.de', hinweis: 'In den WEB.DE-Einstellungen unter „POP3/IMAP Abruf“ den Zugriff per IMAP erlauben.' },
  { id: 'tonline', name: 'T-Online', smtp: 'securesmtp.t-online.de', smtpPort: 465, imap: 'secureimap.t-online.de', hinweis: 'Im E-Mail-Center ein eigenes „E-Mail-Passwort“ für Programme anlegen und hier eintragen.' },
  { id: 'anderer', name: 'Anderer Anbieter', smtp: '', smtpPort: 465, imap: '', hinweis: 'Server und Ports stehen in der Hilfe deines Anbieters (Stichwort „IMAP/SMTP-Einstellungen“).' },
];

function wann(iso: string): string {
  const heute = new Date().toISOString().slice(0, 10);
  const [tag, zeit = ''] = iso.split('T');
  if (tag === heute) return zeit.slice(0, 5);
  const [j, m, t] = tag.split('-');
  return `${t}.${m}.${j === heute.slice(0, 4) ? '' : j.slice(2)}`;
}
const lang = (iso: string) => { const [tag, zeit = ''] = iso.split('T'); const [j, m, t] = tag.split('-'); return `${t}.${m}.${j}${zeit ? ` um ${zeit.slice(0, 5)} Uhr` : ''}`; };
const groesse = (b: number) => b > 1e6 ? `${(b / 1e6).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`;
const mitPraefix = (p: string, betreff: string) => new RegExp(`^${p}:`, 'i').test(betreff) ? betreff : `${p}: ${betreff}`;
const adressen = (s: string) => s.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean).map((x) => {
  const m = x.match(/^(.*)<([^>]+)>$/);
  return m ? { name: m[1].trim().replace(/^"|"$/g, '') || undefined, email: m[2].trim() } : { email: x };
});
const gueltig = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
function zitat(m: PosteingangMail): string {
  return `\n\n\nAm ${lang(m.datum)} schrieb ${m.von || m.vonAdresse}:\n` + m.text.split('\n').map((z) => `> ${z}`).join('\n');
}

/** Technische Fehlermeldung des Mailservers in verständliche Worte übersetzen */
export function fehlerErklaeren(f?: string): string | undefined {
  if (!f) return undefined;
  if (/535|auth|credentials|login|Command failed|AUTHENTICATIONFAILED/i.test(f)) return `Anmeldung abgelehnt – Adresse oder Passwort stimmt nicht, oder die Adresse ist nur eine Weiterleitung ohne eigenes Postfach. Bei Gmail muss ein App-Passwort eingetragen sein. (${f})`;
  if (/ENOTFOUND|getaddrinfo/i.test(f)) return `Server nicht gefunden – bitte Server-Namen prüfen. (${f})`;
  if (/timeout|ETIMEDOUT|ECONNREFUSED/i.test(f)) return `Server antwortet nicht – bitte Server und Port prüfen. (${f})`;
  return f;
}

/** Anzahl ungelesener E-Mails (für Menü und Schnellleiste) */
export const ungelesenePost = (d: { posteingang: PosteingangMail[] }) => d.posteingang.filter((m) => !m.gelesen).length;

export function Postfach(p: SeitenProps) {
  const { d, b } = p;
  const [ansicht, setAnsicht] = useState<Ansicht>('eingang');
  const [entwurf, setEntwurf] = useState<Entwurf>(LEER);
  const [status, setStatus] = useState<PostfachStatus | null>(null);
  useEffect(() => { if (CLOUD) postfachStatus().then(setStatus); }, [ansicht]);
  const darfVerbindung = hatRecht(b, 'verein.verwalten', d);
  const konto = d.verein.emailKonto;
  const eingerichtet = !!konto?.passwortGesetzt || !!status?.versand?.zuletzt;

  function schreiben(e: Partial<Entwurf>) { setEntwurf({ ...LEER, ...e }); setAnsicht('verfassen'); }

  return (
    <div>
      <Kopf titel="Postfach" beschreibung={<>
        Gemeinsames Vereinspostfach{konto?.adresse ? <> <b>{konto.adresse}</b></> : null} – lesen, beantworten, weiterleiten, zuweisen.
        {CLOUD && status?.letzterAbruf && <span className="block text-xs text-slate-500">Zuletzt abgerufen: {lang(status.letzterAbruf)} · neue E-Mails kommen alle 10 Minuten</span>}
      </>} aktionen={<Knopf art="primaer" onClick={() => schreiben({})}><PenSquare className="h-4 w-4" /> Neue E-Mail</Knopf>} />
      {CLOUD && (status?.fehler || status?.versand?.fehler) && (
        <div className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          <strong>Verbindung zum Postfach klappt nicht:</strong> {fehlerErklaeren(status.fehler || status.versand?.fehler)}
          {darfVerbindung && <> – bitte im Reiter <button className="font-semibold underline" onClick={() => setAnsicht('verbindung')}>Verbindung</button> Adresse und Passwort prüfen.</>}
        </div>
      )}
      {CLOUD && !eingerichtet && ansicht !== 'verbindung' && (
        <div className="mb-4 rounded-xl bg-sky-50 p-3 text-sm text-sky-900 ring-1 ring-sky-200">
          Das Vereinspostfach ist noch nicht verbunden. {darfVerbindung
            ? <button className="font-semibold underline" onClick={() => setAnsicht('verbindung')}>Jetzt einrichten</button>
            : 'Bitte den Vorstand bitten, es unter Postfach → Verbindung einzurichten.'}
        </div>
      )}
      <Reiter<Ansicht> aktiv={ansicht} onChange={setAnsicht} werte={[
        { id: 'eingang', text: 'Posteingang', zahl: ungelesenePost(d) || undefined },
        { id: 'gesendet', text: 'Gesendet' },
        { id: 'verfassen', text: 'Verfassen' },
        ...(darfVerbindung ? [{ id: 'verbindung' as const, text: 'Verbindung' }] : []),
      ]} />
      {ansicht === 'eingang' && <Eingang {...p} schreiben={schreiben} />}
      {ansicht === 'gesendet' && <Gesendet {...p} />}
      {ansicht === 'verfassen' && <Verfassen key={entwurf.betreff + entwurf.an} {...p} start={entwurf} fertig={() => { setEntwurf(LEER); setAnsicht(entwurf.bezug ? 'eingang' : 'gesendet'); }} />}
      {ansicht === 'verbindung' && darfVerbindung && <Verbindung {...p} status={status} />}
    </div>
  );
}

// ---------------- Posteingang ----------------
function Eingang({ d, b, schreiben }: SeitenProps & { schreiben: (e: Partial<Entwurf>) => void }) {
  const [filter, setFilter] = useState<Filter>('offen');
  const [suche, setSuche] = useState('');
  const [offenId, setOffenId] = useState<string | null>(null);
  const alle = useMemo(() => [...d.posteingang].sort((x, y) => y.datum.localeCompare(x.datum)), [d.posteingang]);
  const passt: Record<Filter, (m: PosteingangMail) => boolean> = {
    offen: (m) => !m.erledigt, ungelesen: (m) => !m.gelesen, mir: (m) => m.zustaendigId === b.id && !m.erledigt, alle: () => true, erledigt: (m) => !!m.erledigt,
  };
  const q = suche.trim().toLowerCase();
  const liste = alle.filter((m) => passt[filter](m) && (!q || `${m.von} ${m.vonAdresse} ${m.betreff} ${m.text} ${m.notiz ?? ''}`.toLowerCase().includes(q)));
  const mail = alle.find((m) => m.id === offenId);
  const team = d.benutzer.filter((u) => u.aktiv && hatRecht(u, 'email.senden', d));

  if (mail) return <Lesen d={d} b={b} mail={mail} team={team} zurueck={() => setOffenId(null)} schreiben={schreiben} />;
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <Reiter<Filter> aktiv={filter} onChange={setFilter} werte={[
          { id: 'offen', text: 'Offen', zahl: alle.filter(passt.offen).length }, { id: 'ungelesen', text: 'Ungelesen', zahl: alle.filter(passt.ungelesen).length },
          { id: 'mir', text: 'Mir zugewiesen', zahl: alle.filter(passt.mir).length }, { id: 'alle', text: 'Alle', zahl: alle.length },
          { id: 'erledigt', text: 'Erledigt', zahl: alle.filter(passt.erledigt).length },
        ]} />
        {alle.some((m) => !m.gelesen) && <Knopf klein onClick={() => alle.filter((m) => !m.gelesen).forEach((m) => aktualisieren('posteingang', m.id, { gelesen: true }))}><CheckCheck className="h-4 w-4" /> Alle gelesen</Knopf>}
      </div>
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <Eingabe aria-label="E-Mails durchsuchen" placeholder="Absender, Betreff, Text oder Notiz suchen" className="pl-9" value={suche} onChange={(e) => setSuche(e.target.value)} />
      </div>
      {!liste.length ? (
        alle.length
          ? <Leer titel="Keine E-Mails in dieser Ansicht" text={filter === 'offen' ? 'Alles erledigt 🎉' : undefined} />
          : <Leer titel="Noch keine E-Mails" text={CLOUD ? 'Sobald das Vereinspostfach verbunden ist, erscheinen neue E-Mails hier – alle 10 Minuten.' : undefined} />
      ) : (
        <Karte innen={false}>
          <ul className="divide-y divide-slate-100">
            {liste.map((m) => {
              const wer = m.zustaendigId ? d.benutzer.find((u) => u.id === m.zustaendigId) : undefined;
              return (
                <li key={m.id}>
                  <button onClick={() => { setOffenId(m.id); if (!m.gelesen) aktualisieren('posteingang', m.id, { gelesen: true }); }} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-slate-50">
                    {m.gelesen ? <MailOpen className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" aria-hidden /> : <Inbox className="mt-0.5 h-5 w-5 shrink-0 text-primaer" aria-hidden />}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={`truncate text-sm ${m.gelesen ? 'text-slate-700' : 'font-bold text-slate-900'}`}>{m.von || m.vonAdresse}</span>
                        <span className="shrink-0 text-xs text-slate-500">{wann(m.datum)}</span>
                      </span>
                      <span className={`block truncate text-sm ${m.gelesen ? 'text-slate-700' : 'font-semibold text-slate-900'}`}>
                        {m.betreff}{!!m.anhaenge?.length && <Paperclip className="ml-1 inline h-3.5 w-3.5 text-slate-400" aria-label="mit Anhang" />}
                      </span>
                      <span className="block truncate text-xs text-slate-500">{m.vorschau}</span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      {m.beantwortet ? <Marke ton="gruen">beantwortet</Marke> : m.erledigt ? <Marke ton="gruen">erledigt</Marke> : null}
                      {wer && <Marke ton="blau">{wer.vorname}</Marke>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Karte>
      )}
    </div>
  );
}

async function anhangOeffnen(a: { name: string; id?: string }) {
  if (!a.id) { hinweis('Dieser Anhang ist zu groß für das Portal – bitte im Webmail des Anbieters öffnen', 'fehler'); return; }
  if (!CLOUD) { hinweis('Demo: Anhänge gibt es erst mit verbundenem Postfach'); return; }
  const daten = await postanhangLaden(a.id).catch(() => null);
  if (!daten) { hinweis('Anhang nicht gefunden', 'fehler'); return; }
  const link = document.createElement('a'); link.href = daten; link.download = a.name; link.click();
}

function Lesen({ d, b, mail, team, zurueck, schreiben }: Pick<SeitenProps, 'd' | 'b'> & { mail: PosteingangMail; team: SeitenProps['b'][]; zurueck: () => void; schreiben: (e: Partial<Entwurf>) => void }) {
  const [notiz, setNotiz] = useState(mail.notiz ?? '');
  useEffect(() => setNotiz(mail.notiz ?? ''), [mail.id, mail.notiz]);
  const eigene = (d.verein.emailKonto?.adresse ?? '').toLowerCase();
  const antwortAn = mail.antwortAn || mail.vonAdresse;
  const weitere = adressen(`${mail.an}, ${mail.cc ?? ''}`).filter((x) => gueltig(x.email) && x.email.toLowerCase() !== eigene && x.email.toLowerCase() !== antwortAn);
  const anrede = `Hallo ${mail.von.split(/\s+/)[0] || ''},\n\n`;
  const bezug = { bezug: mail, art: 'Antwort' };
  const sig = d.verein.emailEinstellungen?.signatur;
  const mitSig = (t: string) => t + (sig ? `\n\n--\n${sig}` : '');

  function loeschen() {
    if (!bestaetigen('Diese E-Mail aus dem Portal löschen? (Im Postfach beim Anbieter bleibt sie erhalten.)')) return;
    if (CLOUD) mail.anhaenge?.forEach((a) => a.id && postanhangLoeschen(a.id));
    entfernen('posteingang', mail.id, `E-Mail gelöscht: ${mail.betreff}`);
    zurueck();
  }

  return (
    <div>
      <Knopf klein onClick={zurueck}><ArrowLeft className="h-4 w-4" /> Zurück zur Liste</Knopf>
      <div className="mt-3 grid gap-4 lg:grid-cols-[1fr_280px]">
        <Karte>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-slate-900">{mail.betreff}</h2>
              <p className="text-sm text-slate-700"><strong>{mail.von}</strong> &lt;{mail.vonAdresse}&gt;</p>
              <p className="text-xs text-slate-500">An: {mail.an}{mail.cc ? ` · Cc: ${mail.cc}` : ''} · {lang(mail.datum)}</p>
            </div>
            {mail.beantwortet ? <Marke ton="gruen">beantwortet {wann(mail.beantwortet)}</Marke> : mail.erledigt ? <Marke ton="gruen">erledigt</Marke> : null}
          </div>
          {!!mail.anhaenge?.length && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <Paperclip className="h-4 w-4 text-slate-500" aria-hidden />
              {mail.anhaenge.map((a, i) => (
                <button key={i} onClick={() => anhangOeffnen(a)} className="flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-slate-700 hover:bg-slate-200" title={a.id ? 'Herunterladen' : 'Zu groß fürs Portal – im Webmail öffnen'}>
                  <Download className="h-3.5 w-3.5" aria-hidden />{a.name} <span className="text-slate-500">({groesse(a.groesse)})</span>
                </button>
              ))}
            </div>
          )}
          <div className="mt-4 whitespace-pre-wrap break-words border-t border-slate-100 pt-4 text-sm leading-relaxed text-slate-800">{mail.text || '(kein Text)'}</div>
          <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            <Knopf art="primaer" onClick={() => schreiben({ ...bezug, an: antwortAn, betreff: mitPraefix('AW', mail.betreff), text: mitSig(anrede) + zitat(mail) })}><Reply className="h-4 w-4" /> Antworten</Knopf>
            {weitere.length > 0 && <Knopf onClick={() => schreiben({ ...bezug, an: antwortAn, cc: weitere.map((x) => x.email).join(', '), betreff: mitPraefix('AW', mail.betreff), text: mitSig(anrede) + zitat(mail) })}><ReplyAll className="h-4 w-4" /> Allen antworten</Knopf>}
            <Knopf onClick={() => schreiben({ art: 'Weiterleitung', betreff: mitPraefix('WG', mail.betreff),
              text: mitSig('\n\n') + `\n\n---------- Weitergeleitete Nachricht ----------\nVon: ${mail.von} <${mail.vonAdresse}>\nDatum: ${lang(mail.datum)}\nBetreff: ${mail.betreff}\nAn: ${mail.an}\n\n${mail.text}`,
              anhaenge: (mail.anhaenge ?? []).filter((a) => a.id).map((a) => ({ name: a.name, daten: `postanhang:${a.id}` })) })}><Forward className="h-4 w-4" /> Weiterleiten</Knopf>
            <Knopf onClick={() => aktualisieren('posteingang', mail.id, { erledigt: !mail.erledigt })}><Check className="h-4 w-4" /> {mail.erledigt ? 'Wieder offen' : 'Erledigt'}</Knopf>
            <Knopf onClick={() => { aktualisieren('posteingang', mail.id, { gelesen: false }); zurueck(); }}><Mail className="h-4 w-4" /> Ungelesen</Knopf>
            <Knopf art="gefahr" onClick={loeschen}><Trash2 className="h-4 w-4" /> Löschen</Knopf>
          </div>
        </Karte>
        <Karte titel="Bearbeitung im Team">
          <div className="space-y-3">
            <Feld label="Zuständig">
              <Auswahl value={mail.zustaendigId ?? ''} onChange={(e) => aktualisieren('posteingang', mail.id, { zustaendigId: e.target.value || undefined }, e.target.value ? `E-Mail zugewiesen: ${mail.betreff}` : undefined)}
                optionen={[{ wert: '', text: '– niemand –' }, ...team.map((u) => ({ wert: u.id, text: `${u.vorname} ${u.nachname}${u.id === b.id ? ' (ich)' : ''}` }))]} />
            </Feld>
            <Feld label="Interne Notiz" hinweis="Nur im Portal sichtbar, nicht für den Absender.">
              <Textbereich rows={4} value={notiz} onChange={(e) => setNotiz(e.target.value)} onBlur={() => notiz !== (mail.notiz ?? '') && aktualisieren('posteingang', mail.id, { notiz: notiz || undefined })} placeholder="z. B. Rückruf am Dienstag vereinbart" />
            </Feld>
          </div>
        </Karte>
      </div>
    </div>
  );
}

// ---------------- Verfassen (neu, Antwort, Weiterleitung) ----------------
function Verfassen({ d, b, start, fertig }: SeitenProps & { start: Entwurf; fertig: () => void }) {
  const [e, setE] = useState<Entwurf>(() => start.text || start.bezug ? start : { ...start, text: d.verein.emailEinstellungen?.signatur ? `\n\n--\n${d.verein.emailEinstellungen.signatur}` : '' });
  const [mitCc, setMitCc] = useState(!!start.cc);
  const datei = useRef<HTMLInputElement>(null);
  const vorlagen = d.verein.emailVorlagen ?? [];
  const an = adressen(e.an), cc = adressen(e.cc);
  const falsch = [...an, ...cc].filter((x) => !gueltig(x.email));

  async function dateienDazu(liste: FileList | null) {
    for (const f of Array.from(liste ?? [])) {
      if (f.size > MAX_DATEI) { hinweis(`„${f.name}“ ist zu groß (höchstens 750 KB je Datei)`, 'fehler'); continue; }
      const daten = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(f); });
      setE((x) => ({ ...x, anhaenge: [...x.anhaenge, { name: f.name, daten }] }));
    }
    if (datei.current) datei.current.value = '';
  }

  function senden() {
    if (!an.length) { hinweis('Bitte mindestens einen Empfänger eintragen', 'fehler'); return; }
    if (falsch.length) { hinweis(`Ungültige Adresse: ${falsch[0].email}`, 'fehler'); return; }
    if (!e.betreff.trim() && !bestaetigen('Ohne Betreff senden?')) return;
    const m = e.bezug;
    hinzufuegen('postausgang', {
      id: neueId('pa'), datum: jetztIso(), autor: `${b.vorname} ${b.nachname}`, art: e.art, an, ...(cc.length ? { cc } : {}),
      betreff: e.betreff.trim() || '(ohne Betreff)', text: e.text, status: 'warteschlange',
      ...(e.anhaenge.length ? { anhaenge: e.anhaenge } : {}),
      ...(m && e.art === 'Antwort' ? { posteingangId: m.id, ...(m.messageId ? { inReplyTo: m.messageId, referenzen: m.referenzen } : {}) } : {}),
    } satisfies Postausgang, `E-Mail in den Postausgang: ${e.betreff}`);
    if (m && e.art === 'Antwort') aktualisieren('posteingang', m.id, { erledigt: true });
    hinweis(CLOUD ? 'E-Mail im Postausgang – wird in den nächsten Minuten verschickt' : 'E-Mail gespeichert (Demo – es wird nichts verschickt)');
    fertig();
  }

  return (
    <Karte titel={e.art === 'Antwort' ? 'Antworten' : e.art === 'Weiterleitung' ? 'Weiterleiten' : 'Neue E-Mail'}>
      <div className="space-y-3">
        <Feld label="An" hinweis="Mehrere Adressen mit Komma trennen">
          <div className="flex gap-2">
            <Eingabe value={e.an} onChange={(x) => setE({ ...e, an: x.target.value })} placeholder="name@beispiel.de" list="postfach-adressen" className="flex-1" />
            {!mitCc && <Knopf klein onClick={() => setMitCc(true)}>Cc</Knopf>}
          </div>
        </Feld>
        <datalist id="postfach-adressen">
          {[...new Set([...d.posteingang.map((m) => m.vonAdresse), ...d.mitglieder.map((m) => m.email ?? '').filter(Boolean)])].slice(0, 300).map((x) => <option key={x} value={x} />)}
        </datalist>
        {mitCc && <Feld label="Cc"><Eingabe value={e.cc} onChange={(x) => setE({ ...e, cc: x.target.value })} list="postfach-adressen" /></Feld>}
        <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
          <Feld label="Betreff"><Eingabe value={e.betreff} onChange={(x) => setE({ ...e, betreff: x.target.value })} /></Feld>
          {vorlagen.length > 0 && (
            <Feld label="Vorlage einfügen">
              <Auswahl value="" onChange={(x) => { const v = vorlagen.find((y) => y.id === x.target.value); if (v) setE({ ...e, betreff: e.betreff || v.betreff, text: v.text + e.text }); }}
                optionen={[{ wert: '', text: '– Vorlage wählen –' }, ...vorlagen.map((v) => ({ wert: v.id, text: v.name }))]} />
            </Feld>
          )}
        </div>
        <Feld label="Text"><Textbereich aria-label="Text" rows={14} value={e.text} onChange={(x) => setE({ ...e, text: x.target.value })} /></Feld>
        <div className="flex flex-wrap items-center gap-2">
          {e.anhaenge.map((a, i) => (
            <span key={i} className="flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-700">
              <Paperclip className="h-3.5 w-3.5" aria-hidden />{a.name}
              <button aria-label={`${a.name} entfernen`} onClick={() => setE({ ...e, anhaenge: e.anhaenge.filter((_, j) => j !== i) })}><X className="h-3.5 w-3.5" /></button>
            </span>
          ))}
          <input ref={datei} type="file" multiple className="hidden" onChange={(x) => dateienDazu(x.target.files)} />
          <Knopf klein onClick={() => datei.current?.click()}><Paperclip className="h-4 w-4" /> Datei anhängen</Knopf>
          <span className="text-xs text-slate-500">je Datei bis 750 KB</span>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
          <Knopf art="primaer" onClick={senden}><Send className="h-4 w-4" /> Senden</Knopf>
          <Knopf onClick={() => { if (!e.text.trim() || bestaetigen('Entwurf verwerfen?')) fertig(); }}>Verwerfen</Knopf>
        </div>
      </div>
    </Karte>
  );
}

// ---------------- Gesendet ----------------
function Gesendet({ d }: SeitenProps) {
  const [offen, setOffen] = useState<string | null>(null);
  const liste = [...d.postausgang].filter((m) => m.status !== 'programm').sort((x, y) => y.datum.localeCompare(x.datum)).slice(0, 200);
  const TON = { warteschlange: 'gelb', gesendet: 'gruen', fehler: 'rot', programm: 'grau' } as const;
  const TEXT = { warteschlange: 'wartet', gesendet: 'gesendet', fehler: 'Fehler', programm: 'Programm' };
  if (!liste.length) return <Leer titel="Noch nichts gesendet" text="Hier erscheinen Antworten, Rundschreiben und neue E-Mails, die über das Vereinspostfach verschickt werden." />;
  return (
    <Karte innen={false}>
      <ul className="divide-y divide-slate-100">
        {liste.map((m) => (
          <li key={m.id} className="px-4 py-3">
            <button className="flex w-full items-start gap-3 text-left" onClick={() => setOffen(offen === m.id ? null : m.id)} aria-expanded={offen === m.id}>
              <Send className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm text-slate-700">An: {m.an.length > 3 ? `${m.an.length} Empfänger` : m.an.map((x) => x.name || x.email).join(', ')}</span>
                  <span className="shrink-0 text-xs text-slate-500">{wann(m.gesendetAm || m.datum)}</span>
                </span>
                <span className="block truncate text-sm font-medium text-slate-900">{m.betreff}{(m.anhang || m.anhaenge?.length) && <Paperclip className="ml-1 inline h-3.5 w-3.5 text-slate-400" aria-label="mit Anhang" />}</span>
                <span className="block text-xs text-slate-500">{m.art} · {m.autor}</span>
              </span>
              <Marke ton={TON[m.status]}>{TEXT[m.status]}</Marke>
            </button>
            {offen === m.id && (
              <div className="ml-7 mt-2">
                {m.fehler && <p className="mb-2 rounded-lg bg-rose-50 p-2 text-xs text-rose-800">{m.fehler}</p>}
                <div className="max-h-80 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-800">{m.text}</div>
                {m.status === 'fehler' && <Knopf klein className="mt-2" onClick={() => aktualisieren('postausgang', m.id, { status: 'warteschlange', fehler: undefined }, `E-Mail erneut senden: ${m.betreff}`)}><RotateCcw className="h-4 w-4" /> Erneut senden</Knopf>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </Karte>
  );
}

// ---------------- Verbindung (Zugangsdaten des Vereinspostfachs) ----------------
function Verbindung({ d, status }: SeitenProps & { status: PostfachStatus | null }) {
  const alt = d.verein.emailKonto;
  const [k, setK] = useState<EmailKonto>(() => alt ?? { anbieter: 'ionos', adresse: d.verein.domain?.vorstand || '', name: d.verein.name, smtpServer: 'smtp.ionos.de', smtpPort: 465, imapServer: 'imap.ionos.de', imapPort: 993, abruf: true });
  const [passwort, setPasswort] = useState('');
  const [auto, setAuto] = useState(d.verein.emailEinstellungen?.versand === 'automatisch');
  const [laedt, setLaedt] = useState(false);
  const anbieter = ANBIETER.find((a) => a.id === k.anbieter) ?? ANBIETER[ANBIETER.length - 1];
  const einst = { versand: 'programm' as const, absenderName: '', signatur: '', ...d.verein.emailEinstellungen };

  function anbieterWaehlen(id: string) {
    const a = ANBIETER.find((x) => x.id === id)!;
    setK({ ...k, anbieter: id, ...(a.smtp ? { smtpServer: a.smtp, smtpPort: a.smtpPort, imapServer: a.imap, imapPort: 993 } : {}) });
  }

  async function speichern() {
    if (!gueltig(k.adresse.trim())) { hinweis('Bitte die E-Mail-Adresse des Postfachs eintragen', 'fehler'); return; }
    if (!k.smtpServer || !k.imapServer) { hinweis('Bitte Postausgangs- und Posteingangsserver eintragen', 'fehler'); return; }
    if (!alt?.passwortGesetzt && !passwort) { hinweis('Bitte das Passwort des Postfachs eintragen', 'fehler'); return; }
    setLaedt(true);
    try {
      if (passwort && CLOUD) await postfachPasswortSetzen(passwort);
      vereinAendern({
        emailKonto: { ...k, adresse: k.adresse.trim(), ...(passwort ? { passwortGesetzt: jetztIso() } : {}) },
        emailEinstellungen: { ...einst, versand: auto ? 'automatisch' : 'programm' },
      }, 'Verbindung zum Vereinspostfach geändert');
      setPasswort('');
      hinweis(CLOUD ? 'Gespeichert – in spätestens 10 Minuten steht hier, ob die Anmeldung geklappt hat' : 'Gespeichert (Demo)');
    } catch {
      hinweis('Passwort konnte nicht gespeichert werden – fehlt das Recht „Vereinsdaten“?', 'fehler');
    } finally { setLaedt(false); }
  }

  async function trennen() {
    if (!bestaetigen('Verbindung zum Postfach trennen? Das gespeicherte Passwort wird gelöscht, es werden keine E-Mails mehr abgeholt oder verschickt.')) return;
    if (CLOUD) await postfachPasswortSetzen(null).catch(() => undefined);
    vereinAendern({ emailKonto: undefined, emailEinstellungen: { ...einst, versand: 'programm' } }, 'Verbindung zum Vereinspostfach getrennt');
    setAuto(false);
    hinweis('Verbindung getrennt');
  }

  const zeile = (titel: string, zuletzt?: string, fehler?: string) => (
    <div className="flex items-start justify-between gap-3 py-2 text-sm">
      <span className="text-slate-700">{titel}</span>
      {fehler ? <Marke ton="rot">Fehler</Marke> : zuletzt ? <Marke ton="gruen">ok · {wann(zuletzt)}</Marke> : <Marke ton="grau">noch nicht gelaufen</Marke>}
    </div>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <Karte titel={<span className="flex items-center gap-2"><Plug className="h-4 w-4" /> Verbindung zum Vereinspostfach</span>}>
        <div className="space-y-4">
          <Feld label="Anbieter"><Auswahl value={k.anbieter} onChange={(x) => anbieterWaehlen(x.target.value)} optionen={ANBIETER.map((a) => ({ wert: a.id, text: a.name }))} /></Feld>
          <div className="rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
            <p>{anbieter.hinweis}</p>
            {anbieter.schritte && (
              <ol className="mt-2 list-decimal space-y-1 pl-4">
                {anbieter.schritte.map((x, i) => (
                  <li key={i}>{x.text}{x.link && <> – <a href={x.link} target="_blank" rel="noopener noreferrer" className="font-semibold text-primaer underline">öffnen</a></>}</li>
                ))}
              </ol>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Feld label="E-Mail-Adresse des Postfachs"><Eingabe type="email" autoComplete="off" value={k.adresse} onChange={(x) => setK({ ...k, adresse: x.target.value })} placeholder="vorstand@bsg-medizin-dessau.de" /></Feld>
            <Feld label="Absendername"><Eingabe value={k.name ?? ''} onChange={(x) => setK({ ...k, name: x.target.value })} placeholder={d.verein.name} /></Feld>
          </div>
          <Feld label="Passwort des Postfachs" hinweis={alt?.passwortGesetzt ? `Hinterlegt am ${lang(alt.passwortGesetzt)}. Leer lassen, um es zu behalten.` : 'Wird geschützt gespeichert und ist danach im Portal nicht mehr lesbar – nur der Abruf-Dienst nutzt es.'}>
            <Eingabe type="password" autoComplete="new-password" value={passwort} onChange={(x) => setPasswort(x.target.value)} placeholder={alt?.passwortGesetzt ? '•••••••• (gespeichert)' : ''} />
          </Feld>
          <details className="rounded-lg ring-1 ring-slate-200" open={k.anbieter === 'anderer'}>
            <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-slate-700">Server und Ports</summary>
            <div className="grid gap-3 p-3 sm:grid-cols-[1fr_110px]">
              <Feld label="Posteingang (IMAP)"><Eingabe value={k.imapServer} onChange={(x) => setK({ ...k, imapServer: x.target.value.trim() })} placeholder="imap.anbieter.de" /></Feld>
              <Feld label="Port"><Eingabe type="number" value={k.imapPort} onChange={(x) => setK({ ...k, imapPort: Number(x.target.value) || 993 })} /></Feld>
              <Feld label="Postausgang (SMTP)"><Eingabe value={k.smtpServer} onChange={(x) => setK({ ...k, smtpServer: x.target.value.trim() })} placeholder="smtp.anbieter.de" /></Feld>
              <Feld label="Port" hinweis="465 = SSL, 587 = STARTTLS"><Eingabe type="number" value={k.smtpPort} onChange={(x) => setK({ ...k, smtpPort: Number(x.target.value) || 465 })} /></Feld>
            </div>
          </details>
          <Schalter an={k.abruf} onChange={(v) => setK({ ...k, abruf: v })} label="E-Mails abholen" beschreibung="Neue E-Mails alle 10 Minuten in den Posteingang des Portals holen (im Postfach beim Anbieter bleiben sie unverändert)." />
          <Schalter an={auto} onChange={setAuto} label="Rundschreiben und Bestätigungen automatisch senden" beschreibung="E-Mail-Center, Anträge, Fanshop und Erinnerungen verschicken über dieses Postfach statt über das eigene E-Mail-Programm." />
          <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
            <Knopf art="primaer" laedt={laedt} onClick={speichern}>Speichern</Knopf>
            {alt && <Knopf art="gefahr" onClick={trennen}>Verbindung trennen</Knopf>}
          </div>
        </div>
      </Karte>
      <div className="space-y-4">
        <Karte titel="Status">
          {!CLOUD ? <p className="text-sm text-slate-600">In der Demo wird keine Verbindung aufgebaut.</p> : (
            <>
              <div className="divide-y divide-slate-100">
                {zeile('Abholen (IMAP)', status?.letzterAbruf, status?.fehler)}
                {zeile('Senden (SMTP)', status?.versand?.zuletzt, status?.versand?.fehler)}
              </div>
              {(status?.fehler || status?.versand?.fehler) && <p className="mt-2 rounded-lg bg-rose-50 p-2 text-xs text-rose-800">{fehlerErklaeren(status.fehler || status.versand?.fehler)}</p>}
              <p className="mt-3 text-xs text-slate-500">Der Abruf-Dienst läuft alle 10 Minuten. Nach dem Speichern zeigt der Status spätestens dann, ob die Anmeldung geklappt hat.</p>
            </>
          )}
        </Karte>
        <Karte titel="Gut zu wissen">
          <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-600">
            <li>Alle mit dem Recht „E-Mail senden“ sehen den Posteingang; die Verbindung ändern nur Personen mit „Vereinsdaten“.</li>
            <li>Anhänge bis 700 KB lassen sich im Portal herunterladen, größere im Webmail des Anbieters.</li>
            <li>Im Portal werden E-Mails nach 12 Monaten gelöscht, im Postfach beim Anbieter bleiben sie.</li>
          </ul>
        </Karte>
      </div>
    </div>
  );
}
