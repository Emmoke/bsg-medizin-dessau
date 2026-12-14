// System & Auswertung: Dashboard mit Statistiken, Benutzer & Rollen, Rechte-Matrix, Anträge/Anfragen, Datensicherung, Protokoll.
import { useState } from 'react';
import { Users, Inbox, Newspaper, Eye, Plus, Pencil, Check, X, Mail, Upload, RotateCcw, DatabaseBackup, KeyRound, Trophy, ClipboardList, Lock, Search, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import { hatRecht } from '../daten/rechte';
import { Link } from '../router';
import { aktualisieren, aufBeispielZuruecksetzen, entfernen, ersetzeAlles, hinzufuegen, jetztIso, lesen, neueId, sicherungAnlegen, sicherungen, speichereEintrag, speicherGroesse, vereinAendern } from '../daten/speicher';
import { entschluesseln, istVerschluesselt, sicherungsPasswortOk, verschluesseln } from '../daten/verschluesselung';
import { ALLE_RECHTE, FESTE_RECHTE, RECHTE, STANDARD_RECHTE, alleRollen, artVon, neueRollenId, rollenName, vorschlaegeFuer, type EigeneRolle, type Grundrolle, type Recht, type Rolle, type RollenArt } from '../daten/rechte';
import { passwortHash } from '../daten/sha256';
import { CLOUD } from '../daten/modus';
import { fehlerText, kontoAnlegen } from '../daten/firebase';
import { passwortLinkSenden, zweiFaktorZuruecksetzen } from '../daten/anmeldung';
import { alsDatum, alterAm, bilanz, datumKurz, ibanMaskieren, uhrzeit } from '../daten/auswertung';
import type { Antrag, Benutzer, Datenbestand } from '../daten/typen';
import { Auswahl, Dialog, Eingabe, Feld, Kachel, Karte, Knopf, Kopf, Leer, Marke, Reiter, Schalter, bestaetigen, hinweis } from '../ui/bausteine';
import type { SeitenProps } from './Portal';

// ---------------- Dashboard ----------------
function Balken({ werte }: { werte: [string, number][] }) {
  const max = Math.max(1, ...werte.map(([, w]) => w));
  return (
    <div className="flex h-40 items-end gap-[3px]" role="img" aria-label="Seitenaufrufe der letzten 30 Tage">
      {werte.map(([t, w]) => (
        <div key={t} className="group relative flex-1">
          <div className="rounded-t bg-primaer/80 transition group-hover:bg-primaer" style={{ height: `${(w / max) * 150}px` }} />
          <span className="pointer-events-none absolute -top-7 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded bg-slate-900 px-1.5 py-0.5 text-[10px] text-white group-hover:block">{datumKurz(t).slice(4, 10)}: {w}</span>
        </div>
      ))}
    </div>
  );
}

export function Dashboard({ d }: SeitenProps) {
  const jetzt = new Date();
  const tage = Array.from({ length: 30 }, (_, i) => { const t = new Date(jetzt); t.setDate(t.getDate() - 29 + i); return t.toISOString().slice(0, 10); });
  const aufrufe: [string, number][] = tage.map((t) => [t, d.aufrufe[t] ?? 0]);
  const summe = aufrufe.reduce((s, [, w]) => s + w, 0);
  const aktiv = d.mitglieder.filter((m) => m.status !== 'ausgetreten');
  const neueAntraege = d.antraege.filter((a) => a.status === 'neu');
  const neueAnfragen = d.anfragen.filter((a) => a.status === 'neu');
  const news30 = d.news.filter((n) => n.status === 'veroeffentlicht' && (jetzt.getTime() - alsDatum(n.datum).getTime()) < 30 * 864e5).length;
  const ohneErgebnis = d.spiele.filter((s) => s.status === 'geplant' && alsDatum(s.datum) < new Date(jetzt.getTime() - 3 * 3600e3));
  const entwuerfe = d.news.filter((n) => n.status === 'entwurf');
  const abteilungen = [...new Set(aktiv.map((m) => m.abteilung.replace('Fußball – ', '')))].map((a) => [a, aktiv.filter((m) => m.abteilung.replace('Fußball – ', '') === a).length] as const).sort((a, b) => b[1] - a[1]);
  const maxAbt = Math.max(1, ...abteilungen.map(([, n]) => n));
  const GRUPPEN: [string, number, number][] = [['bis 6', 0, 6], ['7–14', 7, 14], ['15–18', 15, 18], ['19–26', 19, 26], ['27–40', 27, 40], ['41–60', 41, 60], ['über 60', 61, 200]];
  const altersgruppen = [...GRUPPEN.map(([g, von, bis]) => [g, aktiv.filter((m) => { if (!m.geburtsdatum) return false; const a = alterAm(m.geburtsdatum, jetzt); return a >= von && a <= bis; }).length] as const), ['unbekannt', aktiv.filter((m) => !m.geburtsdatum).length] as const].filter(([g, n]) => n > 0 || g !== 'unbekannt');
  const maxAlter = Math.max(1, ...altersgruppen.map(([, n]) => n));
  const aufgaben = [
    ...neueAntraege.map((a) => ({ text: `Mitgliedsantrag von ${a.vorname} ${a.nachname} prüfen`, zu: '/admin/formulare' })),
    ...neueAnfragen.map((a) => ({ text: `Anfrage beantworten: ${a.betreff}`, zu: '/admin/formulare' })),
    ...ohneErgebnis.map((s) => ({ text: `Ergebnis fehlt: ${d.mannschaften.find((m) => m.id === s.mannschaftId)?.kurz} gegen ${s.gegner} (${datumKurz(s.datum)})`, zu: '/admin/spiele' })),
    ...entwuerfe.map((n) => ({ text: `Entwurf fertigstellen: ${n.titel}`, zu: '/admin/news' })),
  ];
  return (
    <>
      <Kopf titel="Dashboard" beschreibung={`Statistiken und Aufgaben für ${d.verein.name}`} aktionen={<Link to="/" target="_blank" className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-[15px] font-medium">Webseite ansehen</Link>} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kachel titel="Mitglieder" wert={aktiv.length} icon={<Users className="h-4 w-4" />} unter={`${d.mannschaften.length} Mannschaften · ${d.spieler.filter((p) => p.aktiv).length} Spieler`} />
        <Kachel titel="Offene Anträge & Anfragen" wert={neueAntraege.length + neueAnfragen.length} icon={<Inbox className="h-4 w-4" />} ton={neueAntraege.length + neueAnfragen.length ? 'rot' : 'grau'} />
        <Kachel titel="News (30 Tage)" wert={news30} icon={<Newspaper className="h-4 w-4" />} ton="gruen" unter={`${entwuerfe.length} Entwürfe`} />
        <Kachel titel="Seitenaufrufe (30 Tage)" wert={summe.toLocaleString('de-DE')} icon={<Eye className="h-4 w-4" />} ton="lila" unter={`Ø ${Math.round(summe / 30)} pro Tag · anonym gezählt`} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Karte titel="Besucher der Webseite"><Balken werte={aufrufe} /><p className="mt-2 text-xs text-slate-500">Im lokalen Modus nur Aufrufe aus diesem Browser. Mit Server-Anbindung werden alle Besucher gezählt – ohne Cookies.</p></Karte>
        <Karte titel={`Aufgaben (${aufgaben.length})`}>
          {aufgaben.length ? <ul className="space-y-2">{aufgaben.slice(0, 8).map((a, i) => <li key={i}><Link to={a.zu} className="flex items-start gap-2 rounded-lg p-2 text-sm hover:bg-slate-50"><ClipboardList className="mt-0.5 h-4 w-4 shrink-0 text-primaer" />{a.text}</Link></li>)}</ul> : <p className="text-sm text-slate-500">Alles erledigt 🎉</p>}
        </Karte>
        <Karte titel="Mitglieder nach Abteilung">
          <ul className="space-y-2">{abteilungen.map(([a, n]) => <li key={a} className="flex items-center gap-3 text-sm"><span className="w-40 truncate">{a}</span><div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-primaer" style={{ width: `${(n / maxAbt) * 100}%` }} /></div><span className="zahlen w-8 text-right font-semibold">{n}</span></li>)}</ul>
        </Karte>
        <Karte titel="Mitglieder nach Altersgruppe" aktionen={<span className="text-xs text-slate-400">Gruppen wie LSB-Bestandserhebung</span>}>
          <ul className="space-y-2">{altersgruppen.map(([g, n]) => <li key={g} className="flex items-center gap-3 text-sm"><span className="w-24">{g}</span><div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-akzent" style={{ width: `${(n / maxAlter) * 100}%` }} /></div><span className="zahlen w-8 text-right font-semibold">{n}</span></li>)}</ul>
          <p className="mt-3 text-xs text-slate-500">Eintritte {jetzt.getFullYear()}: <b>{aktiv.filter((m) => m.eintritt.startsWith(String(jetzt.getFullYear()))).length}</b> · Fanshop offen: <b>{d.bestellungen.filter((b) => b.status === 'neu').length}</b> · offene Registrierungen: <b>{d.benutzer.filter((x) => !x.aktiv && x.registriertAm && !x.letzteAnmeldung).length}</b></p>
        </Karte>
        <Karte titel={`Bilanz Saison ${d.verein.saison}`}>
          <ul className="divide-y divide-slate-100">{d.mannschaften.map((m) => ({ m, b: bilanz(d.spiele.filter((s) => s.mannschaftId === m.id && s.saison === d.verein.saison)) })).filter((x) => x.b.spiele).map(({ m, b }) => (
            <li key={m.id} className="flex items-center justify-between py-2 text-sm"><span className="flex items-center gap-2"><Trophy className="h-4 w-4 text-akzent" />{m.name}</span><span className="zahlen"><b className="text-emerald-600">{b.s}</b>-<b className="text-amber-500">{b.u}</b>-<b className="text-rose-600">{b.n}</b> · {b.tore}:{b.gegentore}</span></li>
          ))}</ul>
        </Karte>
        <Karte titel="Letzte Aktivitäten" className="xl:col-span-2" aktionen={<Link to="/admin/protokoll" className="text-sm text-primaer">Protokoll</Link>}>
          {d.protokoll.length ? <ul className="space-y-1.5 text-sm">{d.protokoll.slice(0, 8).map((p) => <li key={p.id} className="flex gap-3"><span className="zahlen w-32 shrink-0 text-slate-400">{datumKurz(p.zeit).slice(4)} {uhrzeit(p.zeit)}</span><span className="w-36 shrink-0 truncate font-medium">{p.wer}</span><span className="text-slate-600">{p.aktion}</span></li>)}</ul> : <p className="text-sm text-slate-500">Noch keine Aktivitäten.</p>}
        </Karte>
      </div>
    </>
  );
}

// ---------------- Benutzer & Rollen ----------------
/** Startpasswort nach der Passwortrichtlinie: 14 Zeichen mit Groß-, Kleinbuchstaben und Zahlen */
function zufallsPasswort(): string {
  const klein = 'abcdefghjkmnpqrstuvwxyz', gross = 'ABCDEFGHJKLMNPQRSTUVWXYZ', zahl = '23456789', alle = klein + gross + zahl;
  const vorrat = [gross, klein, zahl];
  const zeichen = Array.from(crypto.getRandomValues(new Uint32Array(14)), (x, i) => { const z = vorrat[i] ?? alle; return z[x % z.length]; });
  // mischen, damit die festen Zeichenklassen nicht immer vorne stehen
  for (let i = zeichen.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [zeichen[i], zeichen[j]] = [zeichen[j], zeichen[i]]; }
  const pw = zeichen.join('');
  return /(.)\1\1/.test(pw) ? zufallsPasswort() : pw;
}

export function BenutzerVerwaltung({ d, b }: SeitenProps) {
  const [offen, setOffen] = useState<(Benutzer & { neuesPasswort?: string }) | null>(null);
  const [rolle, setRolle] = useState<'alle' | Rolle>('alle');
  const liste = d.benutzer.filter((x) => rolle === 'alle' || x.rolle === rolle).sort((x, y) => x.nachname.localeCompare(y.nachname));
  const [laeuft, setLaeuft] = useState(false);
  const speichern = async () => {
    if (!offen) return;
    const email = offen.email.trim().toLowerCase();
    if (!offen.vorname.trim() || !/^\S+@\S+\.\S+$/.test(email)) return hinweis('Name und gültige E-Mail angeben', 'fehler');
    if (d.benutzer.some((x) => x.email.toLowerCase() === email && x.id !== offen.id)) return hinweis('E-Mail wird schon verwendet', 'fehler');
    const neu = !d.benutzer.some((x) => x.id === offen.id);
    if (neu && !offen.neuesPasswort) return hinweis('Für neue Benutzer ein Startpasswort erzeugen', 'fehler');
    if (offen.id === b.id && offen.rolle !== 'admin' && b.rolle === 'admin' && !d.benutzer.some((x) => x.id !== b.id && x.rolle === 'admin' && x.aktiv)) return hinweis('Du bist der einzige Admin – Rolle kann nicht geändert werden', 'fehler');
    const { neuesPasswort, ...rest } = offen;
    const emailGeaendert = !neu && d.benutzer.find((x) => x.id === offen.id)?.email.toLowerCase() !== email;
    if (CLOUD) {
      // Firebase: Konto in Firebase Authentication anlegen – die uid wird zur Benutzer-ID
      if (emailGeaendert) return hinweis('Die Login-E-Mail kann nicht geändert werden. Bitte neuen Benutzer anlegen und den alten löschen.', 'fehler');
      let id = rest.id;
      if (neu) {
        setLaeuft(true);
        try { id = await kontoAnlegen(email, neuesPasswort!); } catch (e) { setLaeuft(false); return hinweis(fehlerText(e), 'fehler'); }
        setLaeuft(false);
      }
      speichereEintrag('benutzer', { ...rest, id, email, passwortHash: '' }, `${neu ? 'Benutzer angelegt' : 'Benutzer geändert'}: ${offen.vorname} ${offen.nachname} (${rollenName(offen.rolle)})`);
      hinweis(neu ? 'Konto angelegt – Startpasswort bitte sicher weitergeben' : 'Benutzer gespeichert');
      setOffen(null);
      return;
    }
    if (emailGeaendert && !neuesPasswort) return hinweis('Bei geänderter E-Mail bitte ein neues Passwort erzeugen', 'fehler');
    speichereEintrag('benutzer', { ...rest, email, passwortHash: neuesPasswort ? passwortHash(email, neuesPasswort) : rest.passwortHash }, `${neu ? 'Benutzer angelegt' : 'Benutzer geändert'}: ${offen.vorname} ${offen.nachname} (${rollenName(offen.rolle)})`);
    hinweis('Benutzer gespeichert');
    setOffen(null);
  };
  return (
    <>
      <Kopf titel="Benutzer & Rollen" beschreibung="Zugänge für Vorstand, Trainer, Redakteure und Mitglieder. Passwörter werden nur verschlüsselt gespeichert."
        aktionen={<><Schalter an={!!d.verein.registrierungAktiv} onChange={(an) => vereinAendern({ registrierungAktiv: an }, `Selbstregistrierung ${an ? 'eingeschaltet' : 'ausgeschaltet'}`)} label="Selbstregistrierung erlauben" /><Knopf art="primaer" onClick={() => setOffen({ id: neueId('u'), vorname: '', nachname: '', email: '', rolle: 'mitglied', mannschaftIds: [], passwortHash: '', aktiv: true, neuesPasswort: zufallsPasswort() })}><Plus className="h-4 w-4" />Benutzer</Knopf></>} />
      <Reiter aktiv={rolle} onChange={setRolle} werte={[{ id: 'alle', text: 'Alle', zahl: d.benutzer.length }, ...alleRollen(d.verein.rollen).filter((r) => !r.eigen || d.benutzer.some((x) => x.rolle === r.id)).map((r) => ({ id: r.id, text: r.name, zahl: d.benutzer.filter((x) => x.rolle === r.id).length }))]} />
      <Karte innen={false}>
        <ul className="divide-y divide-slate-100">{liste.map((x) => (
          <li key={x.id} className={`flex flex-wrap items-center gap-4 px-5 py-3 ${x.aktiv ? '' : 'opacity-50'}`}>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primaer/10 font-bold text-primaer">{x.vorname[0]}{x.nachname[0]}</span>
            <div className="min-w-0 flex-1"><p className="font-semibold">{x.vorname} {x.nachname}{x.id === b.id && <span className="ml-2 text-xs text-slate-400">(du)</span>}</p><p className="text-xs text-slate-500">{x.email} · zuletzt {x.letzteAnmeldung ? `${datumKurz(x.letzteAnmeldung)} ${uhrzeit(x.letzteAnmeldung)}` : 'nie'}</p></div>
            <span className="flex flex-wrap gap-1">{x.mannschaftIds.map((m) => <Marke key={m}>{d.mannschaften.find((y) => y.id === m)?.kurz ?? m}</Marke>)}</span>
            <Marke ton={ROLLEN_TON[artVon(x.rolle, d.verein.rollen)]}>{rollenName(x.rolle, d.verein.rollen)}</Marke>
            {!x.aktiv && (x.registriertAm && !x.letzteAnmeldung
              ? <><Marke ton="gelb">Registrierung {datumKurz(x.registriertAm).slice(4)}</Marke><Knopf klein art="primaer" onClick={() => { aktualisieren('benutzer', x.id, { aktiv: true }, `Registrierung freigeschaltet: ${x.vorname} ${x.nachname}`); hinweis('Freigeschaltet – die Person kann sich jetzt anmelden'); }}><Check className="h-4 w-4" />Freischalten</Knopf></>
              : <Marke>gesperrt</Marke>)}
            <button onClick={() => setOffen({ ...x })} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-primaer" aria-label="Bearbeiten"><Pencil className="h-4 w-4" /></button>
          </li>
        ))}</ul>
      </Karte>
      {offen && (
        <Dialog offen titel={offen.vorname ? `${offen.vorname} ${offen.nachname}` : 'Neuer Benutzer'} onClose={() => setOffen(null)}
          fuss={<>{d.benutzer.some((x) => x.id === offen.id) && offen.id !== b.id && <Knopf art="gefahr" className="mr-auto" onClick={() => { if (bestaetigen('Benutzer löschen? (Alternativ: sperren)')) { entfernen('benutzer', offen.id, `Benutzer gelöscht: ${offen.email}`); setOffen(null); } }}>Löschen</Knopf>}
            <Knopf onClick={() => setOffen(null)}>Abbrechen</Knopf><Knopf art="primaer" onClick={speichern} laedt={laeuft}>Speichern</Knopf></>}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Feld label="Vorname"><Eingabe value={offen.vorname} onChange={(e) => setOffen({ ...offen, vorname: e.target.value })} /></Feld>
            <Feld label="Nachname"><Eingabe value={offen.nachname} onChange={(e) => setOffen({ ...offen, nachname: e.target.value })} /></Feld>
            <Feld label="E-Mail (Login)" className="sm:col-span-2"><Eingabe type="email" value={offen.email} onChange={(e) => setOffen({ ...offen, email: e.target.value })} /></Feld>
            <Feld label="Rolle"><RollenAuswahl wert={offen.rolle} eigene={d.verein.rollen} onChange={(r) => setOffen({ ...offen, rolle: r })} /></Feld>
            <Feld label="Verknüpfter Spieler (für Zusagen)"><Auswahl value={offen.spielerId ?? ''} onChange={(e) => setOffen({ ...offen, spielerId: e.target.value || undefined })} optionen={[{ wert: '', text: '– keiner –' }, ...d.spieler.filter((p) => !offen.mannschaftIds.length || offen.mannschaftIds.includes(p.mannschaftId)).map((p) => ({ wert: p.id, text: `${p.vorname} ${p.nachname} (${d.mannschaften.find((m) => m.id === p.mannschaftId)?.kurz})` }))]} /></Feld>
            <p className="-mt-2 text-xs text-slate-500 sm:col-span-2">{alleRollen(d.verein.rollen).find((r) => r.id === offen.rolle)?.beschreibung}{hatRecht(b, 'rechte.verwalten', d) && <> · <Link to="/admin/rechte" className="text-primaer underline">Rollen verwalten</Link></>}</p>
            <div className="sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-slate-700">Mannschaften {artVon(offen.rolle, d.verein.rollen) === 'trainer' ? '(darf diese als Trainer bearbeiten)' : '(Zugehörigkeit)'}</span>
              <div className="flex flex-wrap gap-2">{d.mannschaften.map((m) => (
                <label key={m.id} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-sm ring-1 ${offen.mannschaftIds.includes(m.id) ? 'bg-primaer/10 text-primaer ring-primaer/40' : 'ring-slate-200'}`}>
                  <input type="checkbox" checked={offen.mannschaftIds.includes(m.id)} onChange={(e) => setOffen({ ...offen, mannschaftIds: e.target.checked ? [...offen.mannschaftIds, m.id] : offen.mannschaftIds.filter((x) => x !== m.id) })} />{m.name}
                </label>
              ))}</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2">
              <p className="flex items-center gap-2 text-sm font-medium"><KeyRound className="h-4 w-4" />Passwort</p>
              {offen.neuesPasswort ? <p className="mt-1 text-sm">Neues Passwort: <code className="rounded bg-white px-2 py-0.5 font-bold">{offen.neuesPasswort}</code> – bitte sicher weitergeben, es wird nach dem Speichern nicht mehr angezeigt.</p>
                : CLOUD ? <Knopf klein className="mt-2" onClick={async () => { const f = await passwortLinkSenden(offen.email); hinweis(f ?? `Link zum Zurücksetzen an ${offen.email} geschickt`, f ? 'fehler' : 'ok'); }}>Link zum Zurücksetzen per E-Mail senden</Knopf>
                : <Knopf klein className="mt-2" onClick={() => setOffen({ ...offen, neuesPasswort: zufallsPasswort() })}>Passwort zurücksetzen</Knopf>}
              {(offen.zweiFaktorEingerichtet || (offen.notfallcodes?.length ?? 0) > 0) && offen.id !== b.id && <Knopf art="gefahr" klein className="mt-2" onClick={async () => {
                if (!bestaetigen(`Zwei-Faktor-Anmeldung von ${offen.vorname} ${offen.nachname} zurücksetzen? Die Person muss sie danach neu einrichten.`)) return;
                const f = await zweiFaktorZuruecksetzen(offen, b);
                if (f) return hinweis(f, 'fehler');
                setOffen({ ...offen, zweiFaktorEingerichtet: false, notfallcodes: [], notfallVersuche: 0, emailCode: undefined });
                hinweis('Zurückgesetzt und protokolliert. Die Person richtet die Anmeldung neu ein.');
              }}>Zwei-Faktor zurücksetzen</Knopf>}
            </div>
            <Schalter an={offen.aktiv} onChange={(v) => setOffen({ ...offen, aktiv: v })} label="Zugang aktiv" beschreibung="Aus = Login gesperrt" />
          </div>
        </Dialog>
      )}
    </>
  );
}

// ---------------- Rechte ----------------
const ROLLEN_TON: Record<Grundrolle, 'rot' | 'lila' | 'gruen' | 'blau' | 'gelb' | 'grau'> = { admin: 'rot', vorstand: 'lila', buchhaltung: 'gruen', trainer: 'blau', redakteur: 'gelb', mitglied: 'grau' };
const ARTEN: { id: RollenArt; text: string; hilfe: string }[] = [
  { id: 'vorstand', text: 'wie Vorstand', hilfe: 'sieht Vorstands- und Trainer-Dokumente, Zwei-Faktor empfohlen' },
  { id: 'trainer', text: 'wie Trainer', hilfe: 'bearbeitet die zugeordneten Mannschaften, sieht Trainer-Dokumente' },
  { id: 'redakteur', text: 'wie Redakteur', hilfe: 'Inhalte der Webseite' },
  { id: 'mitglied', text: 'wie Mitglied', hilfe: 'nur die angekreuzten Rechte' },
];

/** Rechte nach Bereichen – damit die Liste je Rolle übersichtlich bleibt */
const RECHTE_GRUPPEN: { titel: string; rechte: Recht[] }[] = [
  { titel: 'Bereiche öffnen', rechte: ['intern.zugang', 'trainer.zugang', 'admin.zugang'] },
  { titel: 'Verein & Mitglieder', rechte: ['verein.verwalten', 'mitglieder.verwalten', 'formulare.verwalten', 'dokumente.verwalten', 'aufgaben.verwalten', 'vertraege.verwalten'] },
  { titel: 'Finanzen & Fanshop', rechte: ['finanzen.verwalten', 'shop.verwalten'] },
  { titel: 'Kommunikation', rechte: ['mitteilungen.senden', 'email.senden'] },
  { titel: 'Sport', rechte: ['mannschaften.verwalten', 'spiele.verwalten'] },
  { titel: 'Webseite & Werbung', rechte: ['news.verwalten', 'termine.verwalten', 'medien.verwalten', 'sponsoren.verwalten', 'werbung.erstellen'] },
  { titel: 'System', rechte: ['statistik.sehen', 'assistent.nutzen', 'benutzer.verwalten', 'rechte.verwalten', 'sicherung.verwalten'] },
];

/** Rollenfeld: Grundrollen und eigene Rollen getrennt */
function RollenAuswahl({ wert, eigene, onChange }: { wert: Rolle; eigene?: Record<string, EigeneRolle>; onChange: (r: Rolle) => void }) {
  const alle = alleRollen(eigene);
  const unbekannt = !alle.some((r) => r.id === wert);
  return (
    <select value={wert} onChange={(e) => onChange(e.target.value)} aria-label="Rolle"
      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-8 text-sm focus:border-primaer focus:outline-none focus:ring-2 focus:ring-primaer/30">
      <optgroup label="Grundrollen">{alle.filter((r) => !r.eigen).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</optgroup>
      {alle.some((r) => r.eigen) && <optgroup label="Eigene Rollen">{alle.filter((r) => r.eigen).map((r) => <option key={r.id} value={r.id}>{r.name}{r.bereich ? ` (${r.bereich})` : ''}</option>)}</optgroup>}
      {unbekannt && <option value={wert}>{wert} (gelöscht – bitte neu wählen)</option>}
    </select>
  );
}

export function RechteVerwaltung({ d }: SeitenProps) {
  const [r, setR] = useState(d.verein.rechte);
  const [rollen, setRollen] = useState<Record<string, EigeneRolle>>(d.verein.rollen ?? {});
  const [suche, setSuche] = useState('');
  const [offenId, setOffenId] = useState<string | null>(null);
  const [ansicht, setAnsicht] = useState<'rolle' | 'tabelle'>('rolle');
  const [auswahl, setAuswahl] = useState<string>('vorstand');
  const geaendert = JSON.stringify(r) !== JSON.stringify(d.verein.rechte) || JSON.stringify(rollen) !== JSON.stringify(d.verein.rollen ?? {});
  const spalten = alleRollen(rollen);
  const eigene = spalten.filter((x) => x.eigen);
  const umschalten = (rolle: Rolle, recht: Recht) => setR({ ...r, [rolle]: (r[rolle] ?? []).includes(recht) ? r[rolle].filter((x) => x !== recht) : [...(r[rolle] ?? []), recht] });
  const benutzt = (id: string) => d.benutzer.filter((x) => x.rolle === id).length;
  const vorschlaege = vorschlaegeFuer(suche, spalten.map((x) => x.name));
  const genau = vorschlaege.find((v) => v.name.toLowerCase() === suche.trim().toLowerCase());

  const anlegen = (v: { name: string; art: RollenArt; beschreibung?: string; bereich?: string; rechte?: Recht[] }) => {
    const name = v.name.trim().slice(0, 60);
    if (name.length < 2) return hinweis('Bitte einen Namen für die Rolle eingeben', 'fehler');
    if (spalten.some((x) => x.name.toLowerCase() === name.toLowerCase())) return hinweis(`„${name}“ gibt es schon`, 'fehler');
    const id = neueRollenId(name, Object.keys(rollen));
    const pos = Math.max(0, ...Object.values(rollen).map((x) => x.pos ?? 0)) + 1;
    const def: EigeneRolle = { name, art: v.art, pos };
    if (v.beschreibung) def.beschreibung = v.beschreibung.slice(0, 160);
    if (v.bereich) def.bereich = v.bereich;
    setRollen({ ...rollen, [id]: def });
    // Rechte aus dem Vorschlag, sonst nur der Mitgliederbereich
    setR({ ...r, [id]: [...new Set(v.rechte ?? ['intern.zugang'])] as Recht[] });
    setSuche(''); setOffenId(id);
    hinweis(`Rolle „${name}“ angelegt – Rechte prüfen und speichern`);
  };
  const aendern = (id: string, teil: Partial<EigeneRolle>) => setRollen({ ...rollen, [id]: { ...rollen[id], ...teil } });
  const loeschen = (id: string) => {
    const n = benutzt(id);
    if (n) return hinweis(`Erst den ${n} Benutzer(n) mit dieser Rolle eine andere Rolle geben`, 'fehler');
    if (!bestaetigen(`Rolle „${rollen[id].name}“ löschen?`)) return;
    const restRollen = { ...rollen }; delete restRollen[id];
    const restRechte = { ...r }; delete restRechte[id];
    setRollen(restRollen); setR(restRechte); setOffenId(null);
  };
  const schieben = (id: string, um: number) => {
    const ids = eigene.map((x) => x.id); const i = ids.indexOf(id), j = i + um;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setRollen(Object.fromEntries(ids.map((k, n) => [k, { ...rollen[k], pos: n + 1 }])));
  };
  const speichern = () => {
    if (Object.values(rollen).some((x) => x.name.trim().length < 2)) return hinweis('Jede Rolle braucht einen Namen', 'fehler');
    vereinAendern({ rechte: r, rollen: Object.fromEntries(Object.entries(rollen).map(([id, x]) => [id, { ...x, name: x.name.trim() }])) }, 'Rollen und Rechte geändert');
    hinweis('Rollen und Rechte gespeichert');
  };

  return (
    <>
      <Kopf titel="Rechteverwaltung" beschreibung="Eigene Rollen anlegen (z. B. Kassenwart, Jugendwart) und festlegen, was jede Rolle darf. Trainer bearbeiten zusätzlich nur ihre eigenen Mannschaften."
        aktionen={<><Knopf onClick={() => { if (bestaetigen('Rechte der Grundrollen auf Standard zurücksetzen? Eigene Rollen bleiben erhalten.')) setR({ ...r, ...STANDARD_RECHTE }); }}><RotateCcw className="h-4 w-4" />Standard</Knopf><Knopf art="primaer" disabled={!geaendert} onClick={speichern}>Speichern</Knopf></>} />

      <Karte>
        <p className="mb-2 font-semibold">Neue Rolle anlegen</p>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Eingabe value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Suchen oder eigenen Namen eintippen, z. B. Kassenwart, Jugend, Presse …" className="pl-9" aria-label="Rolle suchen"
            onKeyDown={(e) => { if (e.key === 'Enter' && suche.trim()) { e.preventDefault(); anlegen(genau ?? { name: suche, art: 'mitglied' }); } }} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2" aria-label="Vorschläge">
          {suche.trim() && !genau && (
            <button type="button" onClick={() => anlegen({ name: suche, art: 'mitglied' })} className="inline-flex items-center gap-1.5 rounded-full bg-primaer px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"><Plus className="h-4 w-4" />„{suche.trim()}“ als neue Rolle</button>
          )}
          {vorschlaege.slice(0, suche.trim() ? 12 : 40).map((v) => (
            <button key={v.name} type="button" onClick={() => anlegen(v)} title={`${v.beschreibung} · ${v.rechte.length} Rechte`}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm ring-1 ring-slate-200 hover:bg-primaer/5 hover:ring-primaer/40">
              <Plus className="h-3.5 w-3.5 text-primaer" />{v.name}<span className="text-[11px] text-slate-400">{v.bereich}</span>
            </button>
          ))}
          {!vorschlaege.length && !suche.trim() && <p className="text-sm text-slate-500">Alle Vorschläge sind schon angelegt – eigenen Namen eintippen und Enter drücken.</p>}
        </div>
        <p className="mt-2 text-xs text-slate-500">Antippen übernimmt Name, Beschreibung und passende Rechte – alles lässt sich danach ändern. Eigene Rollen werden nie automatisch Administrator.</p>
      </Karte>

      {eigene.length > 0 && (
        <Karte innen={false}>
          <p className="px-5 pt-4 font-semibold">Eigene Rollen ({eigene.length})</p>
          <ul className="divide-y divide-slate-100">{eigene.map((x, i) => {
            const n = benutzt(x.id), def = rollen[x.id];
            return (
              <li key={x.id} className="px-5 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <Marke ton={ROLLEN_TON[x.art]}>{ARTEN.find((a) => a.id === x.art)?.text}</Marke>
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOffenId(offenId === x.id ? null : x.id)}>
                    <span className="font-medium">{x.name}</span>{x.bereich && <span className="ml-2 text-xs text-slate-400">{x.bereich}</span>}
                    <span className="block truncate text-xs text-slate-500">{def.beschreibung || 'ohne Beschreibung'} · {(r[x.id] ?? []).length} Rechte · {n} Benutzer</span>
                  </button>
                  <button type="button" onClick={() => schieben(x.id, -1)} disabled={i === 0} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 disabled:opacity-30" aria-label="Nach oben"><ArrowUp className="h-4 w-4" /></button>
                  <button type="button" onClick={() => schieben(x.id, 1)} disabled={i === eigene.length - 1} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 disabled:opacity-30" aria-label="Nach unten"><ArrowDown className="h-4 w-4" /></button>
                  <button type="button" onClick={() => setOffenId(offenId === x.id ? null : x.id)} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-primaer" aria-label={`${x.name} bearbeiten`}><Pencil className="h-4 w-4" /></button>
                  <button type="button" onClick={() => loeschen(x.id)} className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={`${x.name} löschen`} title={n ? 'Wird noch benutzt' : 'Löschen'}><Trash2 className="h-4 w-4" /></button>
                </div>
                {offenId === x.id && (
                  <div className="mt-3 grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2">
                    <Feld label="Name"><Eingabe value={def.name} maxLength={60} onChange={(e) => aendern(x.id, { name: e.target.value })} /></Feld>
                    <Feld label="Bereich (zum Ordnen)"><Eingabe value={def.bereich ?? ''} maxLength={30} list="rollen-bereiche" onChange={(e) => aendern(x.id, { bereich: e.target.value })} placeholder="z. B. Vorstand, Sport, Organisation" /></Feld>
                    <Feld label="Beschreibung (erscheint beim Benutzer unter „Rolle“)" className="sm:col-span-2"><Eingabe value={def.beschreibung ?? ''} maxLength={160} onChange={(e) => aendern(x.id, { beschreibung: e.target.value })} /></Feld>
                    <Feld label="Verhält sich" className="sm:col-span-2">
                      <Auswahl value={def.art} onChange={(e) => aendern(x.id, { art: e.target.value as RollenArt })} optionen={ARTEN.map((a) => ({ wert: a.id, text: `${a.text} – ${a.hilfe}` }))} />
                    </Feld>
                  </div>
                )}
              </li>
            );
          })}</ul>
          <datalist id="rollen-bereiche">{['Vorstand', 'Kontrolle', 'Beauftragte', 'Sport', 'Organisation', 'Mitglieder'].map((x) => <option key={x} value={x} />)}</datalist>
        </Karte>
      )}

      {/* Rechte: erst eine Rolle wählen, dann nur ihre Rechte nach Bereichen – die große Tabelle nur auf Wunsch */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">Rechte festlegen</p>
        <Reiter aktiv={ansicht} onChange={setAnsicht} werte={[{ id: 'rolle', text: 'Je Rolle' }, { id: 'tabelle', text: 'Alle als Tabelle' }]} />
      </div>
      {ansicht === 'rolle' ? (() => {
        const rolle = spalten.find((x) => x.id === auswahl) ?? spalten[0];
        const fest = (recht: Recht) => !!FESTE_RECHTE[rolle.id as Grundrolle]?.includes(recht);
        const hat = (recht: Recht) => fest(recht) || (r[rolle.id] ?? []).includes(recht);
        const setzeAlle = (liste: Recht[], an: boolean) => setR({ ...r, [rolle.id]: an ? [...new Set([...(r[rolle.id] ?? []), ...liste])] : (r[rolle.id] ?? []).filter((x) => !liste.includes(x)) });
        return (
          <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
            <Karte innen={false}>
              <ul className="max-h-[32rem] overflow-y-auto p-2" aria-label="Rollen">
                {[['Grundrollen', spalten.filter((x) => !x.eigen)], ['Eigene Rollen', spalten.filter((x) => x.eigen)]].map(([titel, liste]) => (liste as typeof spalten).length > 0 && (
                  <li key={titel as string}>
                    <p className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{titel as string}</p>
                    <ul>{(liste as typeof spalten).map((x) => (
                      <li key={x.id}><button type="button" onClick={() => setAuswahl(x.id)} aria-current={x.id === rolle.id}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm ${x.id === rolle.id ? 'bg-primaer text-white' : 'hover:bg-slate-100'}`}>
                        <span className="truncate">{x.name}</span>
                        <span className={`shrink-0 text-xs ${x.id === rolle.id ? 'text-white/80' : 'text-slate-400'}`}>{x.id === 'admin' ? 'alle' : (r[x.id] ?? []).length}</span>
                      </button></li>
                    ))}</ul>
                  </li>
                ))}
              </ul>
            </Karte>
            <Karte>
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div><p className="text-lg font-bold">{rolle.name}</p><p className="text-sm text-slate-500">{rolle.beschreibung}</p></div>
                {rolle.id !== 'admin' && <div className="flex flex-wrap gap-2">
                  <Knopf klein onClick={() => setzeAlle(ALLE_RECHTE.filter((x) => !['benutzer.verwalten', 'rechte.verwalten', 'sicherung.verwalten'].includes(x)), true)}>Alles außer System</Knopf>
                  <Knopf klein onClick={() => setR({ ...r, [rolle.id]: ['intern.zugang'] })}>Nur Mitgliederbereich</Knopf>
                </div>}
              </div>
              {rolle.id === 'admin' ? <p className="text-sm text-slate-600">Der Administrator darf immer alles. Das lässt sich nicht einschränken, damit sich niemand aussperrt.</p> : (
                <div className="grid gap-4 md:grid-cols-2">
                  {RECHTE_GRUPPEN.map((g) => (
                    <fieldset key={g.titel} className="rounded-xl border border-slate-200 p-3">
                      <legend className="flex w-full items-center justify-between gap-2 px-1 text-sm font-semibold">
                        <span>{g.titel}</span>
                        <button type="button" className="text-xs font-normal text-primaer hover:underline" onClick={() => setzeAlle(g.rechte, !g.rechte.every(hat))}>{g.rechte.every(hat) ? 'keine' : 'alle'}</button>
                      </legend>
                      <ul className="space-y-1.5">{g.rechte.map((recht) => (
                        <li key={recht}><label className="flex cursor-pointer items-start gap-2 text-sm">
                          <input type="checkbox" className="mt-0.5 h-4 w-4" checked={hat(recht)} disabled={fest(recht)} onChange={() => umschalten(rolle.id, recht)} />
                          <span>{RECHTE[recht]}</span>
                        </label></li>
                      ))}</ul>
                    </fieldset>
                  ))}
                </div>
              )}
            </Karte>
          </div>
        );
      })() : (
      <Karte innen={false}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="sticky left-0 z-10 bg-slate-50 px-4 py-3 text-left">Recht</th>{spalten.map((x) => <th key={x.id} className={`min-w-[5.5rem] px-2 text-center ${x.eigen ? 'text-primaer' : ''}`}>{x.name}</th>)}</tr></thead>
            <tbody>{ALLE_RECHTE.map((recht) => (
              <tr key={recht} className="border-t border-slate-100">
                <td className="sticky left-0 z-10 bg-white px-4 py-2.5"><p className="font-medium">{RECHTE[recht]}</p></td>
                {spalten.map((x) => {
                  const fest = FESTE_RECHTE[x.id as Grundrolle]?.includes(recht);
                  return <td key={x.id} className="text-center"><input type="checkbox" className="h-4 w-4" checked={fest || (r[x.id] ?? []).includes(recht)} disabled={fest} onChange={() => umschalten(x.id, recht)} aria-label={`${RECHTE[recht]} für ${x.name}`} /></td>;
                })}
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Karte>
      )}
    </>
  );
}

// ---------------- Anträge & Anfragen ----------------
export function FormulareVerwaltung({ d, b }: SeitenProps) {
  const [r, setR] = useState<'antraege' | 'anfragen'>('antraege');
  const [antrag, setAntrag] = useState<Antrag | null>(null);
  const [archiv, setArchiv] = useState(false);
  const TON = { neu: 'rot', 'in Bearbeitung': 'gelb', angenommen: 'gruen', abgelehnt: 'grau', beantwortet: 'gruen', archiviert: 'grau' } as const;
  const annehmen = (a: Antrag) => {
    const mitgliedId = neueId('m');
    hinzufuegen('mitglieder', { id: mitgliedId, vorname: a.vorname, nachname: a.nachname, geburtsdatum: a.geburtsdatum, email: a.email, telefon: a.telefon, strasse: a.strasse, plz: a.plz, ort: a.ort,
      eintritt: jetztIso().slice(0, 10), abteilung: a.abteilung, beitragId: a.beitragId, status: 'aktiv', geburtstagZeigen: false, notiz: [a.notiz, a.erziehungsberechtigter && `Erziehungsberechtigt: ${a.erziehungsberechtigter}`, a.fotoFreigabe ? 'Fotofreigabe: ja' : 'Fotofreigabe: nein'].filter(Boolean).join(' · ') });
    aktualisieren('antraege', a.id, { status: 'angenommen' }, `Antrag angenommen, Mitglied angelegt: ${a.vorname} ${a.nachname}`);
    // SEPA-Mandat dem neuen Mitglied zuordnen (nur wer Finanzen darf, sieht und ändert Bankdaten)
    const bank = d.bankdaten.find((x) => x.antragId === a.id);
    if (bank) aktualisieren('bankdaten', bank.id, { mitgliedId });
    hinweis('Mitglied angelegt');
    setAntrag(null);
  };
  const antraege = d.antraege.filter((a) => archiv ? ['angenommen', 'abgelehnt'].includes(a.status) : !['angenommen', 'abgelehnt'].includes(a.status)).sort((x, y) => y.datum.localeCompare(x.datum));
  const anfragen = d.anfragen.filter((a) => archiv ? a.status === 'archiviert' : a.status !== 'archiviert').sort((x, y) => y.datum.localeCompare(x.datum));
  return (
    <>
      <Kopf titel="Anträge & Anfragen" beschreibung="Eingänge aus Online-Mitgliedsantrag und Kontaktformular. Formulareinstellungen unter Verein → Einstellungen."
        aktionen={<Schalter an={archiv} onChange={setArchiv} label="Erledigte zeigen" />} />
      <Reiter aktiv={r} onChange={setR} werte={[{ id: 'antraege', text: 'Mitgliedsanträge', zahl: d.antraege.filter((a) => a.status === 'neu').length }, { id: 'anfragen', text: 'Kontaktanfragen', zahl: d.anfragen.filter((a) => a.status === 'neu').length }]} />
      {r === 'antraege' && (
        <Karte innen={false}>
          {antraege.length ? <ul className="divide-y divide-slate-100">{antraege.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-4 px-5 py-3">
              <div className="min-w-0 flex-1"><p className="font-semibold">{a.vorname} {a.nachname}</p><p className="text-xs text-slate-500">{datumKurz(a.datum)} {uhrzeit(a.datum)} · {a.abteilung} · {d.verein.beitraege.find((x) => x.id === a.beitragId)?.name}</p></div>
              <Marke ton={TON[a.status]}>{a.status}</Marke>
              <Knopf klein onClick={() => setAntrag(a)}>Öffnen</Knopf>
            </li>
          ))}</ul> : <div className="p-5"><Leer titel="Keine Anträge" /></div>}
        </Karte>
      )}
      {r === 'anfragen' && (
        <div className="space-y-3">
          {anfragen.length ? anfragen.map((a) => (
            <Karte key={a.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><p className="font-semibold">{a.betreff}</p><p className="text-xs text-slate-500">{a.name} · {a.email} · an {a.an} · {datumKurz(a.datum)} {uhrzeit(a.datum)}</p></div>
                <Marke ton={TON[a.status]}>{a.status}</Marke>
              </div>
              <p className="mt-3 whitespace-pre-line text-sm text-slate-700">{a.nachricht}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a href={`mailto:${a.email}?subject=${encodeURIComponent('Re: ' + a.betreff)}&body=${encodeURIComponent(`Hallo ${a.name},\n\nvielen Dank für Ihre Nachricht.\n\n\n\nViele Grüße\n${d.verein.name}`)}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primaer px-3 text-sm font-medium text-white"><Mail className="h-4 w-4" />Per E-Mail antworten</a>
                {a.status === 'neu' && <Knopf klein onClick={() => aktualisieren('anfragen', a.id, { status: 'beantwortet' }, `Anfrage beantwortet: ${a.betreff}`)}><Check className="h-4 w-4" />Als beantwortet</Knopf>}
                {a.status !== 'archiviert' && <Knopf klein art="leise" onClick={() => aktualisieren('anfragen', a.id, { status: 'archiviert' })}>Archivieren</Knopf>}
              </div>
            </Karte>
          )) : <Leer titel="Keine Anfragen" />}
        </div>
      )}
      {antrag && (
        <Dialog offen titel={`Antrag: ${antrag.vorname} ${antrag.nachname}`} onClose={() => setAntrag(null)}
          fuss={<>
            {antrag.status !== 'angenommen' && antrag.status !== 'abgelehnt' && <>
              <Knopf art="gefahr" className="mr-auto" onClick={() => {
                aktualisieren('antraege', antrag.id, { status: 'abgelehnt', iban: undefined, kontoinhaber: undefined }, `Antrag abgelehnt: ${antrag.vorname} ${antrag.nachname}`);
                // Bankdaten eines abgelehnten Antrags werden nicht mehr gebraucht
                d.bankdaten.filter((x) => x.antragId === antrag.id).forEach((x) => entfernen('bankdaten', x.id));
                setAntrag(null);
              }}><X className="h-4 w-4" />Ablehnen</Knopf>
              <Knopf onClick={() => { aktualisieren('antraege', antrag.id, { status: 'in Bearbeitung' }); setAntrag(null); }}>In Bearbeitung</Knopf>
              <Knopf art="primaer" onClick={() => annehmen(antrag)}><Check className="h-4 w-4" />Annehmen & Mitglied anlegen</Knopf>
            </>}
            {(antrag.status === 'angenommen' || antrag.status === 'abgelehnt') && <Knopf art="gefahr" onClick={() => { if (bestaetigen('Antrag mit allen Daten (inkl. IBAN) löschen?')) { entfernen('antraege', antrag.id, 'Antrag gelöscht'); setAntrag(null); } }}>Antrag löschen</Knopf>}
          </>}>
          <dl className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-2 text-sm">
            {([['Eingang', `${datumKurz(antrag.datum)} ${uhrzeit(antrag.datum)}`], ['Geburtsdatum', datumKurz(antrag.geburtsdatum)], ['Anschrift', `${antrag.strasse}, ${antrag.plz} ${antrag.ort}`], ['E-Mail', antrag.email], ['Telefon', antrag.telefon || '–'],
              ['Abteilung', antrag.abteilung], ['Beitrag', d.verein.beitraege.find((x) => x.id === antrag.beitragId)?.name ?? '–'], ['Erziehungsber.', antrag.erziehungsberechtigter || '–'],
              ['Zahlung', antrag.sepa ? `SEPA-Lastschrift · ${antrag.ibanMaskiert ?? ibanMaskieren(antrag.iban)}` : 'Überweisung'], ['Fotofreigabe', antrag.fotoFreigabe ? 'ja' : 'nein'], ['Nachricht', antrag.notiz || '–']] as const).map(([k, w]) => (
              <div key={k} className="contents"><dt className="text-slate-500">{k}</dt><dd className="font-medium">{w}</dd></div>
            ))}
          </dl>
          {antrag.sepa && (() => {
            const bank = d.bankdaten.find((x) => x.antragId === antrag.id);
            if (!hatRecht(b, 'finanzen.verwalten', d)) return <p className="mt-4 flex items-center gap-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600"><Lock className="h-4 w-4" />Die vollständige Bankverbindung sieht nur, wer das Recht „Finanzen“ hat (Kassenwart).</p>;
            if (!bank && !antrag.iban) return null;
            return <div className="mt-4 rounded-lg bg-slate-50 p-3 text-sm"><p className="flex items-center gap-1.5 font-semibold"><Lock className="h-4 w-4" />Bankverbindung (nur Kassenwart)</p><p className="mt-1">{bank?.kontoinhaber ?? antrag.kontoinhaber}</p><p className="zahlen">{(bank?.iban ?? antrag.iban ?? '').replace(/(.{4})/g, '$1 ').trim()}</p></div>;
          })()}
        </Dialog>
      )}
    </>
  );
}

// ---------------- Datensicherung ----------------
export function Sicherung({ d }: SeitenProps) {
  const [, neu] = useState(0);
  const liste = sicherungen();
  const groesse = speicherGroesse();
  const [passwort, setPasswort] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  // Sicherungen enthalten Mitglieder- und Bankdaten – Download nur verschlüsselt (AES-256, Passwort)
  const verschluesseltHerunterladen = async () => {
    if (!sicherungsPasswortOk(passwort)) return hinweis('Passwort mit mindestens 12 Zeichen eingeben', 'fehler');
    setLaeuft(true);
    try {
      const daten = await verschluesseln(JSON.stringify(lesen()), passwort);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([daten as BlobPart], { type: 'application/octet-stream' }));
      a.download = `vereinsportal-${jetztIso().replace(/[:T]/g, '-')}.sicherung`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      hinweis('Verschlüsselte Sicherung heruntergeladen – Passwort getrennt aufbewahren!');
    } finally { setLaeuft(false); }
  };
  const wiederherstellen = async (f: File | undefined) => {
    if (!f) return;
    try {
      const roh = new Uint8Array(await f.arrayBuffer());
      let text: string;
      if (istVerschluesselt(roh)) {
        try { text = await entschluesseln(roh, passwort); } catch { return hinweis('Passwort falsch oder Datei beschädigt – Passwort oben eintragen', 'fehler'); }
      } else text = new TextDecoder().decode(roh);
      const daten = JSON.parse(text) as Datenbestand;
      if (!daten.verein || !Array.isArray(daten.mannschaften)) throw new Error();
      if (bestaetigen(`Sicherung „${f.name}“ einspielen? Der aktuelle Stand wird ersetzt.`)) { if (!CLOUD) sicherungAnlegen(true); ersetzeAlles(daten); hinweis('Sicherung eingespielt'); }
    } catch { hinweis('Datei ist keine gültige Sicherung', 'fehler'); }
  };
  return (
    <>
      <Kopf titel="Datensicherung" beschreibung={CLOUD ? 'Die Datenbank wird täglich automatisch verschlüsselt gesichert (GitHub-Job). Zusätzlich hier eine verschlüsselte Sicherungsdatei herunterladen.' : 'Automatische tägliche Sicherung im Browser + verschlüsselter Download als Datei.'} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kachel titel="Datenbestand" wert={`${(groesse / 1024 / 1024).toFixed(2)} MB`} icon={<DatabaseBackup className="h-4 w-4" />} unter="Browser-Grenze ca. 5–10 MB" ton={groesse > 4e6 ? 'rot' : 'blau'} />
        <Kachel titel="Automatische Sicherungen" wert={liste.length} unter={liste[0] ? `zuletzt ${datumKurz(liste[0].datum)} ${uhrzeit(liste[0].datum)}` : 'noch keine'} ton="gruen" />
        <Kachel titel="Einträge" wert={d.spiele.length + d.news.length + d.mitglieder.length + d.spieler.length} unter="Spiele, News, Mitglieder, Spieler" />
        <Kachel titel="Protokoll" wert={d.protokoll.length} unter="Änderungen nachvollziehbar" ton="lila" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Karte titel="Sichern & Wiederherstellen">
          <Feld label="Passwort der Sicherung" hinweis="Mind. 12 Zeichen. Ohne dieses Passwort lässt sich die Datei nicht öffnen – getrennt von der Datei aufbewahren."><Eingabe type="password" autoComplete="new-password" value={passwort} onChange={(e) => setPasswort(e.target.value)} /></Feld>
          <div className="mt-4 flex flex-wrap gap-3">
            <Knopf art="primaer" laedt={laeuft} disabled={!sicherungsPasswortOk(passwort)} onClick={verschluesseltHerunterladen}><Lock className="h-4 w-4" />Verschlüsselt herunterladen</Knopf>
            <label className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-[15px] font-medium hover:bg-slate-50"><Upload className="h-4 w-4" />Sicherung einspielen<input type="file" accept=".sicherung,application/json,.json" className="hidden" onChange={(e) => { wiederherstellen(e.target.files?.[0]); e.target.value = ''; }} /></label>
            {!CLOUD && <Knopf onClick={() => { sicherungAnlegen(true); neu((x) => x + 1); hinweis('Sicherung angelegt'); }}>Jetzt im Browser sichern</Knopf>}
          </div>
          <p className="mt-4 text-sm text-slate-600">Die Sicherung enthält alle Daten, auch Mitglieder- und Bankdaten. Sie wird mit AES-256 verschlüsselt; unverschlüsselte Downloads gibt es nicht mehr. Alte unverschlüsselte Sicherungsdateien bitte löschen.</p>
        </Karte>
        {!CLOUD && <Karte titel="Automatische Sicherungen (letzte 5 Tage)">
          {liste.length ? <ul className="divide-y divide-slate-100">{liste.map((s) => (
            <li key={s.datum} className="flex items-center justify-between py-2 text-sm">
              <span>{datumKurz(s.datum)} {uhrzeit(s.datum)} · {(s.groesse / 1024).toFixed(0)} KB</span>
              <Knopf klein onClick={() => { if (bestaetigen('Diesen Stand wiederherstellen?')) { ersetzeAlles(JSON.parse(s.daten)); hinweis('Wiederhergestellt'); } }}><RotateCcw className="h-3.5 w-3.5" />Wiederherstellen</Knopf>
            </li>
          ))}</ul> : <p className="text-sm text-slate-500">Noch keine.</p>}
        </Karte>}
        {CLOUD && <Karte titel="Automatische Datenbanksicherung">
          <p className="text-sm text-slate-600">Täglich um 3:15 Uhr sichert der GitHub-Job „Datensicherung“ die komplette Datenbank (alle Sammlungen) verschlüsselt im GitHub-Branch „datensicherung“ – die letzten 60 Tage und je Monat eine Sicherung für 12 Monate. Einrichtung: Secrets <code>FIREBASE_DIENSTKONTO</code> und <code>SICHERUNG_SCHLUESSEL</code> (README → Sicherheit).</p>
        </Karte>}
        {!CLOUD && <Karte titel="Demo zurücksetzen" className="lg:col-span-2">
          <p className="text-sm text-slate-600">Setzt alle Daten auf die Beispieldaten zurück. Nur für Vorführungen gedacht.</p>
          <Knopf art="gefahr" className="mt-3" onClick={() => { if (bestaetigen('Wirklich ALLE Daten durch Beispieldaten ersetzen?')) { sicherungAnlegen(true); aufBeispielZuruecksetzen(); hinweis('Zurückgesetzt'); } }}>Auf Beispieldaten zurücksetzen</Knopf>
        </Karte>}
      </div>
    </>
  );
}

// ---------------- Protokoll ----------------
export function ProtokollAnsicht({ d }: SeitenProps) {
  const [suche, setSuche] = useState('');
  const liste = d.protokoll.filter((p) => !suche || `${p.wer} ${p.aktion}`.toLowerCase().includes(suche.toLowerCase()));
  return (
    <>
      <Kopf titel="Protokoll" beschreibung="Wer hat wann was geändert – die letzten 300 Aktionen." aktionen={<Eingabe value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Filtern…" className="!w-60" />} />
      <Karte innen={false}>
        {liste.length ? <ul className="divide-y divide-slate-100 text-sm">{liste.map((p) => (
          <li key={p.id} className="flex flex-wrap gap-x-4 px-5 py-2.5"><span className="zahlen w-36 text-slate-400">{datumKurz(p.zeit)} {uhrzeit(p.zeit)}</span><span className="w-40 font-medium">{p.wer}</span><span className="text-slate-700">{p.aktion}</span></li>
        ))}</ul> : <div className="p-5"><Leer titel="Noch keine Einträge" /></div>}
      </Karte>
    </>
  );
}
