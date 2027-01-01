// Packs files into a ZIP. Pictures are already compressed, so they are only stored, which keeps
// this short. The format is described in PKWARE's APPNOTE.

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
const checksum = (bytes) => {
  let value = 0xffffffff;
  for (const byte of bytes) value = TABLE[(value ^ byte) & 0xff] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
};
/** Numbers with their size in bytes, lowest byte first. */
const pack = (...fields) => {
  const bytes = [];
  for (const [value, size] of fields) for (let i = 0; i < size; i++) bytes.push(Math.floor(value / 2 ** (8 * i)) & 0xff);
  return Uint8Array.from(bytes);
};

/**
 * @param files list of { name, bytes }
 * @param date  written into the ZIP as the time of every file
 */
export function createZip(files, date) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const day = (Math.max(0, date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const parts = [];
  const index = [];
  let position = 0;
  for (const { name, bytes } of files) {
    const path = new TextEncoder().encode(name);
    // Version 2.0, names in UTF-8, stored without compression
    const common = pack([20, 2], [0x0800, 2], [0, 2], [time, 2], [day, 2], [checksum(bytes), 4], [bytes.length, 4], [bytes.length, 4], [path.length, 2], [0, 2]);
    index.push(pack([0x02014b50, 4], [20, 2]), common, pack([0, 2], [0, 2], [0, 2], [0, 4], [position, 4]), path);
    parts.push(pack([0x04034b50, 4]), common, path, bytes);
    position += 4 + common.length + path.length + bytes.length;
  }
  const size = index.reduce((sum, part) => sum + part.length, 0);
  return new Blob([...parts, ...index, pack([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [position, 4], [0, 2])], { type: 'application/zip' });
}
