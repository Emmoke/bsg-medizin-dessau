// Zwei-Faktor-Dienst. Wird von firebase.yml NICHT veröffentlicht (der Workflow deployt nur Hosting und Firestore-Regeln).
// Notfall- und E-Mail-Codes liegen nur als SHA-256 vor. Ein E-Mail-Code ist der schwächere Ersatz.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { createHash } = require('crypto');

initializeApp();

const REGION = 'europe-west3';
const MAX = 5;
const ZEHN_MINUTEN = 10 * 60 * 1000;

function hash(art, code) {
  const norm = art === 'email' ? String(code).replace(/\s/g, '') : String(code).replace(/[\s-]/g, '').toLowerCase();
  return createHash('sha256').update(`${art}:${norm}`).digest('hex');
}

function jetzt() {
  const d = new Date();
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`;
}

async function protokoll(db, wer, aktion) {
  const id = `p${Date.now().toString(36)}`;
  await db.collection('protokoll').doc(id).set({ id, zeit: jetzt(), wer, aktion });
}

async function faktorLeeren(uid) {
  const user = await getAuth().getUser(uid);
  if (!user.multiFactor?.enrolledFactors?.length) return;
  await getAuth().updateUser(uid, { multiFactor: { enrolledFactors: [] } });
}

async function benutzerNachEmail(db, email) {
  const treffer = await db.collection('benutzer').where('email', '==', email).limit(1).get();
  return treffer.empty ? null : treffer.docs[0];
}

exports.notfallcode = onCall({ region: REGION }, async (req) => {
  const email = String(req.data?.email || '').trim().toLowerCase();
  const code = String(req.data?.code || '');
  if (!email || !code) throw new HttpsError('invalid-argument', 'E-Mail und Notfallcode angeben.');
  const db = getFirestore();
  const doc = await benutzerNachEmail(db, email);
  if (!doc) throw new HttpsError('invalid-argument', 'Notfallcode stimmt nicht oder wurde schon benutzt.');
  const daten = doc.data();
  const versuche = daten.notfallVersuche || 0;
  if (versuche >= MAX) throw new HttpsError('resource-exhausted', 'Zu viele Versuche. Bitte einen Administrator bitten.');
  const liste = Array.isArray(daten.notfallcodes) ? daten.notfallcodes : [];
  const index = liste.findIndex((e) => e && !e.benutzt && e.hash === hash('notfall', code));
  if (index < 0) {
    await doc.ref.update({ notfallVersuche: versuche + 1 });
    throw new HttpsError('invalid-argument', 'Notfallcode stimmt nicht oder wurde schon benutzt.');
  }
  liste[index] = { hash: liste[index].hash, benutzt: true };
  const uid = daten.id || doc.id;
  await doc.ref.update({ notfallcodes: liste, notfallVersuche: 0, zweiFaktorEingerichtet: false });
  await faktorLeeren(uid);
  const name = `${daten.vorname || ''} ${daten.nachname || ''}`.trim() || email;
  await protokoll(db, name, `Anmeldung mit Notfallcode: ${name}. Die Authenticator-App muss neu eingerichtet werden.`);
  return { ok: true };
});

exports.emailCode = onCall({ region: REGION }, async (req) => {
  const email = String(req.data?.email || '').trim().toLowerCase();
  if (!email) throw new HttpsError('invalid-argument', 'E-Mail angeben.');
  const db = getFirestore();
  const doc = await benutzerNachEmail(db, email);
  if (!doc || !doc.data().zweiFaktorEingerichtet) return { ok: true };
  const daten = doc.data();
  const klartext = String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');
  await doc.ref.update({ emailCode: { hash: hash('email', klartext), ablauf: Date.now() + ZEHN_MINUTEN, versuche: 0 } });
  const id = `m${Date.now().toString(36)}`;
  await db.collection('postausgang').doc(id).set({
    id, datum: jetzt(), autor: 'Portal', art: 'Zwei-Faktor-Code', status: 'warteschlange',
    an: [{ email, name: `${daten.vorname || ''} ${daten.nachname || ''}`.trim() }],
    betreff: 'Dein Anmeldecode',
    text: `Dein Code lautet ${klartext}. Er gilt 10 Minuten. Ein Code per E-Mail ist schwächer als die Authenticator-App. Wenn du ihn nicht angefordert hast, ignoriere diese Mail.`,
  });
  return { ok: true };
});

exports.emailCodePruefen = onCall({ region: REGION }, async (req) => {
  const email = String(req.data?.email || '').trim().toLowerCase();
  const code = String(req.data?.code || '');
  const db = getFirestore();
  const doc = await benutzerNachEmail(db, email);
  const falsch = () => { throw new HttpsError('invalid-argument', 'E-Mail-Code stimmt nicht oder ist abgelaufen.'); };
  if (!doc) falsch();
  const eintrag = doc.data().emailCode;
  if (!eintrag?.hash) falsch();
  if (Date.now() > eintrag.ablauf) falsch();
  if ((eintrag.versuche || 0) >= MAX) throw new HttpsError('resource-exhausted', 'Zu viele Versuche. Bitte einen neuen E-Mail-Code anfordern.');
  if (eintrag.hash !== hash('email', code)) {
    await doc.ref.update({ emailCode: { ...eintrag, versuche: (eintrag.versuche || 0) + 1 } });
    falsch();
  }
  const uid = doc.data().id || doc.id;
  await doc.ref.update({ emailCode: FieldValue.delete(), zweiFaktorEingerichtet: false, notfallVersuche: 0 });
  await faktorLeeren(uid);
  const name = `${doc.data().vorname || ''} ${doc.data().nachname || ''}`.trim() || email;
  await protokoll(db, name, `Anmeldung mit E-Mail-Code: ${name}. Die Authenticator-App muss neu eingerichtet werden.`);
  return { ok: true };
});

exports.zweiFaktorZuruecksetzen = onCall({ region: REGION }, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Nicht angemeldet.');
  const uid = String(req.data?.uid || '');
  if (!uid || uid === req.auth.uid) throw new HttpsError('invalid-argument', 'Anderes Benutzerkonto angeben.');
  const db = getFirestore();
  const adminDoc = await db.collection('benutzer').doc(req.auth.uid).get();
  const adminDaten = adminDoc.data();
  if (!adminDaten || adminDaten.rolle !== 'admin' || adminDaten.aktiv !== true) throw new HttpsError('permission-denied', 'Nur Administratoren können den zweiten Faktor zurücksetzen.');
  const ziel = await db.collection('benutzer').doc(uid).get();
  if (!ziel.exists) throw new HttpsError('not-found', 'Benutzer nicht gefunden.');
  const z = ziel.data();
  await ziel.ref.update({ zweiFaktorEingerichtet: false, notfallcodes: [], notfallVersuche: 0, emailCode: FieldValue.delete() });
  await faktorLeeren(uid);
  const wer = `${adminDaten.vorname || ''} ${adminDaten.nachname || ''}`.trim() || adminDaten.email || req.auth.uid;
  const wen = `${z.vorname || ''} ${z.nachname || ''}`.trim() || z.email || uid;
  await protokoll(db, wer, `Zwei-Faktor zurückgesetzt für ${wen} durch ${wer}`);
  return { ok: true };
});
