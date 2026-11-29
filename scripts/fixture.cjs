const zlib = require("node:zlib");
function crc32(b) {
  let crc = -1;
  for (const n of b) {
    crc ^= n;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ -1) >>> 0;
}
function chunk(type, data) {
  const t = Buffer.from(type),
    len = Buffer.alloc(4),
    crc = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}
function png() {
  const w = 480,
    h = 270,
    raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    const row = y * (w * 4 + 1);
    for (let x = 0; x < w; x++) {
      const n = row + 1 + x * 4,
        band = Math.floor(x / 120),
        palette = [
          [27, 43, 36],
          [71, 101, 82],
          [139, 173, 149],
          [211, 227, 216],
        ][band],
        f = 0.8 + 0.2 * (1 - y / h);
      raw[n] = Math.round(palette[0] * f);
      raw[n + 1] = Math.round(palette[1] * f);
      raw[n + 2] = Math.round(palette[2] * f);
      raw[n + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
module.exports = { png };
