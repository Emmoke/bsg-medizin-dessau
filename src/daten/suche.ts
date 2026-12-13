// Stichwortsuche: Teiltreffer, Umlaute in beide Richtungen (müller, mueller, muller).

export interface Suchquelle {
  id: string;
  gruppe: string;
  titel: string;
  text: string;
  pfad: string;
}

export interface Suchtreffer {
  id: string;
  gruppe: string;
  titel: string;
  pfad: string;
}

function formen(roh: string): string[] {
  const klein = roh.toLowerCase();
  const basis = klein.normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss');
  const ausgeschrieben = klein.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').normalize('NFD').replace(/\p{M}/gu, '');
  return [...new Set([basis, ausgeschrieben])].map((s) => s.replace(/[^a-z0-9]+/g, ' ').trim()).filter(Boolean);
}

function tokenPasst(token: string, hay: string[]): boolean {
  const such = formen(token);
  return such.some((t) => hay.some((h) => h.includes(t)));
}

/** Leere und einbuchstabige Anfragen liefern nichts. Alle Wörter müssen vorkommen. */
export function suche(anfrage: string, quelle: Suchquelle[], grenze = 24): Suchtreffer[] {
  const tokens = anfrage.trim().split(/\s+/).filter((t) => formen(t).some((f) => f.length >= 2));
  if (!tokens.length) return [];
  const gewertet = quelle.flatMap((eintrag) => {
    const hay = formen(`${eintrag.titel} ${eintrag.text}`);
    if (!tokens.every((t) => tokenPasst(t, hay))) return [];
    const titel = formen(eintrag.titel);
    const bonus = tokens.every((t) => tokenPasst(t, titel)) ? 2 : 0;
    return [{ eintrag, punkte: tokens.length + bonus }];
  });
  gewertet.sort((a, b) => b.punkte - a.punkte || a.eintrag.titel.localeCompare(b.eintrag.titel, 'de'));
  const jeGruppe = new Map<string, number>();
  const aus: Suchtreffer[] = [];
  for (const { eintrag } of gewertet) {
    const n = jeGruppe.get(eintrag.gruppe) ?? 0;
    if (n >= 6) continue;
    jeGruppe.set(eintrag.gruppe, n + 1);
    aus.push({ id: eintrag.id, gruppe: eintrag.gruppe, titel: eintrag.titel, pfad: eintrag.pfad });
    if (aus.length >= grenze) break;
  }
  return aus;
}
