import {
  base64ToBytes,
  base64UrlToBytes,
  bytesToBase64,
  bytesToBase64Url,
  bytesToHex,
  bytesToUtf8,
  hexToBytes,
  utf8ByteLength,
  utf8ToBytes,
} from '../lib/utils/bytes';

describe('lib/utils/bytes', () => {
  it('round-trips UTF-8 strings including multi-byte characters', () => {
    const inputs = ['hello', 'Maize 🌽', 'Kilimani — Sukumawiki', ''];
    for (const s of inputs) {
      expect(bytesToUtf8(utf8ToBytes(s))).toBe(s);
    }
  });

  it('computes UTF-8 byte length matching Buffer.byteLength', () => {
    for (const s of ['abc', 'Maize 🌽', 'éèê', '']) {
      expect(utf8ByteLength(s)).toBe(Buffer.byteLength(s, 'utf8'));
    }
  });

  it('round-trips hex', () => {
    const bytes = utf8ToBytes('RillField 🔒');
    expect(bytesToUtf8(hexToBytes(bytesToHex(bytes)))).toBe('RillField 🔒');
  });

  it('matches Buffer hex encoding', () => {
    const bytes = utf8ToBytes('contract_abc123');
    expect(bytesToHex(bytes)).toBe(Buffer.from(bytes).toString('hex'));
  });

  it('decodes hex with 0x prefix and whitespace', () => {
    expect(bytesToHex(hexToBytes('0xDE AD BE EF'))).toBe('deadbeef');
  });

  it('round-trips standard base64', () => {
    const bytes = utf8ToBytes('ChirpStack payload ✓');
    expect(bytesToUtf8(base64ToBytes(bytesToBase64(bytes)))).toBe('ChirpStack payload ✓');
  });

  it('matches Buffer base64 encoding including padding', () => {
    const bytes = utf8ToBytes('abc');
    expect(bytesToBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'));
  });

  it('round-trips unpadded base64url', () => {
    const bytes = utf8ToBytes('{"p":{"v":1},"s":"sig"}');
    const url = bytesToBase64Url(bytes);
    expect(url).not.toMatch(/[+/=]/);
    expect(bytesToHex(base64UrlToBytes(url))).toBe(bytesToHex(bytes));
  });

  it('decodes base64url produced by Buffer', () => {
    const str = 'passport-token-payload-✓';
    const url = Buffer.from(str, 'utf8').toString('base64url');
    expect(bytesToUtf8(base64UrlToBytes(url))).toBe(str);
  });
});
