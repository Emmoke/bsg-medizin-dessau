// Posteingang abholen (läuft im GitHub-Job „Postausgang verschicken“ alle 10 Minuten, vor dem Versand):
// liest neue E-Mails aus dem Vereinspostfach per IMAP und legt sie in Firestore „posteingang“ ab. Im Portal sehen
// sie alle mit dem Recht „E-Mail senden“ unter Verwaltung → Postfach und können sie beantworten (über den Postausgang).
// Die Mails bleiben im Postfach beim Anbieter unverändert (nur gelesen, nicht verschoben oder als gelesen markiert).
// Anhänge bis 700 KB werden in „postanhaenge“ abgelegt (nur mit „E-Mail senden“ lesbar), größere nur mit Namen.
// Zugangsdaten: aus dem Portal (Postfach → Verbindung) oder GitHub-Secrets, siehe postfach-konto.mjs.
import admin from 'firebase-admin';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { createHash } from 'node:crypto';
import { kontoLesen, ortszeit } from './postfach-konto.mjs';

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_DIENSTKONTO)) });
const db = admin.firestore();
const metaRef = db.doc('meta/postfach');
const konto = await kontoLesen(db);
if (!konto.adresse || !konto.passwort || !konto.abruf) {
  console.log('Posteingang: nicht eingerichtet oder Abruf ausgeschaltet – nichts zu tun.');
  process.exit(0);
}

const kurz = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const adresse = (a) => [].concat(a ?? []).flatMap((x) => x.value ?? []).map((x) => (x.name ? `${x.name} <${x.address}>` : x.address)).join(', ');
const MAX_JE_LAUF = 60, MAX_GROESSE = 15 * 1024 * 1024, MAX_ANHANG = 700 * 1024, TAGE_ANFANG = 30, AUFBEWAHREN_TAGE = 365;
const client = new ImapFlow({ host: konto.imapServer, port: konto.imapPort, secure: true, auth: { user: konto.adresse, pass: konto.passwort }, logger: false });

try {
  await client.connect();
  const lock = await client.getMailboxLock('INBOX');
  try {
    const stand = (await metaRef.get()).data() ?? {};
    const uidValidity = String(client.mailbox.uidValidity);
    // anderes Postfach eingerichtet → von vorn beginnen
    const gleich = stand.uidValidity === uidValidity && stand.konto === konto.adresse;
    let letzte = gleich ? Number(stand.letzteUid || 0) : 0;
    // Erster Lauf: nur die letzten 30 Tage holen
    const uids = letzte
      ? (await client.search({ uid: `${letzte + 1}:*` }, { uid: true })).filter((u) => u > letzte)
      : await client.search({ since: new Date(Date.now() - TAGE_ANFANG * 864e5) }, { uid: true });
    let neu = 0;
    for (const uid of uids.sort((a, b) => a - b).slice(0, MAX_JE_LAUF)) {
      const m = await client.fetchOne(String(uid), { source: true, size: true }, { uid: true });
      letzte = Math.max(letzte, uid);
      if (!m?.source || m.size > MAX_GROESSE) continue;
      const p = await simpleParser(m.source);
      const messageId = p.messageId || `uid-${uidValidity}-${uid}`;
      const id = 'm' + createHash('sha256').update(messageId).digest('hex').slice(0, 24);
      const ref = db.collection('posteingang').doc(id);
      if ((await ref.get()).exists) continue;
      const von = p.from?.value?.[0] ?? {};
      const text = String(p.text || (p.html ? String(p.html).replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, '').replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ') : '')).slice(0, 20000);
      const anhaenge = [];
      for (const [i, a] of (p.attachments ?? []).filter((a) => a.contentDisposition !== 'inline').slice(0, 20).entries()) {
        const eintrag = { name: kurz(a.filename || `Anhang ${i + 1}`, 200), groesse: a.size || 0 };
        if (a.content && a.size <= MAX_ANHANG) {
          const aid = `${id}-${i}`;
          await db.collection('postanhaenge').doc(aid).set({ d: `data:${a.contentType || 'application/octet-stream'};base64,${a.content.toString('base64')}`, name: eintrag.name, mail: id });
          eintrag.id = aid;
        }
        anhaenge.push(eintrag);
      }
      await ref.set({
        id, datum: ortszeit(p.date ?? new Date()), von: kurz(von.name || von.address, 120), vonAdresse: kurz(von.address, 200).toLowerCase(),
        an: kurz(adresse(p.to), 500), ...(p.cc ? { cc: kurz(adresse(p.cc), 500) } : {}), betreff: kurz(p.subject || '(ohne Betreff)', 300), text,
        vorschau: kurz(text.replace(/^>.*$/gm, ''), 160), gelesen: false, messageId: kurz(messageId, 500),
        ...(p.references ? { referenzen: kurz([].concat(p.references).join(' '), 2000) } : {}),
        ...(p.replyTo?.value?.[0]?.address ? { antwortAn: kurz(p.replyTo.value[0].address, 200).toLowerCase() } : {}),
        anhaenge,
      });
      neu++;
    }
    await metaRef.set({ uidValidity, konto: konto.adresse, letzteUid: letzte, letzterAbruf: ortszeit(), fehler: admin.firestore.FieldValue.delete() }, { merge: true });
    console.log(`Posteingang: ${neu} neue E-Mail(s)`);
  } finally { lock.release(); }
  await client.logout();
} catch (f) {
  console.error('Posteingang konnte nicht abgeholt werden:', f.message);
  await metaRef.set({ letzterAbruf: ortszeit(), fehler: String(f.responseText || f.message || f).slice(0, 300) }, { merge: true }).catch(() => {});
  process.exitCode = 1;
}

// Datensparsam: Mails im Portal nach 12 Monaten löschen (im Postfach beim Anbieter bleiben sie, bis der Verein sie dort löscht)
const grenze = ortszeit(new Date(Date.now() - AUFBEWAHREN_TAGE * 864e5));
const alt = await db.collection('posteingang').where('datum', '<', grenze).limit(200).get();
for (const d of alt.docs) {
  for (const a of d.data().anhaenge ?? []) if (a.id) await db.doc(`postanhaenge/${a.id}`).delete();
  await d.ref.delete();
}
if (alt.size) console.log(`${alt.size} alte E-Mail(s) aus dem Portal entfernt`);
