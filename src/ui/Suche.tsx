// Suchfeld mit Tastatur: Strg+K oder /, Pfeile, Enter, Escape.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { navigiere } from '../router';
import { suche, type Suchquelle, type Suchtreffer } from '../daten/suche';

export function Suchfeld({ quelle, beschriftung = 'Suche' }: { quelle: Suchquelle[]; beschriftung?: string }) {
  const reactId = useId();
  const listeId = `${reactId}-liste`;
  const [text, setText] = useState('');
  const [offen, setOffen] = useState(false);
  const [aktiv, setAktiv] = useState(0);
  const [mobil, setMobil] = useState(false);
  const feld = useRef<HTMLInputElement>(null);
  const treffer = useMemo(() => suche(text, quelle), [text, quelle]);
  const gruppen = [...new Set(treffer.map((t) => t.gruppe))];

  useEffect(() => {
    const aufTaste = (e: KeyboardEvent) => {
      const ziel = e.target as HTMLElement | null;
      const tippt = !!ziel && (ziel.tagName === 'INPUT' || ziel.tagName === 'TEXTAREA' || ziel.isContentEditable);
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !tippt)) {
        e.preventDefault();
        setMobil(true);
        setOffen(true);
        feld.current?.focus();
      }
    };
    window.addEventListener('keydown', aufTaste);
    return () => window.removeEventListener('keydown', aufTaste);
  }, []);

  const waehlen = (t: Suchtreffer) => {
    setOffen(false);
    setText('');
    setMobil(false);
    const [pfad, hash] = t.pfad.split('#');
    navigiere(pfad);
    if (hash) requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ block: 'start' }));
  };

  const taste = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAktiv((n) => Math.min(treffer.length - 1, n + 1)); setOffen(true); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAktiv((n) => Math.max(0, n - 1)); }
    else if (e.key === 'Enter' && treffer[aktiv]) { e.preventDefault(); waehlen(treffer[aktiv]); }
    else if (e.key === 'Escape') { setOffen(false); setMobil(false); feld.current?.blur(); }
  };

  return (
    <div className="relative">
      <button type="button" className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 xl:hidden" aria-expanded={mobil} aria-controls={listeId} aria-label="Suche öffnen" onClick={() => { setMobil((v) => !v); setOffen(true); setTimeout(() => feld.current?.focus(), 0); }}>
        <Search className="h-5 w-5" />
      </button>
      <div className={`${mobil ? 'absolute right-0 top-11 z-50 w-[min(22rem,calc(100vw-2rem))]' : 'hidden'} xl:relative xl:right-auto xl:top-auto xl:block xl:w-52`}>
        <label className="relative block">
          <span className="sr-only">{beschriftung}</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            ref={feld}
            role="combobox"
            aria-expanded={offen && treffer.length > 0}
            aria-controls={listeId}
            aria-autocomplete="list"
            aria-activedescendant={offen && treffer[aktiv] ? `${reactId}-${treffer[aktiv].id}` : undefined}
            value={text}
            placeholder="Suchen"
            className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-primaer focus:outline-none focus:ring-2 focus:ring-primaer/20"
            onChange={(e) => { setText(e.target.value); setOffen(true); setAktiv(0); }}
            onFocus={() => setOffen(true)}
            onKeyDown={taste}
          />
        </label>
        {offen && text.trim().length >= 2 && (
          <div id={listeId} role="listbox" aria-label="Suchergebnisse" className="absolute z-50 mt-1 max-h-80 w-full min-w-72 overflow-auto rounded-xl border border-slate-200 bg-white py-1 text-left shadow-xl">
            {treffer.length === 0 && <p className="px-3 py-2 text-sm text-slate-500">Nichts gefunden</p>}
            {gruppen.map((g) => (
              <div key={g}>
                <p className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">{g}</p>
                {treffer.filter((t) => t.gruppe === g).map((t) => {
                  const index = treffer.indexOf(t);
                  return (
                    <button
                      key={t.id}
                      id={`${reactId}-${t.id}`}
                      type="button"
                      role="option"
                      aria-selected={index === aktiv}
                      className={`block w-full px-3 py-2 text-left text-sm ${index === aktiv ? 'bg-primaer/10 text-primaer' : 'text-slate-800 hover:bg-slate-50'}`}
                      onMouseEnter={() => setAktiv(index)}
                      onClick={() => waehlen(t)}
                    >
                      {t.titel}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
