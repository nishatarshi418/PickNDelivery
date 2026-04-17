const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v1: uuidv1 } = require('uuid');

exports.memoryUploader = multer({ storage: multer.memoryStorage() });

// exports.uploader = (folder) => {
//   // Ensure folder exists
//   if (!fs.existsSync(folder)) {
//     fs.mkdirSync(folder, { recursive: true });
//   }

//   let storage = multer.diskStorage({
//     destination: (req, file, cb) => cb(null, folder),
//     filename: (req, file, cb) => cb(null, uuidv1() + path.extname(file.originalname))
//   });

//   return multer({ storage: storage });
// };

exports.upload = (folderPath) => {
  try {
    // Ensure folder exists
    if (!fs.existsSync(folderPath)) {
      fs.mkdirSync(folderPath, { recursive: true });
    }

    let storage = multer.diskStorage({
      destination: function (req, file, cb) {
        cb(null, folderPath);
      },
      filename: function (req, file, cb) {
        cb(null, uuidv1() + path.extname(file.originalname));
      }
    });
    return multer({ storage: storage });
  } catch (err) {
    throw err; // Let the error handler catch this
  }
};

