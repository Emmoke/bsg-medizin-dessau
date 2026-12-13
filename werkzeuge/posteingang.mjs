// Posteingang abholen (läuft im GitHub-Job „Postausgang verschicken“ alle 10 Minuten, vor dem Versand):
// liest neue E-Mails aus dem Vereinspostfach per IMAP und legt sie in Firestore „posteingang“ ab. Im Portal sehen
// sie alle mit dem Recht „E-Mail senden“ unter Verwaltung → Postfach und können sie beantworten (über den Postausgang).
// Die Mails bleiben im Postfach beim Anbieter unverändert (nur gelesen, nicht verschoben oder als gelesen markiert).
// Umgebung: FIREBASE_DIENSTKONTO (JSON), VEREIN_SMTP_ADRESSE, VEREIN_SMTP_PASSWORT (dasselbe Postfach),
// optional VEREIN_IMAP_SERVER (sonst aus VEREIN_SMTP_SERVER abgeleitet: smtp.… → imap.…, Standard imap.ionos.de).
import admin from 'firebase-admin';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { createHash } from 'node:crypto';

const e = process.env;
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(e.FIREBASE_DIENSTKONTO)) });
const db = admin.firestore();
const metaRef = db.doc('meta/postfach');

export function imapServer(env = e) {
  if (env.VEREIN_IMAP_SERVER) return env.VEREIN_IMAP_SERVER;
  const smtp = env.VEREIN_SMTP_SERVER || '';
  return /^smtp\./.test(smtp) ? smtp.replace(/^smtp\./, 'imap.') : 'imap.ionos.de';
}
// Ortszeit Deutschland im Format des Portals (JJJJ-MM-TTTHH:MM)
const ortszeit = (d) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(d).replace(' ', 'T');
const kurz = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const adresse = (a) => (a?.value ?? []).map((x) => (x.name ? `${x.name} <${x.address}>` : x.address)).join(', ');

const MAX_JE_LAUF = 60, MAX_GROESSE = 15 * 1024 * 1024, TAGE_ANFANG = 30, AUFBEWAHREN_TAGE = 365;
const client = new ImapFlow({ host: imapServer(), port: 993, secure: true, auth: { user: e.VEREIN_SMTP_ADRESSE, pass: e.VEREIN_SMTP_PASSWORT }, logger: false });

try {
  await client.connect();
  const lock = await client.getMailboxLock('INBOX');
  try {
    const stand = (await metaRef.get()).data() ?? {};
    const box = client.mailbox;
    const uidValidity = String(box.uidValidity);
    let letzte = stand.uidValidity === uidValidity ? Number(stand.letzteUid || 0) : 0;
    // Erster Lauf (oder Postfach neu angelegt): nur die letzten 30 Tage holen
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
      const text = String(p.text || (p.html ? String(p.html).replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' ') : '')).slice(0, 20000);
      await ref.set({
        id, datum: ortszeit(p.date ?? new Date()), von: kurz(von.name || von.address, 120), vonAdresse: kurz(von.address, 200).toLowerCase(),
        an: kurz(adresse(p.to), 500), ...(p.cc ? { cc: kurz(adresse(p.cc), 500) } : {}), betreff: kurz(p.subject || '(ohne Betreff)', 300), text,
        vorschau: kurz(text.replace(/^>.*$/gm, ''), 160), gelesen: false, messageId: kurz(messageId, 500),
        ...(p.references ? { referenzen: kurz([].concat(p.references).join(' '), 2000) } : {}),
        anhaenge: (p.attachments ?? []).filter((a) => a.contentDisposition !== 'inline').slice(0, 20).map((a) => ({ name: kurz(a.filename || 'Anhang', 200), groesse: a.size || 0 })),
      });
      neu++;
    }
    await metaRef.set({ uidValidity, letzteUid: letzte, letzterAbruf: ortszeit(new Date()), fehler: admin.firestore.FieldValue.delete() }, { merge: true });
    console.log(`Posteingang: ${neu} neue E-Mail(s)`);
  } finally { lock.release(); }
  await client.logout();
} catch (f) {
  console.error('Posteingang konnte nicht abgeholt werden:', f.message);
  await metaRef.set({ letzterAbruf: ortszeit(new Date()), fehler: String(f.message ?? f).slice(0, 300) }, { merge: true }).catch(() => {});
  process.exitCode = 1;
}

// Datensparsam: Mails im Portal nach 12 Monaten löschen (im Postfach beim Anbieter bleiben sie, bis der Verein sie dort löscht)
const grenze = ortszeit(new Date(Date.now() - AUFBEWAHREN_TAGE * 864e5));
const alt = await db.collection('posteingang').where('datum', '<', grenze).limit(200).get();
for (const d of alt.docs) await d.ref.delete();
if (alt.size) console.log(`${alt.size} alte E-Mail(s) aus dem Portal entfernt`);
