// Hilfe: kurze Erklärungen, gegliedert nach Bereichen.
import { CircleHelp } from 'lucide-react';
import { Link } from '../router';
import { HILFE, hilfeSichtbar, hilfeZuPfad, type HilfeArtikel } from '../daten/hilfe';
import type { Recht } from '../daten/rechte';
import { SeitenKopf, Inhalt } from './Teile';

export function HilfeSeite({ ziel, darf }: { ziel: 'oeffentlich' | 'verwaltung'; darf?: (recht: Recht) => boolean }) {
  const pruefen = darf ?? (() => false);
  const artikel = HILFE.filter((a) => hilfeSichtbar(a, ziel, pruefen) && (ziel === 'verwaltung' ? a.ziel === 'verwaltung' : a.ziel === 'oeffentlich'));
  const bereiche = [...new Set(artikel.map((a) => a.bereich))];
  return (
    <>
      {ziel === 'oeffentlich' && <SeitenKopf titel="Hilfe" krumen={[{ text: 'Hilfe' }]} unter="Kurze Erklärungen zu den Seiten der Webseite." />}
      <Inhalt>
        {ziel === 'verwaltung' && (
          <div className="mb-6">
            <h1 className="text-2xl font-extrabold text-slate-900">Hilfe zur Verwaltung</h1>
            <p className="mt-1 text-base text-slate-600">Was die Funktion tut, wofür sie da ist, und wie du sie benutzt.</p>
          </div>
        )}
        <nav aria-label="Bereiche" className="mb-8 flex flex-wrap gap-2">
          {bereiche.map((b) => <a key={b} href={`#bereich-${b}`} className="rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-primaer ring-1 ring-slate-200 hover:bg-primaer/5">{b}</a>)}
        </nav>
        {bereiche.map((b) => (
          <section key={b} id={`bereich-${b}`} className="mb-10 scroll-mt-24">
            <h2 className="mb-3 text-xl font-extrabold text-slate-900">{b}</h2>
            <div className="space-y-4">
              {artikel.filter((a) => a.bereich === b).map((a) => <Artikel key={a.id} a={a} />)}
            </div>
          </section>
        ))}
      </Inhalt>
    </>
  );
}

function Artikel({ a }: { a: HilfeArtikel }) {
  return (
    <article id={a.id} className="scroll-mt-24 rounded-2xl bg-white p-4 ring-1 ring-slate-200 sm:p-5">
      <h3 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
        <CircleHelp className="h-5 w-5 text-primaer" aria-hidden />{a.titel}
      </h3>
      <p className="mt-2 text-base text-slate-800"><b>Was sie tut. </b>{a.was}</p>
      <p className="mt-1 text-base text-slate-800"><b>Wofür sie da ist. </b>{a.wofuer}</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-base text-slate-800">
        {a.schritte.map((s) => <li key={s}>{s}</li>)}
      </ol>
      <Link to={a.pfad} className="mt-3 inline-flex min-h-11 items-center text-base font-semibold text-primaer hover:underline">Zur Seite</Link>
    </article>
  );
}

export function HilfeHinweis({ pfad, verwaltung }: { pfad: string; verwaltung: boolean }) {
  if (pfad === '/hilfe' || pfad === '/admin/hilfe') return null;
  const artikel = hilfeZuPfad(pfad);
  if (!artikel) return null;
  if (verwaltung && artikel.ziel !== 'verwaltung') return null;
  if (!verwaltung && artikel.ziel === 'verwaltung') return null;
  const ziel = artikel.ziel === 'verwaltung' ? `/admin/hilfe#${artikel.id}` : `/hilfe#${artikel.id}`;
  return (
    <Link to={ziel} className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primaer hover:underline">
      <CircleHelp className="h-4 w-4" aria-hidden />Hilfe zu dieser Seite
    </Link>
  );
}
