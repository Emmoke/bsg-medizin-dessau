// Tests für eigene Rollen: Grundrolle (Art), Namen, IDs, Vorschläge und Rechteprüfung.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alleRollen, artVon, eigeneRollenSetzen, hatRecht, neueRollenId, rollenName, vorschlaegeFuer, ROLLEN_VORSCHLAEGE, type EigeneRolle } from '../src/daten/rechte.ts';
import type { Benutzer } from '../src/daten/typen.ts';

const eigene: Record<string, EigeneRolle> = {
  'r-kassenwart': { name: 'Kassenwart', art: 'vorstand', bereich: 'Vorstand', pos: 2 },
  'r-jugendwart': { name: 'Jugendwart', art: 'trainer', pos: 1 },
  'r-boese': { name: 'Böse', art: 'admin' as never },
};
const nutzer = (rolle: string): Benutzer => ({ id: 'u', vorname: 'A', nachname: 'B', email: 'a@b.de', rolle, mannschaftIds: [], passwortHash: '', aktiv: true });

test('Art: Grundrollen bleiben, eigene Rollen nach ihrer Art, nie Admin', () => {
  assert.equal(artVon('admin', eigene), 'admin');
  assert.equal(artVon('trainer', eigene), 'trainer');
  assert.equal(artVon('r-kassenwart', eigene), 'vorstand');
  assert.equal(artVon('r-jugendwart', eigene), 'trainer');
  assert.equal(artVon('r-boese', eigene), 'mitglied');
  assert.equal(artVon('r-unbekannt', eigene), 'mitglied');
});

test('Namen und Reihenfolge: Grundrollen zuerst, eigene nach Position', () => {
  assert.equal(rollenName('r-kassenwart', eigene), 'Kassenwart');
  assert.equal(rollenName('vorstand', eigene), 'Vorstand');
  const ids = alleRollen(eigene).map((r) => r.id);
  assert.deepEqual(ids.slice(0, 6), ['admin', 'vorstand', 'buchhaltung', 'trainer', 'redakteur', 'mitglied']);
  assert.ok(ids.indexOf('r-jugendwart') < ids.indexOf('r-kassenwart'));
  // gemeldete Rollen gelten auch ohne Parameter
  eigeneRollenSetzen(eigene);
  assert.equal(rollenName('r-jugendwart'), 'Jugendwart');
  assert.equal(artVon('r-jugendwart'), 'trainer');
  eigeneRollenSetzen(undefined);
  assert.equal(artVon('r-jugendwart'), 'mitglied');
});

test('Neue Rollen-ID: ohne Umlaute, eindeutig, nie eine Grundrolle', () => {
  assert.equal(neueRollenId('Schriftführer', []), 'r-schriftfuehrer');
  assert.equal(neueRollenId('Kassenwart', ['r-kassenwart']), 'r-kassenwart-2');
  assert.equal(neueRollenId('Inklusions- und Integrationsbeauftragte', []), 'r-inklusions-und-integrationsb');
  assert.match(neueRollenId('!!!', []), /^r-rolle/);
});

test('Vorschläge: Suche nach Name und Bereich, ohne vorhandene, Umlaute egal', () => {
  assert.ok(vorschlaegeFuer('kassen', []).some((v) => v.name === 'Kassenwart'));
  assert.ok(vorschlaegeFuer('kassen', []).some((v) => v.name === 'Kassenprüfer'));
  assert.ok(vorschlaegeFuer('schriftfuehrer', []).some((v) => v.name === 'Schriftführer'));
  assert.ok(vorschlaegeFuer('sport', []).length >= 5);
  assert.ok(!vorschlaegeFuer('kassen', ['Kassenwart']).some((v) => v.name === 'Kassenwart'));
  assert.equal(vorschlaegeFuer('', []).length, ROLLEN_VORSCHLAEGE.length);
  // kein Vorschlag macht jemanden zum Administrator oder gibt Benutzer-/Rechteverwaltung
  assert.ok(ROLLEN_VORSCHLAEGE.every((v) => (v.art as string) !== 'admin' && !v.rechte.includes('benutzer.verwalten') && !v.rechte.includes('rechte.verwalten')));
});

test('Rechte: eigene Rolle hat genau ihre Rechte, gelöschte Rolle nichts', () => {
  const verein = { rechte: { 'r-kassenwart': ['intern.zugang', 'admin.zugang', 'finanzen.verwalten'] } } as never;
  assert.equal(hatRecht(nutzer('r-kassenwart'), 'finanzen.verwalten', { verein }), true);
  assert.equal(hatRecht(nutzer('r-kassenwart'), 'benutzer.verwalten', { verein }), false);
  assert.equal(hatRecht(nutzer('r-geloescht'), 'intern.zugang', { verein }), false);
  assert.equal(hatRecht(nutzer('admin'), 'benutzer.verwalten', { verein }), true);
});

test('Buchhaltung und Kassenwart: feste Grundrolle, Konto-Verknüpfung gilt auch bei eigener Rolle', () => {
  assert.equal(artVon('buchhaltung', eigene), 'buchhaltung');
  const verein = { rechte: { 'r-kassenwart': ['intern.zugang'] }, finanzen: { kassenwartId: 'u' } } as never;
  // verknüpftes Kassenwart-Konto mit eigener Rolle bekommt trotzdem die Kassenrechte
  assert.equal(hatRecht(nutzer('r-kassenwart'), 'finanzen.verwalten', { verein }), true);
  assert.equal(hatRecht(nutzer('r-kassenwart'), 'mitglieder.verwalten', { verein }), false);
});

test('Kassenwart-Verknüpfung ändert eigene Rollen nicht (die Regeln würden das ablehnen)', async () => {
  const { kassenwartWechsel } = await import('../src/daten/kassenwart.ts');
  const w = kassenwartWechsel([nutzer('r-kassenwart')], undefined, 'u');
  assert.equal(w.benutzer.length, 0);
});
