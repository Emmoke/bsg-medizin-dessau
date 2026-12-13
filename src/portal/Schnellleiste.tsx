// Schnellzugriff oben im Portal (für alle mit Zugang zur Verwaltung, auch unter /intern und /trainer):
// nur vorhandene Seiten, nur mit dem passenden Recht.
import { Bell, CalendarDays, LayoutDashboard, CircleHelp, IdCard, Inbox, ListTodo, Mail, Mailbox, UserCog, Wallet } from 'lucide-react';
import { ungelesenePost } from './Postfach';
import { sichtbareMitteilung } from './Portal';
import { Link, usePfad } from '../router';
import { hatRecht, type Recht } from '../daten/rechte';
import type { Benutzer, Datenbestand } from '../daten/typen';
import { Suchfeld } from '../ui/Suche';
import type { Suchquelle } from '../daten/suche';

const PUNKTE: { pfad: string; text: string; recht: Recht; icon: typeof Mail; zahl?: (d: Datenbestand, b: Benutzer) => number }[] = [
  { pfad: '/admin', text: 'Verwaltung', recht: 'admin.zugang', icon: LayoutDashboard },
  { pfad: '/admin/postfach', text: 'Postfach', recht: 'email.senden', icon: Mailbox, zahl: (d) => ungelesenePost(d) },
  { pfad: '/admin/email', text: 'E-Mail', recht: 'email.senden', icon: Mail },
  { pfad: '/intern/mitteilungen', text: 'Mitteilungen', recht: 'intern.zugang', icon: Bell,
    zahl: (d, b) => d.mitteilungen.filter((m) => sichtbareMitteilung(m.an, b) && !m.gelesenVon.includes(b.id)).length },
  { pfad: '/admin/aufgaben', text: 'Aufgaben', recht: 'aufgaben.verwalten', icon: ListTodo,
    // wie im Menü: eigene (oder nicht zugeteilte) Aufgaben, die heute oder früher fällig sind
    zahl: (d, b) => d.aufgaben.filter((a) => !a.erledigt && (a.zustaendigId === b.id || !a.zustaendigId) && !!a.faellig && a.faellig <= new Date().toISOString().slice(0, 10)).length },
  { pfad: '/admin/mitglieder', text: 'Mitglieder', recht: 'mitglieder.verwalten', icon: IdCard },
  { pfad: '/admin/benutzer', text: 'Benutzer & Rollen', recht: 'benutzer.verwalten', icon: UserCog },
  { pfad: '/admin/termine', text: 'Termine', recht: 'termine.verwalten', icon: CalendarDays },
  { pfad: '/admin/finanzen', text: 'Finanzen', recht: 'finanzen.verwalten', icon: Wallet },
  { pfad: '/admin/formulare', text: 'Anträge', recht: 'formulare.verwalten', icon: Inbox },
  { pfad: '/admin/hilfe', text: 'Hilfe', recht: 'admin.zugang', icon: CircleHelp },
];

export function Schnellleiste({ d, b, quelle }: { d: Datenbestand; b: Benutzer; quelle: Suchquelle[] }) {
  const pfad = usePfad();
  const punkte = PUNKTE.filter((p) => hatRecht(b, p.recht, d));
  return (
    <div className="mb-4 flex items-center gap-2 rounded-2xl bg-white p-2 ring-1 ring-slate-200">
      <nav aria-label="Schnellzugriff" className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
        {punkte.map((p) => {
          const an = pfad === p.pfad || (p.pfad !== '/admin' && pfad.startsWith(p.pfad + '/'));
          const n = p.zahl?.(d, b) ?? 0;
          return (
            <Link key={p.pfad} to={p.pfad} aria-current={an ? 'page' : undefined}
              className={`flex min-h-14 min-w-16 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-xs font-semibold ${an ? 'bg-primaer text-white' : 'text-slate-700 hover:bg-slate-100'}`}>
              <span className="relative">
                <p.icon className="h-5 w-5" aria-hidden />
                {!!n && <span className={`absolute -right-2.5 -top-1.5 min-w-4 rounded-full px-1 text-center text-[10px] font-bold leading-4 ${an ? 'bg-white text-primaer' : 'bg-rose-600 text-white'}`}>{n > 99 ? '99+' : n}</span>}
              </span>
              <span className="whitespace-nowrap">{p.text}{n ? <span className="sr-only"> ({n})</span> : null}</span>
            </Link>
          );
        })}
      </nav>
      <Suchfeld quelle={quelle} beschriftung="Verwaltung durchsuchen" />
    </div>
  );
}
