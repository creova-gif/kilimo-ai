import {
  generateDispatcherKeyPair,
  signWaybill,
  verifyWaybill,
  decodeWaybillQr,
  WaybillPayload,
} from '../lib/crypto/waybillSigner';

describe('Ed25519 Waybill Signer & Offline QR Verifier', () => {
  let dispatcherPrivKey: string;
  let dispatcherPubKey: string;

  const samplePayload: WaybillPayload = {
    v: 1,
    waybill_id: 'wb_01j7x2k9m4p8q1v',
    coop_id: 'coop_kilimanjaro_01',
    dispatcher_id: 'clerk_mwangi_09',
    dispatcher_pk: '',
    timestamp: Math.floor(Date.now() / 1000),
    expiry: Math.floor(Date.now() / 1000) + 86400, // +24 hours
    lot_ids: ['lot_cff_2026_001', 'lot_cff_2026_002'],
    crop: 'coffee_arabica',
    grade: 'AA',
    net_kg: 4500.0,
    bags_count: 75,
    truck_plate: 'T 412 DFP',
    driver_name: 'Juma Rashidi',
    driver_license: 'TZ-DL-982143',
    origin_station: 'Moshi Rural Wet Mill #3',
    destination: 'Dar es Salaam Port Terminal 2',
  };

  beforeAll(async () => {
    const keyPair = await generateDispatcherKeyPair();
    dispatcherPrivKey = keyPair.privateKeyHex;
    dispatcherPubKey = keyPair.publicKeyHex;
    samplePayload.dispatcher_pk = dispatcherPubKey;
  });

  it('generates 32-byte hex keypairs for dispatchers', async () => {
    const keys = await generateDispatcherKeyPair();
    expect(keys.privateKeyHex).toHaveLength(64);
    expect(keys.publicKeyHex).toHaveLength(64);
  });

  it('signs a waybill and encodes compact QR string with KILIMO-WB: prefix', async () => {
    const signed = await signWaybill(samplePayload, dispatcherPrivKey);
    expect(signed.signature).toHaveLength(128); // 64-byte Ed25519 sig = 128 hex chars
    expect(signed.qr_data).toMatch(/^KILIMO-WB:[A-Za-z0-9_-]+$/);

    const decoded = decodeWaybillQr(signed.qr_data);
    expect(decoded.payload.waybill_id).toBe(samplePayload.waybill_id);
    expect(decoded.payload.net_kg).toBe(4500.0);
    expect(decoded.signature).toBe(signed.signature);
  });

  it('verifies a valid signed waybill object and raw QR string offline', async () => {
    const signed = await signWaybill(samplePayload, dispatcherPrivKey);

    // Verify object directly
    const res1 = await verifyWaybill(signed);
    expect(res1.valid).toBe(true);
    expect(res1.payload?.truck_plate).toBe('T 412 DFP');

    // Verify scanned QR string
    const res2 = await verifyWaybill(signed.qr_data);
    expect(res2.valid).toBe(true);
    expect(res2.payload?.waybill_id).toBe(samplePayload.waybill_id);

    // Verify against explicit trusted public key
    const res3 = await verifyWaybill(signed.qr_data, dispatcherPubKey);
    expect(res3.valid).toBe(true);
  });

  it('detects payload tampering and rejects invalid signatures', async () => {
    const signed = await signWaybill(samplePayload, dispatcherPrivKey);

    // Maliciously increase net weight from 4500 kg to 6000 kg
    const tamperedPayload = {
      ...signed.payload,
      net_kg: 6000.0,
    };

    const res = await verifyWaybill({
      payload: tamperedPayload,
      signature: signed.signature,
      qr_data: signed.qr_data,
    });

    expect(res.valid).toBe(false);
    expect(res.error).toContain('tampered payload');
  });

  it('rejects waybills with untrusted or mismatched dispatcher public keys', async () => {
    const signed = await signWaybill(samplePayload, dispatcherPrivKey);
    const rogueKeys = await generateDispatcherKeyPair();

    const res = await verifyWaybill(signed.qr_data, rogueKeys.publicKeyHex);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('Untrusted dispatcher public key mismatch');
  });

  it('detects expired waybills', async () => {
    const signed = await signWaybill(samplePayload, dispatcherPrivKey);
    const futureTimestamp = samplePayload.expiry + 3600; // 1 hour past expiration

    const res = await verifyWaybill(signed, undefined, futureTimestamp);
    expect(res.valid).toBe(false);
    expect(res.isExpired).toBe(true);
    expect(res.error).toContain('Waybill expired');
  });

  it('handles malformed QR input gracefully with clear errors', async () => {
    const res1 = await verifyWaybill('INVALID_QR_CODE');
    expect(res1.valid).toBe(false);
    expect(res1.error).toContain('Missing KILIMO-WB prefix');

    const res2 = await verifyWaybill('KILIMO-WB:bm90LWpzb24=');
    expect(res2.valid).toBe(false);
  });
});
