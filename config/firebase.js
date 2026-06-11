import admin from 'firebase-admin';
import logger from './logger.js';

let isInitialized = false;
let isDisabled = false;

function initFirebaseAdmin() {
  if (isInitialized || isDisabled) return;

  try {
    const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

    if (serviceAccountJson) {
      const serviceAccount = JSON.parse(serviceAccountJson);
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
      isInitialized = true;
      logger.info('[Firebase] Admin initialized from service account JSON env var');
      return;
    }

    logger.warn('[Firebase] Admin not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON to enable FCM.');
    isDisabled = true;
  } catch (err) {
    const detail = err.stack || err.message;
    logger.error(`[Firebase] Failed to initialize admin SDK: ${err.message}. ${detail}`);
    isDisabled = true;
  }
}

export function getFirebaseAdmin() {
  if (isDisabled) return null;
  if (!isInitialized) initFirebaseAdmin();
  return isInitialized ? admin : null;
}
