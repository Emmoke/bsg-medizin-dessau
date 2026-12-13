import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suche, type Suchquelle } from '../src/daten/suche.ts';
import { indexBauen } from '../src/daten/suchindex.ts';
import { HILFE } from '../src/daten/hilfe.ts';

const quelle: Suchquelle[] = [
  { id: '1', gruppe: 'Abteilungen', titel: 'Badminton', text: 'halle', pfad: '/mannschaften/badminton' },
  { id: '2', gruppe: 'Seiten', titel: 'Mitglied werden', text: 'antrag formular', pfad: '/mitglied-werden' },
  { id: '3', gruppe: 'Mitglieder', titel: 'Müller, Anna', text: 'Badminton anna@example.com', pfad: '/admin/mitglieder' },
  { id: '4', gruppe: 'Hilfe', titel: 'Kasse', text: 'rechnungen beiträge', pfad: '/admin/hilfe#finanzen' },
];

test('Teilsuche und Umlaute in beide Richtungen', () => {
  assert.equal(suche('badm', quelle)[0]?.titel, 'Badminton');
  assert.equal(suche('mueller', quelle).some((t) => t.titel.startsWith('Müller')), true);
  assert.equal(suche('muller', quelle).some((t) => t.titel.startsWith('Müller')), true);
  assert.equal(suche('für', [{ id: 'x', gruppe: 'Seiten', titel: 'Trainingszeiten', text: 'für alle', pfad: '/' }]).length, 1);
});

test('Alle Wörter müssen passen, kurze Anfrage bleibt leer', () => {
  assert.equal(suche('a', quelle).length, 0);
  assert.equal(suche('anna badminton', quelle).every((t) => t.gruppe === 'Mitglieder'), true);
  const gruppen = new Set(suche('badminton', quelle).map((t) => t.gruppe));
  assert.equal(gruppen.has('Abteilungen'), true);
});

test('Mitglieder landen nur im Index, wenn sie ausdrücklich übergeben werden', () => {
  const ohne = indexBauen({ seiten: [], mannschaften: [], news: [], termine: [], dokumente: [], hilfe: [], funktionen: [], mitglieder: null });
  assert.equal(ohne.some((e) => e.gruppe === 'Mitglieder'), false);
  const mit = indexBauen({
    seiten: [], mannschaften: [{ id: 'b', name: 'Badminton', sportart: 'Badminton', kurz: 'BA' }], news: [], termine: [], dokumente: [], hilfe: [], funktionen: [],
    mitglieder: [{ id: 'm', vorname: 'Anna', nachname: 'Beispiel', abteilung: 'Badminton', email: 'anna.beispiel@example.com' }],
  });
  assert.equal(suche('beispiel', mit)[0]?.gruppe, 'Mitglieder');
  assert.match(suche('beispiel', mit)[0]?.titel ?? '', /Beispiel/);
});

test('Hilfe beschreibt keine nicht vorhandene Import-Funktion und jede Verwaltung hat Schritte', () => {
  assert.equal(HILFE.some((a) => /excel-import/i.test(a.titel + a.was)), false);
  const verwaltung = HILFE.filter((a) => a.ziel === 'verwaltung');
  assert.ok(verwaltung.length >= 10);
  for (const a of HILFE) {
    assert.ok(a.schritte.length >= 2 && a.schritte.length <= 4, a.id);
    assert.ok(a.was.length > 10 && a.wofuer.length > 10, a.id);
  }
  // Eingehende Mail gibt es jetzt im Portal-Postfach – die Hilfe muss dorthin verweisen
  assert.equal(HILFE.find((a) => a.id === 'email')?.was.includes('„Postfach“'), true);
  assert.equal(HILFE.find((a) => a.id === 'postfach')?.pfad, '/admin/postfach');
});
