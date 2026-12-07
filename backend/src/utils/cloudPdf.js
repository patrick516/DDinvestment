// The official Cloudinary library
const cloudinary = require("cloudinary").v2;

// The same three values as the photo uploads
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

// Uploads a PDF (as a Buffer) to the reports folder and returns Cloudinary's answer
exports.uploadPdf = (buffer, publicId) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      // "raw" is how Cloudinary stores files that are not pictures. overwrite lets a day be saved again
      {
        resource_type: "raw",
        folder: "dd-investment/reports",
        public_id: publicId,
        overwrite: true,
      },
      (err, result) => (err ? reject(err) : resolve(result)),
    );
    stream.end(buffer);
  });
