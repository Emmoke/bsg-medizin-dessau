// Zugangsdaten des Vereinspostfachs für die GitHub-Jobs (posteingang.mjs, postausgang.mjs).
// Vorrang hat die Einrichtung im Portal (Verwaltung → Postfach → Verbindung): Server und Adresse in meta/verein.emailKonto,
// das Passwort in geheim/postfach (nur schreibbar, im Browser nie lesbar). Sonst gelten die GitHub-Secrets
// VEREIN_SMTP_ADRESSE, VEREIN_SMTP_PASSWORT, VEREIN_SMTP_SERVER, VEREIN_IMAP_SERVER.
export function imapAusSmtp(smtp) {
  return /^smtp\./.test(smtp || '') ? smtp.replace(/^smtp\./, 'imap.') : 'imap.ionos.de';
}

export async function kontoLesen(db, e = process.env) {
  const verein = (await db.doc('meta/verein').get()).data() ?? {};
  const k = verein.emailKonto ?? {};
  const geheim = (await db.doc('geheim/postfach').get()).data() ?? {};
  const portal = !!(k.adresse && geheim.passwort);
  const smtpServer = (portal ? k.smtpServer : e.VEREIN_SMTP_SERVER) || 'smtp.gmail.com';
  return {
    verein, quelle: portal ? 'portal' : 'github',
    adresse: portal ? k.adresse : e.VEREIN_SMTP_ADRESSE,
    passwort: portal ? geheim.passwort : e.VEREIN_SMTP_PASSWORT,
    name: k.name || verein.emailEinstellungen?.absenderName || verein.name || 'Verein',
    smtpServer, smtpPort: Number((portal && k.smtpPort) || 465),
    imapServer: (portal ? k.imapServer : e.VEREIN_IMAP_SERVER) || imapAusSmtp(smtpServer),
    imapPort: Number((portal && k.imapPort) || 993),
    abruf: k.abruf !== false,
  };
}

// Ortszeit Deutschland im Format des Portals (JJJJ-MM-TTTHH:MM)
export const ortszeit = (d = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(d).replace(' ', 'T');
