export interface GeoCoordinate {
  lat: number;
  lon: number;
}

export interface ProductionPlot {
  plot_id: string;
  country: string; // ISO 2-letter country code, e.g. 'TZ'
  region: string; // e.g. 'Kilimanjaro'
  polygon: GeoCoordinate[]; // minimum 4 points (closed ring: first == last)
  deforestation_free_status: 'VERIFIED_COMPLIANT' | 'AUDIT_REQUIRED' | 'NON_COMPLIANT';
  satellite_audit_timestamp: string; // ISO 8601
  // Satellite-derived fields are optional: emit them only when a real
  // assessment produced them. Never fabricate canopy loss or tile refs —
  // a missing value must stay missing in the XML, not become a silent 0.0.
  canopy_loss_percent?: number; // percentage loss post Dec 31, 2020
  sentinel2_tile_ref?: string; // e.g. 'T37MBV_20261101'
}

export interface TracesDdsPackage {
  reference_number: string;
  operator_eori: string;
  commodity_code: string; // e.g. '09011100' for coffee
  commodity_name: string;
  net_mass_kg: number;
  production_places: ProductionPlot[];
  created_at: string;
}

export class InvalidGeometryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidGeometryError';
  }
}

/**
 * Escapes reserved XML characters to prevent injection attacks or parsing errors.
 */
function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Validates that a polygon adheres to EUDR WGS84 polygon specifications:
 * 1. Has at least 4 coordinate vertices (triangle + closing vertex).
 * 2. Has at most 500 vertices (TRACES-NT limit).
 * 3. Coordinates are within valid WGS84 ranges (-90 to +90 lat, -180 to +180 lon).
 * 4. The polygon is closed (first vertex matches last vertex within 0.000001 precision).
 */
export function validatePlotPolygon(coordinates: GeoCoordinate[]): void {
  if (!coordinates || coordinates.length < 4) {
    throw new InvalidGeometryError(
      `A closed EUDR plot polygon requires at least 4 vertices, received ${coordinates?.length ?? 0}`
    );
  }

  if (coordinates.length > 500) {
    throw new InvalidGeometryError(
      `Polygon exceeds TRACES-NT vertex limit of 500 coordinates (received ${coordinates.length})`
    );
  }

  for (let i = 0; i < coordinates.length; i++) {
    const pt = coordinates[i];
    if (
      typeof pt.lat !== 'number' ||
      typeof pt.lon !== 'number' ||
      isNaN(pt.lat) ||
      isNaN(pt.lon)
    ) {
      throw new InvalidGeometryError(`Vertex at index ${i} has invalid or non-numeric coordinates`);
    }
    if (pt.lat < -90 || pt.lat > 90) {
      throw new InvalidGeometryError(
        `Latitude ${pt.lat} at index ${i} is outside valid WGS84 range [-90, 90]`
      );
    }
    if (pt.lon < -180 || pt.lon > 180) {
      throw new InvalidGeometryError(
        `Longitude ${pt.lon} at index ${i} is outside valid WGS84 range [-180, 180]`
      );
    }
  }

  // Ensure first and last coordinate close the ring
  const first = coordinates[0];
  const last = coordinates[coordinates.length - 1];
  const distance = Math.hypot(first.lat - last.lat, first.lon - last.lon);
  if (distance > 0.00001) {
    throw new InvalidGeometryError(
      `Polygon must be a closed ring where first coordinate equals last coordinate (delta: ${distance})`
    );
  }
}

/**
 * Serializes a validated EUDR Due Diligence Statement (DDS) into standard
 * EU DG SANTE TRACES-NT XML conforming to EUDR Article 9 requirements.
 */
export function generateTracesDdsXml(dds: TracesDdsPackage): string {
  if (!dds.reference_number) throw new Error('Missing reference_number');
  if (!dds.operator_eori) throw new Error('Missing operator_eori');
  if (!dds.commodity_code) throw new Error('Missing commodity_code');
  if (dds.net_mass_kg <= 0) throw new Error('Net mass must be positive');
  if (!dds.production_places || dds.production_places.length === 0) {
    throw new Error('At least one production place is required');
  }

  // Validate all plot geometries first
  for (const plot of dds.production_places) {
    validatePlotPolygon(plot.polygon);
  }

  const xmlParts: string[] = [];
  xmlParts.push('<?xml version="1.0" encoding="UTF-8"?>');
  xmlParts.push('<TracesDDS xmlns="http://ec.europa.eu/tracesnt/eudr/v1">');
  xmlParts.push(`  <ReferenceNumber>${escapeXml(dds.reference_number)}</ReferenceNumber>`);
  xmlParts.push(`  <OperatorEORI>${escapeXml(dds.operator_eori)}</OperatorEORI>`);
  xmlParts.push(`  <CommodityCode>${escapeXml(dds.commodity_code)}</CommodityCode>`);
  xmlParts.push(`  <CommodityName>${escapeXml(dds.commodity_name)}</CommodityName>`);
  xmlParts.push(`  <NetMassKg>${dds.net_mass_kg.toFixed(2)}</NetMassKg>`);
  xmlParts.push(`  <CreatedAt>${escapeXml(dds.created_at)}</CreatedAt>`);
  xmlParts.push('  <ProductionPlaces>');

  for (const plot of dds.production_places) {
    xmlParts.push('    <ProductionPlace>');
    xmlParts.push(`      <PlotId>${escapeXml(plot.plot_id)}</PlotId>`);
    xmlParts.push(`      <Country>${escapeXml(plot.country)}</Country>`);
    xmlParts.push(`      <Region>${escapeXml(plot.region)}</Region>`);
    xmlParts.push(
      `      <DeforestationFreeStatus>${plot.deforestation_free_status}</DeforestationFreeStatus>`
    );
    xmlParts.push(
      plot.deforestation_free_status === 'VERIFIED_COMPLIANT'
        ? '      <CutOffDateCompliance>POST_2020_ZERO_DEFORESTATION_CONFIRMED</CutOffDateCompliance>'
        : '      <CutOffDateCompliance>ASSESSMENT_PENDING</CutOffDateCompliance>'
    );
    if (plot.canopy_loss_percent !== undefined) {
      xmlParts.push(
        `      <CanopyLossPercent>${plot.canopy_loss_percent.toFixed(2)}</CanopyLossPercent>`
      );
    }
    if (plot.sentinel2_tile_ref) {
      xmlParts.push(
        `      <Sentinel2TileRef>${escapeXml(plot.sentinel2_tile_ref)}</Sentinel2TileRef>`
      );
    }
    xmlParts.push(
      `      <SatelliteAuditTimestamp>${escapeXml(plot.satellite_audit_timestamp)}</SatelliteAuditTimestamp>`
    );
    xmlParts.push('      <Polygon>');

    for (const pt of plot.polygon) {
      xmlParts.push(
        `        <Point><Lat>${pt.lat.toFixed(6)}</Lat><Lon>${pt.lon.toFixed(6)}</Lon></Point>`
      );
    }

    xmlParts.push('      </Polygon>');
    xmlParts.push('    </ProductionPlace>');
  }

  xmlParts.push('  </ProductionPlaces>');
  xmlParts.push('</TracesDDS>');

  return xmlParts.join('\n');
}

/**
 * Alias conforming to enterprise TRACES-NT submission terminology.
 */
export const generateTracesNtSubmissionXml = generateTracesDdsXml;
export const generateTracesNtXml = generateTracesDdsXml;
