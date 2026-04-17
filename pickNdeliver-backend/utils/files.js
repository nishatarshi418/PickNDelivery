let multer = require('multer');
let fs = require('fs');
let path = require('path');
let { v4: uuidv4 } = require('uuid');


exports.uploader = (folderName) => {
    return multer({
        storage: multer.diskStorage({
            destination: function (req, file, cb) {
                const folderPath = path.join("uploads", folderName);
                if (!fs.existsSync(folderPath)) { fs.mkdirSync(folderPath, { recursive: true }); }
                cb(null, folderPath);
            },
            filename: function (req, file, cb) {
                const uniqueFilename = uuidv4() + path.extname(file.originalname);
                cb(null, uniqueFilename);
            },
        }),
    });
};
