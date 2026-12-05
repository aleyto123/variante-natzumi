import assert from "node:assert/strict";
import test from "node:test";
import { validateImage } from "../media.js";

test("accepts images with matching JPEG, PNG, and WebP signatures", () => {
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const webp = Buffer.alloc(12);
  webp.write("RIFF", 0, "ascii");
  webp.write("WEBP", 8, "ascii");

  assert.equal(validateImage({ mimetype: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff]) }), "jpg");
  assert.equal(validateImage({ mimetype: "image/png", buffer: png }), "png");
  assert.equal(validateImage({ mimetype: "image/webp", buffer: webp }), "webp");
});

test("rejects unsupported image types and mismatched file contents", () => {
  assert.throws(
    () => validateImage({ mimetype: "image/svg+xml", buffer: Buffer.from("<svg/>") }),
    { status: 415 },
  );
  assert.throws(
    () => validateImage({ mimetype: "image/png", buffer: Buffer.from([0xff, 0xd8, 0xff]) }),
    { status: 415 },
  );
});
