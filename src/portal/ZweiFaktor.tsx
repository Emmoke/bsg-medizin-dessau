// Zwei-Faktor-Anmeldung: Authenticator-App (TOTP) ist der empfohlene Weg. E-Mail-Code ist der schwächere Ersatz.
// Notfallcodes werden einmal angezeigt und nur als Hash gespeichert. Die Pflicht gilt nur, wenn ein Admin sie
// eingerichtet hat und der Schalter an ist (Standard aus).
import { useEffect, useState } from 'react';
import { artVon } from '../daten/rechte';
import QRCode from 'qrcode';
import type { TotpSecret } from 'firebase/auth';
import { ShieldCheck, Smartphone, KeyRound, LogOut } from 'lucide-react';
import { abmelden, mitZweitemFaktorAngemeldet, useBenutzer, zweiFaktorAbschliessen, zweiFaktorAktiv, zweiFaktorEntfernen, zweiFaktorVorbereiten } from '../daten/anmeldung';
import { CLOUD } from '../daten/modus';
import { aktualisieren } from '../daten/speicher';
import { base32, notfallcodesErzeugen, otpauthUrl, totpPruefen, totpSchluesselName } from '../daten/zweiFaktorCodes';
import { navigiere } from '../router';
import type { Benutzer, Verein } from '../daten/typen';
import { Eingabe, Feld, Karte, Knopf, Marke, bestaetigen, hinweis } from '../ui/bausteine';

export const braucht2FA = (b: Benutzer) => ['admin', 'vorstand'].includes(artVon(b.rolle));

type Schritt = { qr: string; schluessel: string; secret?: TotpSecret; geheimnis?: string };

function CodesEinmal({ codes, onFertig }: { codes: string[]; onFertig: () => void }) {
  return (
    <div className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-950 ring-1 ring-amber-200">
      <p className="font-semibold">Notfallcodes – nur jetzt sichtbar</p>
      <p className="mt-1">Jeder Code gilt einmal. Speichere sie außerhalb des Browsers. Danach sind sie hier nicht mehr abrufbar. Neue Codes machen die alten ungültig.</p>
      <ul className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm">{codes.map((c) => <li key={c} className="rounded-lg bg-white px-2 py-1 text-center">{c}</li>)}</ul>
      <Knopf art="primaer" className="mt-3" onClick={onFertig}>Ich habe die Codes notiert</Knopf>
    </div>
  );
}

