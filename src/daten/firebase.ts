// Verbindung zu Firebase (Projekt bsg-medizin-dessau). Die Web-Konfiguration ist öffentlich – geschützt werden die Daten
// durch die Anmeldung und die Sicherheitsregeln (firestore.rules).
import { initializeApp, deleteApp } from 'firebase/app';
import { browserLocalPersistence, createUserWithEmailAndPassword, getAuth, initializeAuth, signOut } from 'firebase/auth';
import { clearIndexedDbPersistence, initializeFirestore, memoryLocalCache } from 'firebase/firestore';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, ReCaptchaV3Provider } from 'firebase/app-check';
import { getStorage } from 'firebase/storage';

export const FIREBASE_KONFIG = {
  apiKey: 'AIzaSyB5ZmoOi68Ujr46AKUSdKFOHt7pOMFzcoI',
  authDomain: 'bsg-medizin-dessau.firebaseapp.com',
  projectId: 'bsg-medizin-dessau',
  storageBucket: 'bsg-medizin-dessau.firebasestorage.app',
  messagingSenderId: '401994289433',
  appId: '1:401994289433:web:72842c9a11a378c4e67588',
};

export const app = initializeApp(FIREBASE_KONFIG);

// App Check (Schutz vor Bots/Missbrauch, Pflicht für den KI-Assistenten über Firebase AI Logic): aktiv, sobald beim
// Bauen ein reCAPTCHA-Websiteschlüssel gesetzt ist (VITE_APPCHECK, in GitHub als Variable APPCHECK_SCHLUESSEL).
// Standard: reCAPTCHA Enterprise (Firebase legt den Schlüssel selbst an); VITE_APPCHECK_V3=1 für einen reCAPTCHA-v3-Schlüssel.
export const APPCHECK_SCHLUESSEL: string = import.meta.env.VITE_APPCHECK ?? '';
if (APPCHECK_SCHLUESSEL && typeof window !== 'undefined') {
  const provider = import.meta.env.VITE_APPCHECK_V3 === '1' ? new ReCaptchaV3Provider(APPCHECK_SCHLUESSEL) : new ReCaptchaEnterpriseProvider(APPCHECK_SCHLUESSEL);
  initializeAppCheck(app, { provider, isTokenAutoRefreshEnabled: true });
}

/** Firebase Storage für große Bilder/Dateien – nur mit Blaze-Tarif verfügbar, daher beim Bauen einschaltbar (VITE_STORAGE=1) */
export const STORAGE_AKTIV = import.meta.env.VITE_STORAGE === '1';
export const storage = STORAGE_AKTIV ? getStorage(app) : null;

export const auth = initializeAuth(app, { persistence: browserLocalPersistence });
// Kein dauerhafter Firestore-Zwischenspeicher im Browser (IndexedDB): Mitglieder- und Bankdaten sollen nach dem
// Schließen nicht auf dem Gerät bleiben. Öffentliche Inhalte puffert speicher.ts für schnelles Öffnen.
export const db = initializeFirestore(app, { localCache: memoryLocalCache(), ignoreUndefinedProperties: true });
// Alten Firestore-Zwischenspeicher früherer Versionen (IndexedDB) einmalig löschen
clearIndexedDbPersistence(db).catch(() => { /* nichts vorhanden */ });

/**
 * Neues Benutzerkonto anlegen, ohne den angemeldeten Admin abzumelden: dafür eine zweite, kurzlebige Firebase-Instanz.
 * Gibt die uid zurück (= Dokument-ID in "benutzer").
 */
export async function kontoAnlegen(email: string, passwort: string): Promise<string> {
  const zweit = initializeApp(FIREBASE_KONFIG, 'konto-' + Date.now());
  try {
    const a = getAuth(zweit);
    const k = await createUserWithEmailAndPassword(a, email, passwort);
    await signOut(a);
    return k.user.uid;
  } finally {
    await deleteApp(zweit);
  }
}

export function fehlerText(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  const texte: Record<string, string> = {
    'auth/invalid-credential': 'E-Mail oder Passwort stimmt nicht.',
    'auth/wrong-password': 'E-Mail oder Passwort stimmt nicht.',
    'auth/user-not-found': 'E-Mail oder Passwort stimmt nicht.',
    'auth/too-many-requests': 'Zu viele Versuche. Bitte später erneut versuchen.',
    'auth/email-already-in-use': 'Diese E-Mail ist bereits registriert.',
    'auth/weak-password': 'Das Passwort ist zu schwach (mind. 8 Zeichen).',
    'auth/operation-not-allowed': 'Die E-Mail-Anmeldung ist in Firebase noch nicht eingeschaltet (Authentication → Anmeldemethode → E-Mail/Passwort).',
    'auth/configuration-not-found': 'Firebase Authentication ist noch nicht gestartet (Konsole → Authentication → Jetzt starten).',
    'auth/requires-recent-login': 'Bitte einmal ab- und wieder anmelden und dann erneut versuchen.',
    'auth/network-request-failed': 'Keine Verbindung zum Server.',
    'auth/invalid-verification-code': 'Der Code stimmt nicht. Bitte den aktuellen 6-stelligen Code aus der App eingeben.',
    'auth/unverified-email': 'Bitte zuerst die E-Mail-Adresse bestätigen (Link im Postfach).',
    'auth/maximum-second-factor-count-exceeded': 'Es ist bereits ein zweiter Faktor eingerichtet.',
    'functions/not-found': 'Der Zwei-Faktor-Dienst ist noch nicht veröffentlicht. Bitte die Authenticator-App nutzen oder einen Administrator bitten.',
    'functions/unavailable': 'Der Zwei-Faktor-Dienst ist gerade nicht erreichbar.',
    'auth/admin-restricted-operation': 'Die Zwei-Faktor-Anmeldung ist in Firebase noch nicht freigeschaltet (siehe README: Identity Platform + TOTP).',
    'auth/operation-not-allowed-mfa': 'Zwei-Faktor-Anmeldung ist in Firebase noch nicht eingeschaltet (siehe README).',
    'auth/password-does-not-meet-requirements': 'Das Passwort erfüllt die Passwortrichtlinie nicht (mind. 10 Zeichen, Groß-/Kleinbuchstaben, Zahl).',
    'auth/firebase-app-check-token-is-invalid': 'Sicherheitsprüfung (App Check) fehlgeschlagen – bitte Seite neu laden.',
    'permission-denied': 'Keine Berechtigung für diese Aktion.',
  };
  return texte[code] ?? (e instanceof Error ? e.message : 'Unbekannter Fehler');
}
