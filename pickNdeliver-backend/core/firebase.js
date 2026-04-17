const firebase = require('firebase-admin');

var notificationAcc = require('../firebase_serviceAccountKey.json').notification;

const notification = () => {
  return firebase.initializeApp(
    {
      credential: firebase.credential.cert(notificationAcc)
    },
    'notification'
  );
};

module.exports = { notification };
