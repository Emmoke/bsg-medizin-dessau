// Postfach: E-Mails, die an das Vereinspostfach geschickt wurden, im Portal lesen und beantworten.
// Abgeholt werden sie alle 10 Minuten vom GitHub-Job werkzeuge/posteingang.mjs (IMAP); Antworten gehen über den
// Postausgang (werkzeuge/postausgang.mjs, SMTP) und landen beim Empfänger im selben Gesprächsverlauf.
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Inbox, Mail, MailOpen, Paperclip, Reply, Search, Trash2 } from 'lucide-react';
import { aktualisieren, entfernen, hinzufuegen, jetztIso, neueId } from '../daten/speicher';
import { postfachStatus } from '../daten/cloud';
import { CLOUD } from '../daten/modus';
import type { PosteingangMail, Postausgang } from '../daten/typen';
import { Eingabe, Karte, Knopf, Kopf, Leer, Marke, Reiter, Textbereich, bestaetigen, hinweis } from '../ui/bausteine';
import type { SeitenProps } from './Portal';

type Filter = 'offen' | 'ungelesen' | 'alle' | 'erledigt';

function wann(iso: string): string {
  const heute = new Date().toISOString().slice(0, 10);
  const [tag, zeit = ''] = iso.split('T');
  if (tag === heute) return zeit.slice(0, 5);
  const [j, m, t] = tag.split('-');
  return `${t}.${m}.${j === heute.slice(0, 4) ? '' : j.slice(2)}`;
}

function zitat(m: PosteingangMail): string {
  const [tag, zeit = ''] = m.datum.split('T');
  const [j, mo, t] = tag.split('-');
  return `\n\n\nAm ${t}.${mo}.${j} um ${zeit.slice(0, 5)} schrieb ${m.von || m.vonAdresse}:\n` + m.text.split('\n').map((z) => `> ${z}`).join('\n');
}

