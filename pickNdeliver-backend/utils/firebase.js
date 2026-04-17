const admin = require("firebase-admin");

let serviceAccount;
try {
  serviceAccount = require("../firebase_serviceAccountKey.json");
} catch (e) {
  console.log("Firebase service account key not found, skipping Firebase initialization");
  serviceAccount = null;
}

if (serviceAccount) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
} else {
  // Initialize without credentials for development (limited functionality)
  admin.initializeApp();
}

module.exports = admin;