// Startseite: knappes Banner in Vereinsfarbe, danach Willkommen, Abteilungen, Vorschau und Neuigkeiten.
import { ArrowRight, CalendarDays, Cake, MapPin, Clock, Download, Mail } from 'lucide-react';
import { Link } from '../router';
import { useDaten } from './daten';
import { alsDatum, datumKurz, geburtstage, letzteSpiele, naechsteSpiele, paarung, spielerName, uhrzeit } from '../daten/auswertung';
import { useSeite } from '../seo';
import { Zaehler, lichtFolgen, magnet } from '../effekte/bewegung';
import { MannschaftsBild } from './SportSzene';
import { NewsListeKompakt, SpielListeKompakt } from './Extras';
import { GegnerMarke, TabellenAnsicht, Wappen } from './Teile';

export function Start() {
  const d = useDaten();
  const v = d.verein;
  useSeite(undefined);
  const jetzt = new Date();
  const woche = 7 * 864e5;
  const naechste = naechsteSpiele(d.spiele, jetzt, 50);
  const highlight = naechste[0];
  const hm = highlight && d.mannschaften.find((m) => m.id === highlight.mannschaftId);
  const hp = highlight && paarung(highlight, hm, v);
  const ergebnisse = letzteSpiele(d.spiele, jetzt, 50).filter((s) => jetzt.getTime() - alsDatum(s.datum).getTime() < 2 * woche).slice(0, 6);
  const vorschau = naechste.filter((s) => alsDatum(s.datum).getTime() - jetzt.getTime() < 2 * woche).slice(0, 8);
  const news = d.news.filter((n) => n.status === 'veroeffentlicht').sort((a, b) => Number(!!b.angeheftet) - Number(!!a.angeheftet) || b.datum.localeCompare(a.datum));
  const glueckwuensche = geburtstage(d.mitglieder, jetzt, 0);
  const termine = d.termine.filter((t) => t.oeffentlich && alsDatum(t.beginn) >= jetzt).sort((a, b) => a.beginn.localeCompare(b.beginn)).slice(0, 4);
  const ersteTabelle = d.tabellen[0];
  const teams = [...d.mannschaften].sort((a, b) => a.reihenfolge - b.reihenfolge);
  const sportarten = new Set(teams.map((m) => m.sportart));
  const mitglieder = Math.max(d.mitglieder.filter((m) => m.status !== 'ausgetreten' && m.eintritt).length, d.mitgliederAnzahl ?? 0);
  const antrag = d.dokumente.find((x) => x.sichtbar === 'oeffentlich' && /antrag/i.test(x.titel));

  return (
    <>
      {/* ---------- Held mit Fotos ---------- */}
      <section className="held relative isolate overflow-hidden text-white">
        {v.logo && <img src={v.logo} alt="" className="pointer-events-none absolute -right-6 -top-8 h-40 w-auto opacity-[0.12] sm:h-48" aria-hidden />}
        <div className="relative mx-auto max-w-7xl px-4 py-3 sm:px-6 sm:py-3">
          <div className="flex items-center gap-3">
            <span className="shrink-0 rounded-2xl bg-white p-1.5 ring-1 ring-white/30"><Wappen verein={v} groesse={48} /></span>
            <div className="min-w-0">
              {v.untertitel && <p className="hidden text-xs font-semibold uppercase tracking-[0.14em] text-white/80 sm:block">{v.untertitel}</p>}
              <h1 data-woerter className="text-ausgleich text-3xl font-black leading-tight tracking-tight sm:text-4xl">{v.name}</h1>
              <p className="mt-1 max-w-xl text-base text-white/90 sm:text-lg">{v.slogan}</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link to="/mitglied-werden" {...magnet()} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-akzent px-5 py-2.5 text-base font-bold text-white transition hover:brightness-110">Jetzt Mitglied werden <ArrowRight className="h-4 w-4" /></Link>
            <Link to="/verein/trainingszeiten" {...magnet()} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white/10 px-5 py-2.5 text-base font-semibold ring-1 ring-white/40 transition hover:bg-white/20">Schnupperkurs & Trainingszeiten</Link>
          </div>
          <dl className="mt-3 grid max-w-lg grid-cols-3 gap-2">
            {([[mitglieder, 'Mitglieder'], [teams.length, 'Gruppen & Teams'], [sportarten.size, 'Sportarten']] as const).map(([w, t]) => (
              <div key={t} className="rounded-xl bg-white/10 px-3 py-2 ring-1 ring-white/15">
                <dd className="text-2xl font-black leading-none"><Zaehler wert={w} /></dd><dt className="mt-1 text-xs text-white/80">{t}</dt>
              </div>
            ))}
          </dl>
          {highlight && hp ? (
            <Link to={`/spiele/${highlight.id}`} className="mt-3 block min-h-11 rounded-xl bg-white/10 px-3 py-2 text-base ring-1 ring-white/20 transition hover:bg-white/15 sm:flex sm:flex-wrap sm:items-center sm:gap-x-4">
              <span className="inline-flex items-center gap-2 font-semibold"><span className="puls-punkt h-2 w-2 rounded-full bg-red-500" />Nächstes Spiel · {hm?.name}</span>
              <span className="mt-0.5 flex min-w-0 items-center gap-2 sm:mt-0">{highlight.heimspiel ? <Wappen verein={v} groesse={28} /> : <GegnerMarke name={hp.heim} klein />}<span className="truncate">{hp.heim}</span><span className="text-white/60">VS</span>{!highlight.heimspiel ? <Wappen verein={v} groesse={28} /> : <GegnerMarke name={hp.gast} klein />}<span className="truncate">{hp.gast}</span></span>
              <span className="mt-0.5 inline-flex items-center gap-1.5 text-white/85 sm:mt-0"><CalendarDays className="h-4 w-4" />{datumKurz(highlight.datum)}, {uhrzeit(highlight.datum)} Uhr · {highlight.wettbewerb}</span>
              {highlight.ort && <span className="mt-0.5 hidden items-center gap-1.5 text-white/85 sm:mt-0 sm:inline-flex"><MapPin className="h-4 w-4" />{highlight.ort}</span>}
            </Link>
          ) : (
            <div className="mt-3">
              <p className="text-sm font-semibold uppercase tracking-wider text-white/80">Diese Woche</p>
              <ul className="mt-1 grid gap-1 sm:grid-cols-2">{teams.flatMap((m) => m.trainingszeiten.map((t) => ({ m, t }))).slice(0, 4).map(({ m, t }, i) => <li key={i} className="flex justify-between gap-3 text-base"><span className="font-semibold">{m.name}</span><span className="text-white/85">{t.tag.slice(0, 2)} {t.von}</span></li>)}</ul>
            </div>
          )}
        </div>
      </section>

      {/* ---------- Willkommen (wie DSV 97) ---------- */}
      <section className="mx-auto max-w-3xl px-4 pb-2 pt-1 text-center sm:px-6" data-einblenden>
        <h2 className="text-lg font-light leading-tight text-slate-700 sm:text-2xl">Herzlich Willkommen auf der Internetseite<br /><span className="font-extrabold text-slate-900">unseres Vereins</span></h2>
        <p className="mx-auto mt-2 line-clamp-2 max-w-2xl text-base text-slate-700">{v.ueberUns.split('\n')[0]}</p>
        <Link to="/verein" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primaer hover:underline">Mehr über uns <ArrowRight className="h-4 w-4" /></Link>
      </section>

      {/* ---------- Abteilungen ---------- */}
      <section className="mx-auto max-w-7xl px-4 py-2 sm:px-6 sm:py-4">
        <div className="mb-2 flex items-end justify-between gap-4">
          <div><h2 className="text-xl font-extrabold tracking-tight sm:text-3xl">Unsere Abteilungen</h2><p className="mt-0.5 text-base text-slate-600">Schnuppern ist jederzeit zu den Trainingszeiten möglich</p><span className="mt-1 block h-1 w-14 rounded-full bg-akzent" /></div>
          <Link to="/mannschaften" className="hidden text-sm font-semibold text-primaer hover:underline sm:inline">Alle Abteilungen & Teams →</Link>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-einblenden="kinder">
          {teams.slice(0, 8).map((m) => (
            <Link key={m.id} to={`/mannschaften/${m.id}`} onPointerMove={lichtFolgen} className="licht schweben group overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
              <div className="relative aspect-[16/9] overflow-hidden">
                <MannschaftsBild m={m} v={v} className="h-full w-full" />
                <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-bold text-primaer shadow">{m.sportart}</span>
              </div>
              <div className="p-3">
                <p className="text-base font-extrabold leading-snug group-hover:text-primaer">{m.name}</p>
                <ul className="mt-1 space-y-0.5 text-base text-slate-700">{m.trainingszeiten.slice(0, 1).map((t, i) => <li key={i} className="flex items-center gap-1.5"><Clock className="h-4 w-4 shrink-0 text-primaer" />{t.tag} {t.von}–{t.bis}</li>)}</ul>
                <p className="mt-2 text-xs text-slate-500">{m.betreuer.map((b) => b.name).filter((n) => n !== 'N. N.').join(', ')}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* ---------- Vorschau & Ergebnisse (Liste wie DSV 97) ---------- */}
      {(vorschau.length > 0 || ergebnisse.length > 0) && (
        <section className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-2" data-einblenden="kinder">
          <div>
            <h2 className="mb-3 border-b-2 border-primaer pb-2 text-2xl font-extrabold">Vorschau</h2>
            <SpielListeKompakt spiele={vorschau} d={d} />
            <Link to="/spielbetrieb/spielplan" className="mt-3 inline-block text-sm font-semibold text-primaer hover:underline">Ganzer Spielplan →</Link>
          </div>
          <div>
            <h2 className="mb-3 border-b-2 border-primaer pb-2 text-2xl font-extrabold">Spiele der letzten Wochen</h2>
            <SpielListeKompakt spiele={ergebnisse} d={d} />
            <Link to="/spielbetrieb/ergebnisse" className="mt-3 inline-block text-sm font-semibold text-primaer hover:underline">Alle Ergebnisse →</Link>
          </div>
        </section>
      )}

      {/* ---------- Glückwünsche ---------- */}
      {glueckwuensche.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-4 sm:px-6" data-einblenden>
          <h2 className="mb-3 border-b-2 border-primaer pb-2 text-2xl font-extrabold">Glückwünsche</h2>
          <div className="relative flex flex-col items-center gap-5 overflow-hidden rounded-3xl bg-gradient-to-r from-akzent to-rose-500 p-7 text-white sm:flex-row">
            <div className="korn absolute inset-0 opacity-20 mix-blend-overlay" />
            <Cake className="relative h-14 w-14 shrink-0" />
            <div className="relative flex-1 text-center sm:text-left">
              <p className="text-sm font-black uppercase tracking-[0.3em]">Happy Birthday</p>
              <p className="mt-1 text-2xl font-extrabold">{glueckwuensche.map((g) => `${spielerName(g.mitglied, true)} zum ${g.alter}. Geburtstag`).join(' · ')}</p>
              <p className="mt-1 text-white/90">Die {v.name} wünscht dir alles Gute, viel Gesundheit und weiterhin viel Erfolg in unserem Verein!</p>
            </div>
          </div>
        </section>
      )}

      {/* ---------- Neuigkeiten + Seitenspalte ---------- */}
      <section className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1.6fr_1fr]">
        <div data-einblenden>
          <h2 className="mb-4 border-b-2 border-primaer pb-2 text-2xl font-extrabold">Neuigkeiten</h2>
          <NewsListeKompakt news={news.slice(0, 5)} />
          <Link to="/news" className="mt-4 inline-block text-sm font-semibold text-primaer hover:underline">Alle Neuigkeiten →</Link>
        </div>
        <aside className="space-y-6" data-einblenden="kinder">
          <div>
            <h2 className="mb-4 border-b-2 border-primaer pb-2 text-2xl font-extrabold">Termine</h2>
            <div className="space-y-3">
              {termine.length ? termine.map((t) => {
                const dt = alsDatum(t.beginn);
                return (
                  <Link key={t.id} to="/veranstaltungen" className="flex items-center gap-4 rounded-2xl bg-white p-3 ring-1 ring-slate-200 transition hover:ring-primaer/40">
                    <div className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-primaer py-2 text-white"><span className="text-xl font-black leading-none">{dt.getDate()}</span><span className="text-[10px] font-semibold uppercase">{dt.toLocaleString('de-DE', { month: 'short' })}</span></div>
                    <div className="min-w-0"><p className="font-bold leading-snug">{t.titel}</p><p className="text-xs text-slate-500">{uhrzeit(t.beginn)} Uhr{t.ort ? ` · ${t.ort}` : ''}</p></div>
                  </Link>
                );
              }) : <p className="text-sm text-slate-500">Keine anstehenden Termine.</p>}
            </div>
          </div>
          <div className="relative overflow-hidden rounded-3xl bg-slate-900 p-6 text-white">
            <div className="korn absolute inset-0 opacity-20 mix-blend-overlay" />
            <p className="relative text-xl font-extrabold">Sei mutig – mach mit!</p>
            <p className="relative mt-1 text-sm text-white/70">Online-Mitgliedsantrag in 3 Minuten. Schnuppern ist jederzeit möglich.</p>
            <div className="relative mt-4 flex flex-wrap gap-2">
              <Link to="/mitglied-werden" className="inline-flex items-center gap-2 rounded-full bg-akzent px-4 py-2 text-sm font-bold">Mitglied werden <ArrowRight className="h-4 w-4" /></Link>
              {antrag && <a href={antrag.url ?? antrag.inhalt} target="_blank" rel="noopener" className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold ring-1 ring-white/30"><Download className="h-4 w-4" />Antrag (PDF)</a>}
            </div>
          </div>
          <a href={`mailto:${v.email}`} className="flex items-center gap-3 rounded-2xl bg-white p-4 text-sm ring-1 ring-slate-200 hover:ring-primaer/40"><Mail className="h-5 w-5 text-primaer" /><span><b>Kontakt per E-Mail</b><br /><span className="text-slate-500">{v.email}</span></span></a>
        </aside>
      </section>

      {ersteTabelle && (
        <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6" data-einblenden>
          <h2 className="mb-4 border-b-2 border-primaer pb-2 text-2xl font-extrabold">Tabelle {d.mannschaften.find((m) => m.id === ersteTabelle.mannschaftId)?.name}</h2>
          <TabellenAnsicht t={ersteTabelle} kompakt />
        </section>
      )}
    </>
  );
}