export function Postfach({ d, b }: SeitenProps) {
  const [filter, setFilter] = useState<Filter>('offen');
  const [suche, setSuche] = useState('');
  const [offenId, setOffenId] = useState<string | null>(null);
  const [antwort, setAntwort] = useState<string | null>(null);
  const [status, setStatus] = useState<{ letzterAbruf?: string; fehler?: string } | null>(null);
  useEffect(() => { if (CLOUD) postfachStatus().then(setStatus); }, []);

  const alle = useMemo(() => [...d.posteingang].sort((x, y) => y.datum.localeCompare(x.datum)), [d.posteingang]);
  const zahl = {
    offen: alle.filter((m) => !m.erledigt).length,
    ungelesen: alle.filter((m) => !m.gelesen).length,
    alle: alle.length,
    erledigt: alle.filter((m) => m.erledigt).length,
  };
  const q = suche.trim().toLowerCase();
  const liste = alle.filter((m) =>
    (filter === 'alle' || (filter === 'offen' && !m.erledigt) || (filter === 'ungelesen' && !m.gelesen) || (filter === 'erledigt' && m.erledigt)) &&
    (!q || `${m.von} ${m.vonAdresse} ${m.betreff} ${m.text}`.toLowerCase().includes(q)));
  const mail = alle.find((m) => m.id === offenId) ?? null;

  function oeffnen(m: PosteingangMail) {
    setOffenId(m.id); setAntwort(null);
    if (!m.gelesen) aktualisieren('posteingang', m.id, { gelesen: true });
  }

  function senden(m: PosteingangMail, text: string) {
    if (!text.trim()) { hinweis('Bitte einen Text schreiben', 'fehler'); return; }
    const e = d.verein.emailEinstellungen;
    const betreff = /^(aw|re):/i.test(m.betreff) ? m.betreff : `AW: ${m.betreff}`;
    hinzufuegen('postausgang', {
      id: neueId('pa'), datum: jetztIso(), autor: `${b.vorname} ${b.nachname}`, art: 'Antwort', an: [{ name: m.von, email: m.vonAdresse }], betreff,
      text: text + (e?.signatur ? `\n\n--\n${e.signatur}` : ''), status: 'warteschlange',
      ...(m.messageId ? { inReplyTo: m.messageId, referenzen: m.referenzen } : {}), posteingangId: m.id,
    } satisfies Postausgang, `Antwort an ${m.vonAdresse}: ${betreff}`);
    aktualisieren('posteingang', m.id, { erledigt: true });
    setAntwort(null);
    hinweis(CLOUD ? 'Antwort im Postausgang – wird in den nächsten Minuten verschickt' : 'Antwort gespeichert (Demo – es wird nichts verschickt)');
  }

  const kopf = (
    <Kopf titel="Postfach" beschreibung={<>
      E-Mails an das Vereinspostfach{d.verein.email ? <> ({d.verein.email})</> : null} – lesen, beantworten, als erledigt markieren.
      {CLOUD && status?.letzterAbruf && <span className="block text-xs text-slate-500">Zuletzt abgerufen: {status.letzterAbruf.replace('T', ' um ')} Uhr</span>}
    </>} />
  );
  const fehler = CLOUD && status?.fehler && (
    <div className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
      <strong>Abruf hat nicht geklappt:</strong> {status.fehler}. Bitte Adresse und Passwort des Postfachs in den GitHub-Secrets prüfen (Hilfe → „Postfach“).
    </div>
  );

  // Lesen + Antworten
  if (mail) {
    return (
      <div>
        {kopf}
        <Knopf klein onClick={() => setOffenId(null)}><ArrowLeft className="h-4 w-4" /> Zurück zur Liste</Knopf>
        <Karte className="mt-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-slate-900">{mail.betreff}</h2>
              <p className="text-sm text-slate-700"><strong>{mail.von}</strong> &lt;{mail.vonAdresse}&gt;</p>
              <p className="text-xs text-slate-500">An: {mail.an}{mail.cc ? ` · Cc: ${mail.cc}` : ''} · {mail.datum.replace('T', ' um ')} Uhr</p>
            </div>
            <div className="flex gap-1">
              {mail.beantwortet && <Marke ton="gruen">beantwortet</Marke>}
              {mail.erledigt && !mail.beantwortet && <Marke ton="gruen">erledigt</Marke>}
            </div>
          </div>
          {!!mail.anhaenge?.length && (
            <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <Paperclip className="h-4 w-4" aria-hidden />
              {mail.anhaenge.map((a) => <span key={a.name} className="rounded bg-slate-100 px-2 py-0.5">{a.name}</span>)}
              <span className="text-slate-500">(Anhänge bitte im Webmail öffnen)</span>
            </p>
          )}
          <div className="mt-4 whitespace-pre-wrap break-words border-t border-slate-100 pt-4 text-sm leading-relaxed text-slate-800">{mail.text || '(kein Text)'}</div>
          {antwort === null ? (
            <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
              <Knopf art="primaer" onClick={() => setAntwort(`Hallo ${mail.von.split(/\s+/)[0] || ''},\n\n`)}><Reply className="h-4 w-4" /> Antworten</Knopf>
              <Knopf onClick={() => aktualisieren('posteingang', mail.id, { erledigt: !mail.erledigt })}><Check className="h-4 w-4" /> {mail.erledigt ? 'Wieder offen' : 'Erledigt'}</Knopf>
              <Knopf onClick={() => { aktualisieren('posteingang', mail.id, { gelesen: false }); setOffenId(null); }}><Mail className="h-4 w-4" /> Ungelesen</Knopf>
              <Knopf art="gefahr" onClick={() => { if (bestaetigen('Diese E-Mail aus dem Portal löschen? (Im Postfach beim Anbieter bleibt sie erhalten.)')) { entfernen('posteingang', mail.id, `E-Mail gelöscht: ${mail.betreff}`); setOffenId(null); } }}><Trash2 className="h-4 w-4" /> Löschen</Knopf>
            </div>
          ) : (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <p className="mb-2 text-sm text-slate-700">Antwort an <strong>{mail.vonAdresse}</strong> – Betreff „{/^(aw|re):/i.test(mail.betreff) ? mail.betreff : `AW: ${mail.betreff}`}“</p>
              <Textbereich aria-label="Antwort" rows={10} value={antwort} onChange={(e) => setAntwort(e.target.value)} autoFocus />
              <div className="mt-2 flex flex-wrap gap-2">
                <Knopf art="primaer" onClick={() => senden(mail, antwort + zitat(mail))}><Reply className="h-4 w-4" /> Senden</Knopf>
                <Knopf onClick={() => setAntwort(null)}>Abbrechen</Knopf>
              </div>
              <p className="mt-2 text-xs text-slate-500">Die ursprüngliche Nachricht wird zitiert angehängt{d.verein.emailEinstellungen?.signatur ? ', dazu die Signatur aus „E-Mail & Rundschreiben“' : ''}.</p>
            </div>
          )}
        </Karte>
      </div>
    );
  }

  return (
    <div>
      {kopf}
      {fehler}
      <Reiter<Filter> aktiv={filter} onChange={setFilter} werte={[
        { id: 'offen', text: 'Offen', zahl: zahl.offen }, { id: 'ungelesen', text: 'Ungelesen', zahl: zahl.ungelesen },
        { id: 'alle', text: 'Alle', zahl: zahl.alle }, { id: 'erledigt', text: 'Erledigt', zahl: zahl.erledigt },
      ]} />
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <Eingabe aria-label="E-Mails durchsuchen" placeholder="Absender, Betreff oder Text suchen" className="pl-9" value={suche} onChange={(e) => setSuche(e.target.value)} />
      </div>
      {!liste.length ? (
        alle.length
          ? <Leer titel="Keine E-Mails in dieser Ansicht" text={filter === 'offen' ? 'Alles erledigt 🎉' : undefined} />
          : <Leer titel="Noch keine E-Mails" text={CLOUD ? 'Sobald das Vereinspostfach eingerichtet ist (Hilfe → „Postfach“), erscheinen neue E-Mails hier – alle 10 Minuten.' : undefined} />
      ) : (
        <Karte innen={false}>
          <ul className="divide-y divide-slate-100">
            {liste.map((m) => (
              <li key={m.id}>
                <button onClick={() => oeffnen(m)} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-slate-50">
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
                  {m.beantwortet ? <Marke ton="gruen">beantwortet</Marke> : m.erledigt ? <Marke ton="gruen">erledigt</Marke> : null}
                </button>
              </li>
            ))}
          </ul>
        </Karte>
      )}
    </div>
  );
}

/** Anzahl ungelesener E-Mails (für Menü und Schnellleiste) */
export const ungelesenePost = (d: { posteingang: PosteingangMail[] }) => d.posteingang.filter((m) => !m.gelesen).length;
