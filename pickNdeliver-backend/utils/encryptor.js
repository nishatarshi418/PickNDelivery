let crypto_js = require("crypto-js");


const encrypt = (plainPassword) => {
  let finalEncPassword = crypto_js.AES.encrypt(plainPassword, process.env.PASSWORD_KEY).toString();
  return finalEncPassword;
}

const decrypt = (encryptedPassword) => {
  let decrytionLayer = crypto_js.AES.decrypt(encryptedPassword, process.env.PASSWORD_KEY);
  let finalDecrytionPassword = decrytionLayer.toString(crypto_js.enc.Utf8);
  return finalDecrytionPassword;
}

module.exports = { encrypt, decrypt };