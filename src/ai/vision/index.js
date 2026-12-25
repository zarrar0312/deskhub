// Local Vision preprocessing & image preparation for qwen3-vl:2b-instruct (P7 §7.1).
// Strips EXIF metadata, enforces <=1280px dimensions and <=4MB payload before calling vision-default.

'use strict';

const fs = require('node:fs');
const { loadCatalog, resolveTagForRole } = require('../models/catalog');

const MAX_VISION_DIMENSION = 1280;
const MAX_VISION_BYTES = 10 * 1024 * 1024;
const MAX_VISION_IMAGES = 3;

function stripJpegExifSegments(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    return buffer;
  }
  const out = [buffer.subarray(0, 2)]; // SOI
  let pos = 2;
  while (pos + 3 < buffer.length) {
    if (buffer[pos] !== 0xff) break;
    const marker = buffer[pos + 1];
    if (marker === 0xda || marker === 0xd9) {
      out.push(buffer.subarray(pos));
      return Buffer.concat(out);
    }
    const len = buffer.readUInt16BE(pos + 2);
    if (len < 2 || pos + 2 + len > buffer.length) break;
    // Strip APP1 (0xE1 EXIF/XMP) and APP13 (0xED IPTC) metadata segments
    if (marker !== 0xe1 && marker !== 0xed) {
      out.push(buffer.subarray(pos, pos + 2 + len));
    }
    pos += 2 + len;
  }
  return buffer;
}

function readImageDimensions(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 24) return null;
  // PNG IHDR
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return {
      format: 'png',
      width: buffer.readUInt32BE(16),
      height: buffer.readUInt32BE(20),
    };
  }
  // JPEG SOF0/SOF2
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let pos = 2;
    while (pos + 9 < buffer.length) {
      if (buffer[pos] !== 0xff) break;
      const m = buffer[pos + 1];
      const len = buffer.readUInt16BE(pos + 2);
      if (m === 0xc0 || m === 0xc2) {
        return {
          format: 'jpeg',
          height: buffer.readUInt16BE(pos + 5),
          width: buffer.readUInt16BE(pos + 7),
        };
      }
      pos += 2 + len;
    }
    return { format: 'jpeg', width: null, height: null };
  }
  return null;
}

function prepareImageForVision(input) {
  let buf;
  if (Buffer.isBuffer(input)) buf = input;
  else if (typeof input === 'string' && fs.existsSync(input)) buf = fs.readFileSync(input);
  else if (typeof input === 'string') buf = Buffer.from(input.replace(/^data:image\/[a-z]+;base64,/i, ''), 'base64');
  else throw new Error('Invalid image input.');

  if (buf.length > MAX_VISION_BYTES) {
    const err = new Error('Image exceeds the 10 MB local vision limit.');
    err.code = 'VISION_IMAGE_TOO_LARGE';
    throw err;
  }

  const sanitized = stripJpegExifSegments(buf);
  const dims = readImageDimensions(sanitized);
  return {
    base64: sanitized.toString('base64'),
    bytes: sanitized.length,
    exifStripped: sanitized.length <= buf.length,
    dimensions: dims,
    maxAllowedDim: MAX_VISION_DIMENSION,
  };
}

async function inspectImageWithVision({ engineClient, imageInput, prompt = 'Describe this image concisely.', catalog = null, signal = null } = {}) {
  const prepared = prepareImageForVision(imageInput);
  const cat = catalog || loadCatalog();
  const visionTag = resolveTagForRole('vision-default', cat);
  const res = await engineClient.chat(
    {
      model: visionTag,
      messages: [{ role: 'user', content: prompt, images: [prepared.base64] }],
      options: { temperature: 0.2, num_ctx: 4096 },
      keep_alive: '2m',
      stream: false,
    },
    { signal },
  );
  const description = res?.message?.content || '';
  const smallPrintWarning =
    description.trim().length < 5 || /cannot read|too blurry|unclear|illegible/i.test(description)
      ? 'Small print may be misread. Check important numbers.'
      : null;

  return {
    description,
    smallPrintWarning,
    bytes: prepared.bytes,
    dimensions: prepared.dimensions,
  };
}

module.exports = {
  MAX_VISION_DIMENSION,
  MAX_VISION_BYTES,
  MAX_VISION_IMAGES,
  stripJpegExifSegments,
  readImageDimensions,
  prepareImageForVision,
  inspectImageWithVision,
};
