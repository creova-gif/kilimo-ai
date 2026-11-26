import {
  generateTracesDdsXml,
  validatePlotPolygon,
  TracesDdsPackage,
  InvalidGeometryError,
} from '../lib/compliance/tracesXmlGenerator';

describe('EUDR TRACES-NT XML Generator & Schema Validator', () => {
  const sampleValidPolygon = [
    { lat: -3.3164, lon: 37.3482 },
    { lat: -3.3175, lon: 37.3491 },
    { lat: -3.3182, lon: 37.3478 },
    { lat: -3.3164, lon: 37.3482 }, // closed ring
  ];

  const sampleDds: TracesDdsPackage = {
    reference_number: 'TZ-COOP-2026-LOT091',
    operator_eori: 'NL123456789',
    commodity_code: '09011100', // unroasted Arabica coffee
    commodity_name: 'Coffee, not roasted, not decaffeinated',
    net_mass_kg: 19200.0,
    created_at: '2026-11-08T03:00:00Z',
    production_places: [
      {
        plot_id: 'plot_moshi_south_42',
        country: 'TZ',
        region: 'Kilimanjaro',
        polygon: sampleValidPolygon,
        deforestation_free_status: 'VERIFIED_COMPLIANT',
        satellite_audit_timestamp: '2026-11-08T02:30:00Z',
        canopy_loss_percent: 0.45, // <10% loss = compliant
        sentinel2_tile_ref: 'T37MBV_20261101',
      },
    ],
  };

  it('generates valid TRACES-NT XML with WGS84 6-decimal precision', () => {
    const xml = generateTracesDdsXml(sampleDds);

    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('<TracesDDS xmlns="http://ec.europa.eu/tracesnt/eudr/v1">');
    expect(xml).toContain('<ReferenceNumber>TZ-COOP-2026-LOT091</ReferenceNumber>');
    expect(xml).toContain('<OperatorEORI>NL123456789</OperatorEORI>');
    expect(xml).toContain('<CommodityCode>09011100</CommodityCode>');
    expect(xml).toContain('<NetMassKg>19200.00</NetMassKg>');
    expect(xml).toContain(
      '<CutOffDateCompliance>POST_2020_ZERO_DEFORESTATION_CONFIRMED</CutOffDateCompliance>'
    );
    expect(xml).toContain('<Point><Lat>-3.316400</Lat><Lon>37.348200</Lon></Point>');
  });

  it('escapes reserved XML characters to prevent XML injection', () => {
    const injectionDds: TracesDdsPackage = {
      ...sampleDds,
      reference_number: 'TZ-COOP & Sons <"Highland">',
      commodity_name: "Coffee & Tea 'Specialty'",
    };

    const xml = generateTracesDdsXml(injectionDds);
    expect(xml).toContain('&amp; Sons &lt;&quot;Highland&quot;&gt;');
    expect(xml).toContain('Coffee &amp; Tea &apos;Specialty&apos;');
  });

  it('rejects polygons with fewer than 4 coordinate vertices', () => {
    const degeneratePolygon = [
      { lat: -3.31, lon: 37.34 },
      { lat: -3.32, lon: 37.35 },
      { lat: -3.31, lon: 37.34 },
    ];

    expect(() => validatePlotPolygon(degeneratePolygon)).toThrow(InvalidGeometryError);
    expect(() => validatePlotPolygon(degeneratePolygon)).toThrow(/at least 4 vertices/);
  });

  it('rejects unclosed polygons where first vertex does not equal last vertex', () => {
    const openPolygon = [
      { lat: -3.3164, lon: 37.3482 },
      { lat: -3.3175, lon: 37.3491 },
      { lat: -3.3182, lon: 37.3478 },
      { lat: -3.319, lon: 37.345 }, // not closing back to -3.3164, 37.3482
    ];

    expect(() => validatePlotPolygon(openPolygon)).toThrow(InvalidGeometryError);
    expect(() => validatePlotPolygon(openPolygon)).toThrow(/closed ring/);
  });

  it('rejects coordinates exceeding valid WGS84 bounds', () => {
    const outOfBoundsPolygon = [
      { lat: 95.0, lon: 37.34 }, // lat > 90
      { lat: 10.0, lon: 37.35 },
      { lat: 10.0, lon: 37.34 },
      { lat: 95.0, lon: 37.34 },
    ];

    expect(() => validatePlotPolygon(outOfBoundsPolygon)).toThrow(InvalidGeometryError);
    expect(() => validatePlotPolygon(outOfBoundsPolygon)).toThrow(/outside valid WGS84 range/);
  });

  it('enforces mandatory non-empty metadata fields', () => {
    const invalidDds = {
      ...sampleDds,
      net_mass_kg: -500,
    };

    expect(() => generateTracesDdsXml(invalidDds)).toThrow(/Net mass must be positive/);
  });
});