export function ZweiFaktorKarte({ verein }: { verein: Verein }) {
  const ich = useBenutzer();
  const [aktiv, setAktiv] = useState(CLOUD ? zweiFaktorAktiv() : !!ich?.zweiFaktorEingerichtet);
  const [schritt, setSchritt] = useState<Schritt | null>(null);
  const [code, setCode] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const [klartext, setKlartext] = useState<string[] | null>(null);
  const speichern = (codes: ReturnType<typeof notfallcodesErzeugen>) => {
    if (!ich) return;
    aktualisieren('benutzer', ich.id, { zweiFaktorEingerichtet: true, notfallcodes: codes.eintraege, notfallVersuche: 0 }, 'Zwei-Faktor-Anmeldung eingerichtet');
    setKlartext(codes.klartext);
    setAktiv(true);
  };
  const starten = async () => {
    if (!ich) return;
    setLaeuft(true);
    if (!CLOUD) {
      const geheimnis = base32(crypto.getRandomValues(new Uint8Array(20)));
      const qr = await QRCode.toDataURL(otpauthUrl(ich.email, verein.kurzname, geheimnis), { margin: 1, width: 220 });
      setLaeuft(false);
      setSchritt({ qr, schluessel: geheimnis, geheimnis });
      return;
    }
    const r = await zweiFaktorVorbereiten(verein.kurzname);
    if ('fehler' in r) { setLaeuft(false); return hinweis(r.fehler, 'fehler'); }
    const qr = await QRCode.toDataURL(r.qr, { margin: 1, width: 220 });
    setLaeuft(false);
    setSchritt({ qr, schluessel: r.schluessel, secret: r.secret });
  };
  const abschliessen = async () => {
    if (!schritt || !ich) return;
    setLaeuft(true);
    if (schritt.geheimnis) {
      if (!(await totpPruefen(schritt.geheimnis, code))) { setLaeuft(false); return hinweis('Code stimmt nicht. Bitte den aktuellen Code aus der App eingeben.', 'fehler'); }
      sessionStorage.setItem(totpSchluesselName(ich.id), schritt.geheimnis);
    } else if (schritt.secret) {
      const f = await zweiFaktorAbschliessen(schritt.secret, code);
      setLaeuft(false);
      if (f) return hinweis(f, 'fehler');
    }
    setLaeuft(false);
    setSchritt(null);
    setCode('');
    speichern(notfallcodesErzeugen());
    hinweis('Zwei-Faktor-Anmeldung eingerichtet. Die Notfallcodes bitte jetzt notieren.');
  };
  const neuErzeugen = () => {
    if (!bestaetigen('Neue Notfallcodes erzeugen? Die bisherigen Codes werden sofort ungültig.')) return;
    speichern(notfallcodesErzeugen());
  };
  return (
    <Karte titel={<span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-emerald-600" />Zwei-Faktor-Anmeldung</span>} aktionen={aktiv ? <Marke ton="gruen">aktiv</Marke> : <Marke ton="gelb">nicht eingerichtet</Marke>}>
      <p className="text-sm text-slate-600">Empfohlen ist eine Authenticator-App. Ein Code per E-Mail ist nur der schwächere Ersatz bei der Anmeldung. Die Pflicht für Administratoren ist standardmäßig aus.</p>
      {klartext && <CodesEinmal codes={klartext} onFertig={() => setKlartext(null)} />}
      {aktiv ? (
        <>
          <p className="mt-3 text-sm text-slate-600">Bei jeder Anmeldung wird ein 6-stelliger Code aus der App abgefragt. Die Notfallcodes liegen nur als Hash vor und werden hier nicht mehr angezeigt.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Knopf klein onClick={neuErzeugen}>Neue Notfallcodes</Knopf>
            <Knopf art="gefahr" klein onClick={async () => {
              if (verein.zweiFaktorPflicht && ich?.rolle === 'admin') return hinweis('Die Zwei-Faktor-Pflicht ist eingeschaltet – vorher unter Datenschutz & Sicherheit ausschalten.', 'fehler');
              if (!bestaetigen('Zwei-Faktor-Anmeldung wirklich entfernen?')) return;
              if (CLOUD) {
                const f = await zweiFaktorEntfernen();
                if (f) return hinweis(f, 'fehler');
              }
              if (ich) {
                sessionStorage.removeItem(totpSchluesselName(ich.id));
                aktualisieren('benutzer', ich.id, { zweiFaktorEingerichtet: false, notfallcodes: [], notfallVersuche: 0, emailCode: undefined }, 'Zwei-Faktor-Anmeldung entfernt');
              }
              setAktiv(false);
              hinweis('Entfernt');
            }}>Entfernen</Knopf>
          </div>
        </>
      ) : schritt ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-[auto_1fr]">
          <img src={schritt.qr} alt="QR-Code für die Authenticator-App" className="h-44 w-44 rounded-xl ring-1 ring-slate-200" />
          <div className="space-y-3 text-sm">
            <p><b>1.</b> Authenticator-App öffnen (z. B. Google oder Microsoft Authenticator) und den QR-Code scannen.</p>
            <p className="text-xs text-slate-500">Ohne Kamera: Schlüssel manuell eingeben <code className="break-all rounded bg-slate-100 px-1.5 py-0.5">{schritt.schluessel}</code></p>
            <p><b>2.</b> Den angezeigten 6-stelligen Code eingeben:</p>
            <Feld label="Code aus der App"><Eingabe inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} className="zahlen !w-40 text-center text-xl tracking-[0.3em]" /></Feld>
            <div className="flex gap-2"><Knopf art="primaer" laedt={laeuft} disabled={code.replace(/\s/g, '').length !== 6} onClick={abschliessen}>Bestätigen</Knopf><Knopf art="leise" onClick={() => setSchritt(null)}>Abbrechen</Knopf></div>
          </div>
        </div>
      ) : (
        <Knopf art="primaer" className="mt-4" laedt={laeuft} onClick={starten}><Smartphone className="h-4 w-4" />Authenticator-App einrichten</Knopf>
      )}
    </Karte>
  );
}

/** true = gesperrt; null = wird geprüft. Ohne eingerichteten Admin-Faktor wird nicht gesperrt. */
export function useZweiFaktorSperre(b: Benutzer | null, verein: Verein, adminHatFaktor: boolean): boolean | null {
  const pflicht = CLOUD && !!verein.zweiFaktorPflicht && !!b && b.rolle === 'admin' && adminHatFaktor;
  const [ergebnis, setErgebnis] = useState<{ fuer: string; ok: boolean } | null>(null);
  const schluessel = pflicht ? b!.id : '';
  useEffect(() => {
    if (!schluessel) return;
    let aus = false;
    mitZweitemFaktorAngemeldet().then((ok) => { if (!aus) setErgebnis({ fuer: schluessel, ok }); });
    return () => { aus = true; };
  }, [schluessel]);
  if (!pflicht) return false;
  if (ergebnis?.fuer !== schluessel) return null;
  return !ergebnis.ok;
}

export function ZweiFaktorSperre({ verein }: { verein: Verein }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="max-w-lg space-y-4">
        <div className="rounded-2xl bg-white p-6 text-center shadow ring-1 ring-slate-200">
          <KeyRound className="mx-auto h-10 w-10 text-primaer" />
          <p className="mt-3 text-lg font-bold">Zwei-Faktor-Anmeldung erforderlich</p>
          <p className="mt-2 text-sm text-slate-600">Für Administratoren ist die Anmeldung mit Authenticator-App Pflicht. {zweiFaktorAktiv() ? 'Bitte ab- und wieder anmelden – dann wird der Code abgefragt.' : 'Richte sie jetzt ein und melde dich danach neu an.'}</p>
          <Knopf className="mt-4" onClick={() => { abmelden(); navigiere('/login'); }}><LogOut className="h-4 w-4" />Abmelden</Knopf>
        </div>
        {!zweiFaktorAktiv() && <ZweiFaktorKarte verein={verein} />}
      </div>
    </div>
  );
}
