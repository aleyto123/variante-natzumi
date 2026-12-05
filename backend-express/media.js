import { v2 as cloudinary } from "cloudinary";
import multer from "multer";
import { HttpError } from "./http.js";

const imageFormats = new Map([
  ["image/jpeg", { extension: "jpg", matches: (buffer) => buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff }],
  ["image/png", { extension: "png", matches: (buffer) => buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) }],
  ["image/webp", { extension: "webp", matches: (buffer) =>
    buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP" }],
]);

export function validateImage(file) {
  const format = imageFormats.get(file.mimetype);
  if (!format || !format.matches(file.buffer)) {
    throw new HttpError(415, "El archivo debe ser una imagen JPEG, PNG o WebP válida.");
  }
  return format.extension;
}

const parseImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 1, fieldSize: 10, fieldNameSize: 32 },
  fileFilter(_req, file, callback) {
    if (!imageFormats.has(file.mimetype)) {
      callback(new HttpError(415, "Solo se admiten imágenes JPEG, PNG o WebP."));
      return;
    }
    callback(null, true);
  },
}).single("file");

export function receiveImage(req, res, next) {
  parseImage(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        return next(new HttpError(413, "La imagen no puede superar los 10 MiB."));
      }
      return next(new HttpError(400, "El formulario de imagen no es válido."));
    }
    return next(error);
  });
}

function configureCloudinary() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new HttpError(503, "La carga de imágenes no está configurada.");
  }
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export async function uploadImage(buffer, format) {
  configureCloudinary();
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
      resource_type: "image",
      folder: "natzumi/products",
      allowed_formats: [format],
      overwrite: false,
    }, (error, result) => {
      if (error || !result?.secure_url || !result.public_id) {
        console.error("Cloudinary image upload failed:", error?.http_code ?? error?.name ?? "unknown");
        reject(new HttpError(502, "Cloudinary no pudo guardar la imagen."));
        return;
      }
      resolve({ url: result.secure_url, publicId: result.public_id });
    });
    stream.end(buffer);
  });
}

export async function deleteImage(publicId) {
  configureCloudinary();
  try {
    const result = await cloudinary.uploader.destroy(publicId, {
      resource_type: "image",
      invalidate: true,
    });
    if (result.result !== "ok" && result.result !== "not found") {
      console.error("Cloudinary image deletion failed:", result.result ?? "unknown");
      throw new HttpError(502, "Cloudinary no pudo eliminar la imagen.");
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error("Cloudinary image deletion failed:", error?.http_code ?? error?.name ?? "unknown");
    throw new HttpError(502, "Cloudinary no pudo eliminar la imagen.");
  }
}
