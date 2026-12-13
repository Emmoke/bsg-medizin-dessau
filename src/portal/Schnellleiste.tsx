// Schnellzugriff in der Verwaltung: nur vorhandene Seiten, nur mit dem passenden Recht.
import { CalendarDays, CircleHelp, IdCard, Inbox, Mail, Wallet } from 'lucide-react';
import { Link, usePfad } from '../router';
import { hatRecht, type Recht } from '../daten/rechte';
import type { Benutzer, Datenbestand } from '../daten/typen';
import { Suchfeld } from '../ui/Suche';
import type { Suchquelle } from '../daten/suche';

const PUNKTE: { pfad: string; text: string; recht: Recht; icon: typeof Mail }[] = [
  { pfad: '/admin/email', text: 'E-Mail', recht: 'email.senden', icon: Mail },
  { pfad: '/admin/mitglieder', text: 'Mitglieder', recht: 'mitglieder.verwalten', icon: IdCard },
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
          const an = pfad === p.pfad || pfad.startsWith(p.pfad + '/');
          return (
            <Link key={p.pfad} to={p.pfad} aria-current={an ? 'page' : undefined}
              className={`flex min-h-14 min-w-16 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-xs font-semibold ${an ? 'bg-primaer text-white' : 'text-slate-700 hover:bg-slate-100'}`}>
              <p.icon className="h-5 w-5" aria-hidden />
              {p.text}
            </Link>
          );
        })}
      </nav>
      <Suchfeld quelle={quelle} beschriftung="Verwaltung durchsuchen" />
    </div>
  );
}
