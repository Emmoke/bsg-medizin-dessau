// Verknüpft den Kassenwart in den Finanzeinstellungen mit einem Benutzerkonto.
// Das Konto erhält die Rolle „Buchhaltung“, sofern es nicht schon Vorstand, Admin
// oder eigenständig Buchhaltung ist. Beim Wechsel geht die automatische Rolle zurück.
import type { Rolle } from './rechte';
import type { Benutzer } from './typen';

const AUTOMATISCH: Rolle[] = ['mitglied', 'trainer', 'redakteur'];

export interface KassenwartWechsel {
  /** Konten, deren Rolle sich geändert hat */
  benutzer: Benutzer[];
  /** Anzeigename für Rechnungen, leer wenn kein Konto gewählt ist */
  name: string;
  protokoll: string;
}

function nameVon(b: Benutzer): string {
  return `${b.vorname} ${b.nachname}`.trim();
}

function zurueck(b: Benutzer): Benutzer {
  if (!b.kassenwartAutomatisch || b.rolle !== 'buchhaltung') return b;
  const vorher = AUTOMATISCH.includes(b.rolleVorKassenwart as Rolle) ? (b.rolleVorKassenwart as Rolle) : 'mitglied';
  return { ...b, rolle: vorher, kassenwartAutomatisch: false, rolleVorKassenwart: '' };
}

function erheben(b: Benutzer): Benutzer {
  // Admin, Vorstand und eigene Rollen (r-…) behalten ihre Rolle – das verknüpfte Konto bekommt die Kassenrechte trotzdem
  if (b.rolle !== 'buchhaltung' && !AUTOMATISCH.includes(b.rolle)) return b;
  if (b.rolle === 'buchhaltung' && !b.kassenwartAutomatisch) return b;
  if (b.rolle === 'buchhaltung' && b.kassenwartAutomatisch) return b;
  return { ...b, rolle: 'buchhaltung', kassenwartAutomatisch: true, rolleVorKassenwart: b.rolle };
}

/** Rechtewechsel beim Speichern der Finanzeinstellungen. Gleiche ID: keine Kontenänderung. */
export function kassenwartWechsel(liste: Benutzer[], bisherId: string | undefined, neueId: string | undefined): KassenwartWechsel {
  const alt = liste.find((b) => b.id === bisherId);
  const neu = liste.find((b) => b.id === neueId);
  if ((bisherId || '') === (neueId || '')) {
    return { benutzer: [], name: neu ? nameVon(neu) : '', protokoll: '' };
  }
  const geaendert: Benutzer[] = [];
  if (alt && alt.id !== neu?.id) {
    const zurueckgesetzt = zurueck(alt);
    if (zurueckgesetzt.rolle !== alt.rolle || zurueckgesetzt.kassenwartAutomatisch !== alt.kassenwartAutomatisch) geaendert.push(zurueckgesetzt);
  }
  if (neu) {
    const erhoben = erheben(neu);
    if (erhoben.rolle !== neu.rolle || erhoben.kassenwartAutomatisch !== neu.kassenwartAutomatisch) geaendert.push(erhoben);
  }
  const altName = alt ? nameVon(alt) : 'niemand';
  const neuName = neu ? nameVon(neu) : 'niemand';
  return {
    benutzer: geaendert,
    name: neu ? nameVon(neu) : '',
    protokoll: `Kassenwart gewechselt: ${altName} → ${neuName}`,
  };
}
