import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMAIL_GUELTIG_MS, base32, codeHash, emailCodeErzeugen, emailCodePruefen, hotp, notfallcodePruefen, notfallcodesErzeugen, pflichtDarfAn, totpPruefen,
} from '../src/daten/zweiFaktorCodes.ts';

test('Notfallcodes werden nur gehasht behalten, sind einmalig und beim Neu-Erzeugen ungültig', () => {
  let n = 0;
  const erste = notfallcodesErzeugen(() => `code-${n++}-aaaa`);
  assert.equal(erste.klartext[0], 'code-0-aaaa');
  assert.notEqual(erste.eintraege[0].hash, 'code-0-aaaa');
  assert.equal(erste.eintraege[0].hash, codeHash('notfall', 'CODE-0-AAAA'));
  assert.equal(erste.eintraege.every((e) => !e.benutzt), true);
  const ok = notfallcodePruefen(erste.eintraege, 'code-0-aaaa', 0);
  assert.equal(ok.ok, true);
  if (!ok.ok) return;
  assert.equal(ok.eintraege[0].benutzt, true);
  const nochmal = notfallcodePruefen(ok.eintraege, 'code-0-aaaa', 0);
  assert.equal(nochmal.ok, false);
  const neu = notfallcodesErzeugen(() => 'zzzz-yyyy');
  assert.equal(notfallcodePruefen(neu.eintraege, 'code-0-aaaa', 0).ok, false);
  assert.equal(notfallcodePruefen(neu.eintraege, 'zzzz-yyyy', 0).ok, true);
});

test('Zu viele falsche Notfallcodes sperren', () => {
  const { eintraege } = notfallcodesErzeugen(() => 'abcd-efgh');
  let versuche = 0;
  for (let i = 0; i < 5; i++) {
    const r = notfallcodePruefen(eintraege, 'falsch-code', versuche);
    assert.equal(r.ok, false);
    if (!r.ok) versuche = r.versuche;
  }
  assert.equal(notfallcodePruefen(eintraege, 'abcd-efgh', versuche).ok, false);
});

test('E-Mail-Code ist kurzlebig, gehasht und nach fünf Versuchen gesperrt', () => {
  const { klartext, eintrag } = emailCodeErzeugen(1_000, () => '123456');
  assert.notEqual(eintrag.hash, '123456');
  assert.equal(eintrag.ablauf - 1_000, EMAIL_GUELTIG_MS);
  assert.equal(emailCodePruefen(eintrag, '123456', 1_000).ok, true);
  const falsch = emailCodePruefen(eintrag, '000000', 1_000);
  assert.equal(falsch.ok, false);
  if (falsch.ok || !falsch.eintrag) return;
  assert.equal(falsch.eintrag.versuche, 1);
  assert.equal(emailCodePruefen(eintrag, klartext, eintrag.ablauf + 1).ok, false);
  const voll = { ...eintrag, versuche: 5 };
  assert.match(emailCodePruefen(voll, '123456', 1_000).ok ? '' : (emailCodePruefen(voll, '123456', 1_000) as { fehler: string }).fehler, /neuen E-Mail-Code/);
});

test('Pflicht bleibt aus, solange der Admin keinen zweiten Faktor hat', () => {
  assert.equal(pflichtDarfAn(false), false);
  assert.equal(pflichtDarfAn(true), true);
});

test('TOTP entspricht dem RFC-6238-Vektor und dem eigenen Geheimnis', async () => {
  const key = new TextEncoder().encode('12345678901234567890');
  assert.equal(await hotp(key, 1), '287082');
  const secret = base32(key);
  assert.equal(await totpPruefen(secret, '287082', 59_000), true);
  assert.equal(await totpPruefen(secret, '000000', 59_000), false);
});
