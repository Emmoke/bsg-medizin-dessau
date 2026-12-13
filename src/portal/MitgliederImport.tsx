// Excel-Import der Mitgliederliste: erst Vorschau, Speichern nur für gültige Zeilen.
import { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { excelHerunterladen } from '../daten/excel';
import { importProtokoll, mitgliederImportPruefen, mitgliederVorlage, type ImportArt, type ImportErgebnis } from '../daten/mitgliederImport';
import { xlsxLesen } from '../daten/xlsxLesen';
import { hinzufuegen, jetztIso, neueId, speichereEintrag } from '../daten/speicher';
import { Dialog, Knopf, Marke, hinweis } from '../ui/bausteine';
import type { SeitenProps } from './Portal';

const TON: Record<ImportArt, 'gruen' | 'blau' | 'grau' | 'rot'> = { neu: 'gruen', aktualisiert: 'blau', unverändert: 'grau', fehler: 'rot' };
const ART: Record<ImportArt, string> = { neu: 'neu', aktualisiert: 'wird aktualisiert', unverändert: 'unverändert', fehler: 'Fehler' };

export function MitgliederImport({ d, b }: SeitenProps) {
  const eingabe = useRef<HTMLInputElement>(null);
  const [offen, setOffen] = useState(false);
  const [ergebnis, setErgebnis] = useState<ImportErgebnis | null>(null);
  const [liest, setLiest] = useState(false);
  const zahl = (art: ImportArt) => ergebnis?.zeilen.filter((z) => z.art === art).length ?? 0;
  const bereit = zahl('neu') + zahl('aktualisiert') > 0;

  const lesen = async (liste: FileList | null) => {
    const datei = liste?.[0];
    if (!datei) return;
    if (!datei.name.toLowerCase().endsWith('.xlsx')) return hinweis('Bitte eine .xlsx-Datei wählen.', 'fehler');
    setLiest(true);
    try {
      const blaetter = await xlsxLesen(new Uint8Array(await datei.arrayBuffer()));
      setErgebnis(mitgliederImportPruefen(blaetter, d.mitglieder, d.verein.beitraege, () => neueId('m')));
      setOffen(true);
    } catch (e) {
      hinweis(e instanceof Error ? e.message : 'Die Datei konnte nicht gelesen werden.', 'fehler');
    } finally {
      setLiest(false);
      if (eingabe.current) eingabe.current.value = '';
    }
  };

  const uebernehmen = () => {
    if (!ergebnis || !bereit) return;
    for (const z of ergebnis.zeilen) {
      if ((z.art === 'neu' || z.art === 'aktualisiert') && z.mitglied) speichereEintrag('mitglieder', z.mitglied);
    }
    const text = importProtokoll(ergebnis.zeilen);
    hinzufuegen('protokoll', { id: neueId('p'), zeit: jetztIso(), wer: `${b.vorname} ${b.nachname}`, aktion: text });
    hinweis(text);
    setOffen(false);
  };

  return (
    <>
      <Knopf onClick={() => excelHerunterladen('Vorlage-Mitglieder-Import', mitgliederVorlage(d.verein.beitraege))}><Download className="h-4 w-4" />Vorlage herunterladen</Knopf>
      <Knopf onClick={() => eingabe.current?.click()} laedt={liest}><Upload className="h-4 w-4" />Excel-Import</Knopf>
      <input ref={eingabe} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" aria-label="Excel-Datei wählen" onChange={(e) => { void lesen(e.target.files); }} />
      {offen && ergebnis && (
        <Dialog breit offen titel="Mitglieder importieren" onClose={() => setOffen(false)}
          fuss={<>
            <Knopf onClick={() => setOffen(false)}>Abbrechen</Knopf>
            <Knopf art="primaer" disabled={!bereit} onClick={uebernehmen}>Übernehmen</Knopf>
          </>}>
          <p className="mb-3 text-sm text-slate-600">Schau die Vorschau an. Gespeichert werden nur Zeilen ohne Fehler. Mitglieder, die in der Datei fehlen, bleiben unverändert.</p>
          {ergebnis.dateiFehler && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{ergebnis.dateiFehler}</p>}
          {!!ergebnis.zeilen.length && (
            <>
              <p className="mb-3 text-sm text-slate-700">{zahl('neu')} neu · {zahl('aktualisiert')} werden aktualisiert · {zahl('unverändert')} unverändert · {zahl('fehler')} Fehler</p>
              <div className="max-h-96 overflow-auto rounded-xl ring-1 ring-slate-200">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Zeile</th><th>Name</th><th>Ergebnis</th><th>Hinweis</th></tr></thead>
                  <tbody>
                    {ergebnis.zeilen.map((z) => (
                      <tr key={z.zeile} className="border-t border-slate-100 align-top">
                        <td className="px-3 py-2 zahlen">{z.zeile}</td>
                        <td className="py-2 pr-3 font-medium">{z.name}</td>
                        <td className="py-2 pr-3"><Marke ton={TON[z.art]}>{ART[z.art]}</Marke></td>
                        <td className={`py-2 pr-3 ${z.art === 'fehler' ? 'text-rose-700' : 'text-slate-600'}`}>{z.meldung}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Dialog>
      )}
    </>
  );
}
