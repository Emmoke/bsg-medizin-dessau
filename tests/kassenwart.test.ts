import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kassenwartWechsel } from '../src/daten/kassenwart.ts';
import { hatRecht, rechteErgaenzen, STANDARD_RECHTE, type Rolle } from '../src/daten/rechte.ts';
import type { Benutzer, Verein } from '../src/daten/typen.ts';

function konto(id: string, rolle: Rolle, extra: Partial<Benutzer> = {}): Benutzer {
  const [vorname, nachname] = id === 'alt' ? ['Heike', 'Krause'] : id === 'neu' ? ['Tim', 'Fischer'] : ['Vorstand', 'Person'];
  return { id, vorname, nachname, email: `${id}@verein.de`, rolle, mannschaftIds: [], passwortHash: '', aktiv: true, ...extra };
}

test('Mitglied wird Kassenwart und bekommt Buchhaltung, die alte Rolle bleibt gemerkt', () => {
  const r = kassenwartWechsel([konto('alt', 'mitglied')], undefined, 'alt');
  assert.equal(r.benutzer.length, 1);
  assert.equal(r.benutzer[0].rolle, 'buchhaltung');
  assert.equal(r.benutzer[0].kassenwartAutomatisch, true);
  assert.equal(r.benutzer[0].rolleVorKassenwart, 'mitglied');
  assert.equal(r.name, 'Heike Krause');
  assert.match(r.protokoll, /Heike Krause/);
});

test('Wechsel nimmt nur dem automatischen Kassenwart die Rolle, eine extra Buchhaltung bleibt', () => {
  const alt = konto('alt', 'buchhaltung', { kassenwartAutomatisch: true, rolleVorKassenwart: 'trainer' });
  const extra = konto('extra', 'buchhaltung');
  const neu = konto('neu', 'redakteur');
  const r = kassenwartWechsel([alt, extra, neu], 'alt', 'neu');
  const zurueck = r.benutzer.find((b) => b.id === 'alt');
  const erhoben = r.benutzer.find((b) => b.id === 'neu');
  assert.equal(zurueck?.rolle, 'trainer');
  assert.equal(zurueck?.kassenwartAutomatisch, false);
  assert.equal(erhoben?.rolle, 'buchhaltung');
  assert.equal(erhoben?.kassenwartAutomatisch, true);
  assert.equal(erhoben?.rolleVorKassenwart, 'redakteur');
  assert.equal(r.benutzer.some((b) => b.id === 'extra'), false);
});

test('Vorstand und Admin behalten ihre Rolle, Abwählen setzt nur die automatische Rolle zurück', () => {
  const vorstand = konto('vorstand', 'vorstand');
  const admin = konto('admin', 'admin');
  assert.equal(kassenwartWechsel([vorstand], undefined, 'vorstand').benutzer.length, 0);
  assert.equal(kassenwartWechsel([admin], undefined, 'admin').benutzer.length, 0);
  const auto = konto('alt', 'buchhaltung', { kassenwartAutomatisch: true, rolleVorKassenwart: 'mitglied' });
  const weg = kassenwartWechsel([auto], 'alt', undefined);
  assert.equal(weg.benutzer[0].rolle, 'mitglied');
  assert.equal(weg.name, '');
  assert.equal(kassenwartWechsel([auto], 'alt', 'alt').benutzer.length, 0);
});

test('Verknüpftes Konto darf die Kasse, nicht die Mitgliederliste; fehlende Rolle Buchhaltung wird ergänzt', () => {
  const mitglied = konto('alt', 'mitglied');
  const verein = { finanzen: { kassenwartId: 'alt' }, rechte: {} } as Verein;
  assert.equal(hatRecht(mitglied, 'finanzen.verwalten', { verein }), true);
  assert.equal(hatRecht(mitglied, 'intern.zugang', { verein }), true);
  assert.equal(hatRecht(mitglied, 'mitglieder.verwalten', { verein }), false);
  assert.equal(hatRecht({ ...mitglied, aktiv: false }, 'finanzen.verwalten', { verein }), false);
  const rechte = rechteErgaenzen({} as Record<Rolle, never[]>, 4);
  assert.deepEqual(rechte.buchhaltung, STANDARD_RECHTE.buchhaltung);
  assert.equal(STANDARD_RECHTE.buchhaltung.includes('benutzer.verwalten'), false);
  assert.equal(STANDARD_RECHTE.buchhaltung.includes('finanzen.verwalten'), true);
});
