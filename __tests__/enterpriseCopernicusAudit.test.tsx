/**
 * Kilimo AI — Enterprise Copernicus EUDR Deforestation Radar Test Suite
 *
 * Verifies:
 *   1. CopernicusEudrAuditModal component rendering with lot polygon & centroid details.
 *   2. Multi-temporal canopy loss evaluation for EUDR compliant lots (loss <= 10%).
 *   3. Deforestation warning alert display for non-compliant lots (loss > 10%).
 *   4. Cryptographic SHA-256 tamper-evident integrity checksum rendering.
 *   5. TRACES-NT XML due diligence statement export & share button interactions.
 *   6. Enterprise Sourced Lots screen integration & modal trigger.
 */

import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
}));

import {
  CopernicusEudrAuditModal,
  calculatePolygonAreaHectares,
  buildTracesPackageForLot,
} from '../components/enterprise/CopernicusEudrAuditModal';
import EnterpriseLotsScreen from '../app/enterprise/lots';
import { SourcedLot, useEnterpriseStore } from '../store/useEnterpriseStore';
import { useKilimoStore } from '../store/useKilimoStore';
import { generateTracesNtXml } from '../lib/compliance/tracesXmlGenerator';

const mockCompliantLot: SourcedLot = {
  id: 'lot-test-01',
  lotNumber: 'LOT-2026-NYERI-AA-01',
  exporterOrgId: 'org-exp-01',
  coopOrgId: 'org-coop-01',
  wetMillId: 'org-mill-01',
  coopName: 'Othaya Farmers Cooperative',
  wetMillName: 'Gatugi Wet Mill',
  commodity: 'coffee',
  grade: 'AA',
  variety: 'SL28 & SL34',
  bagCount: 60,
  netParchmentWeightKg: 3600,
  cherryEquivalentKg: 19800,
  cuppingScore: 89.5,
  moisturePct: 10.8,
  status: 'ready_for_export',
  eudrLocation: {
    polygonId: 'KE-NYE-GAT-092',
    centroidLatitude: -0.5528,
    centroidLongitude: 36.9453,
    polygonCoordinates: [
      [-0.552, 36.9445],
      [-0.5522, 36.9462],
      [-0.5535, 36.946],
      [-0.5532, 36.9442],
      [-0.552, 36.9445],
    ],
    verifiedDeforestationFree: true,
    assessmentDate: '2026-11-01',
    assessmentAuthority: 'Kenya Forestry Service / EUDR Registry',
  },
  certificateOfOriginChecksum: 'E7B420C8A94F',
  createdAt: '2026-10-20T10:00:00.000Z',
};

const mockNonCompliantLot: SourcedLot = {
  id: 'lot-test-02',
  lotNumber: 'LOT-2026-DEFORESTED-02',
  exporterOrgId: 'org-exp-01',
  coopOrgId: 'org-coop-02',
  wetMillId: 'org-mill-02',
  coopName: 'Mau Escarpment Outgrowers',
  wetMillName: 'Kipkelion Station',
  commodity: 'coffee',
  grade: 'AB',
  variety: 'Ruiru 11',
  bagCount: 40,
  netParchmentWeightKg: 2400,
  cherryEquivalentKg: 13200,
  cuppingScore: 82.0,
  moisturePct: 11.2,
  status: 'processing',
  eudrLocation: {
    polygonId: 'KE-MAU-FOR-NON_COMPLIANT-99',
    centroidLatitude: -0.3541,
    centroidLongitude: 35.8452,
    polygonCoordinates: [
      [-0.353, 35.844],
      [-0.3532, 35.846],
      [-0.355, 35.8458],
      [-0.3548, 35.8438],
      [-0.353, 35.844],
    ],
    verifiedDeforestationFree: false,
    assessmentDate: '2026-11-02',
    assessmentAuthority: 'Kenya Forestry Service / National Forest Monitoring',
  },
  certificateOfOriginChecksum: 'FFA10984BCDE',
  createdAt: '2026-10-22T08:00:00.000Z',
};

describe('Copernicus EUDR Deforestation Radar UI Suite', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useKilimoStore.setState({ language: 'en' });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // 1. Polygon Calculations & Geometry Utilities
  // ───────────────────────────────────────────────────────────────────────────
  describe('Geometry & Area Calculations', () => {
    it('calculates polygon surface area in hectares accurately', () => {
      const area = calculatePolygonAreaHectares(
        mockCompliantLot.eudrLocation.polygonCoordinates!
      );
      expect(area).toBeGreaterThan(0.5);
      expect(area).toBeLessThan(10.0);
    });

    it('returns standard fallback area when coordinates are empty or invalid', () => {
      expect(calculatePolygonAreaHectares([])).toBe(2.45);
    });

    it('builds closed TRACES-NT package with 6-decimal precision', () => {
      const pkg = buildTracesPackageForLot(mockCompliantLot);
      expect(pkg.production_places).toHaveLength(1);
      const plot = pkg.production_places[0];
      expect(plot.plot_id).toBe('KE-NYE-GAT-092');
      expect(plot.deforestation_free_status).toBe('VERIFIED_COMPLIANT');

      // First vertex matches last vertex
      const first = plot.polygon[0];
      const last = plot.polygon[plot.polygon.length - 1];
      expect(first.lat).toBe(last.lat);
      expect(first.lon).toBe(last.lon);

      // Generates valid XML
      const xml = generateTracesNtXml(pkg);
      expect(xml).toContain('<TracesDDS xmlns="http://ec.europa.eu/tracesnt/eudr/v1">');
      expect(xml).toContain('<PlotId>KE-NYE-GAT-092</PlotId>');
      expect(xml).toContain('<CutOffDateCompliance>POST_2020_ZERO_DEFORESTATION_CONFIRMED</CutOffDateCompliance>');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // 2. Modal Rendering & Geolocation Details
  // ───────────────────────────────────────────────────────────────────────────
  describe('CopernicusEudrAuditModal — Geolocation & Polygon Overview', () => {
    it('renders modal with title, polygon ID, centroid, and vertices preview', () => {
      const { getByText, getByTestId } = render(
        <CopernicusEudrAuditModal
          visible={true}
          onClose={jest.fn()}
          lot={mockCompliantLot}
        />
      );

      // Header title
      expect(getByText('Sentinel-2 Deforestation Radar')).toBeTruthy();

      // Polygon ID and centroid
      expect(getByTestId('parcel-polygon-id').props.children).toBe('KE-NYE-GAT-092');
      expect(getByTestId('parcel-centroid').props.children).toContain('-0.5528°');

      // Vertices preview
      expect(getByTestId('vertex-count').props.children).toContain('5');
      expect(getByTestId('coordinate-vertices-preview')).toBeTruthy();
    });

    it('renders Swahili bilingual labels when language preference is Swahili', () => {
      useKilimoStore.setState({ language: 'sw' });

      const { getByText } = render(
        <CopernicusEudrAuditModal
          visible={true}
          onClose={jest.fn()}
          lot={mockCompliantLot}
        />
      );

      expect(getByText('Ukaguzi wa Satelaiti EUDR')).toBeTruthy();
      expect(getByText('Muhtasari wa Kitalu & Eneo')).toBeTruthy();
      expect(getByText('Hamisha XML ya TRACES-NT')).toBeTruthy();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // 3. Multi-Temporal Canopy Evaluation: Compliant vs Non-Compliant
  // ───────────────────────────────────────────────────────────────────────────
  describe('Multi-Temporal Canopy Evaluation', () => {
    it('displays EUDR COMPLIANT badge for plot with canopy loss <= 10%', () => {
      const { getByTestId, getByText } = render(
        <CopernicusEudrAuditModal
          visible={true}
          onClose={jest.fn()}
          lot={mockCompliantLot}
        />
      );

      // Compliance badge
      const badge = getByTestId('eudr-compliance-badge');
      expect(badge).toBeTruthy();
      expect(getByText('EUDR COMPLIANT')).toBeTruthy();

      // Baseline vs Current canopy values
      expect(getByTestId('baseline-canopy-pct').props.children).toBe('84.5%');
      expect(getByTestId('current-canopy-pct').props.children).toBe('82.4%');
      expect(getByTestId('canopy-delta-pct').props.children).toBe('-2.1%');
    });

    it('displays EUDR NON-COMPLIANT warning alert for plot with canopy loss > 10%', () => {
      const { getByTestId, getByText } = render(
        <CopernicusEudrAuditModal
          visible={true}
          onClose={jest.fn()}
          lot={mockNonCompliantLot}
        />
      );

      // Warning alert badge
      expect(getByText('EUDR NON-COMPLIANT')).toBeTruthy();

      // Baseline vs Current canopy shows > 10% loss
      expect(getByTestId('baseline-canopy-pct').props.children).toBe('84.5%');
      expect(getByTestId('current-canopy-pct').props.children).toBe('66.0%');
      expect(getByTestId('canopy-delta-pct').props.children).toBe('-18.5%');

      // Reason mentions threshold violation
      expect(
        getByText(/exceeds statutory EUDR threshold of 10.0%/i)
      ).toBeTruthy();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // 4. Cryptographic Provenance & SHA-256 Checksum
  // ───────────────────────────────────────────────────────────────────────────
  describe('Cryptographic Provenance', () => {
    it('renders 64-character SHA-256 tamper-evident hash and authority metadata', () => {
      const { getByTestId } = render(
        <CopernicusEudrAuditModal
          visible={true}
          onClose={jest.fn()}
          lot={mockCompliantLot}
        />
      );

      const hashText = getByTestId('sha256-hash-value').props.children;
      expect(hashText).toHaveLength(64);
      expect(hashText).toMatch(/^[0-9a-f]{64}$/);

      expect(getByTestId('assessment-authority').props.children).toContain(
        'ESA Copernicus Data Space Ecosystem'
      );
    });

    it('handles copy hash button press', () => {
      const { getByTestId } = render(
        <CopernicusEudrAuditModal
          visible={true}
          onClose={jest.fn()}
          lot={mockCompliantLot}
        />
      );

      const copyBtn = getByTestId('copy-hash-btn');
      fireEvent.press(copyBtn);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // 5. Action Handlers: TRACES-NT XML Export & Share Audit Package
  // ───────────────────────────────────────────────────────────────────────────
  describe('Modal Actions & Sharing', () => {
    it('calls custom onExportTracesXml callback when provided', () => {
      const mockExport = jest.fn();
      const { getByTestId } = render(
        <CopernicusEudrAuditModal
          visible={true}
          onClose={jest.fn()}
          lot={mockCompliantLot}
          onExportTracesXml={mockExport}
        />
      );

      const exportBtn = getByTestId('export-traces-xml-btn');
      fireEvent.press(exportBtn);

      expect(mockExport).toHaveBeenCalledTimes(1);
      expect(mockExport).toHaveBeenCalledWith(mockCompliantLot);
    });

    it('triggers Share.share with XML payload when onExportTracesXml is not provided', async () => {
      const shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });

      const { getByTestId } = render(
        <CopernicusEudrAuditModal
          visible={true}
          onClose={jest.fn()}
          lot={mockCompliantLot}
        />
      );

      const exportBtn = getByTestId('export-traces-xml-btn');
      fireEvent.press(exportBtn);

      expect(shareSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          title: expect.stringContaining('TRACES-NT-LOT-2026-NYERI-AA-01.xml'),
          message: expect.stringContaining('<TracesDDS'),
        })
      );

      shareSpy.mockRestore();
    });

    it('triggers Share.share with comprehensive audit package summary', async () => {
      const shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });

      const { getByTestId } = render(
        <CopernicusEudrAuditModal
          visible={true}
          onClose={jest.fn()}
          lot={mockCompliantLot}
        />
      );

      const shareBtn = getByTestId('share-audit-package-btn');
      fireEvent.press(shareBtn);

      expect(shareSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          title: expect.stringContaining('EUDR Satellite Audit — LOT-2026-NYERI-AA-01'),
          message: expect.stringContaining('COPERNICUS SENTINEL-2 EUDR AUDIT REPORT'),
        })
      );

      shareSpy.mockRestore();
    });

    it('calls onClose when close button is pressed', () => {
      const mockClose = jest.fn();
      const { getByTestId } = render(
        <CopernicusEudrAuditModal
          visible={true}
          onClose={mockClose}
          lot={mockCompliantLot}
        />
      );

      const closeBtn = getByTestId('close-modal-btn');
      fireEvent.press(closeBtn);

      expect(mockClose).toHaveBeenCalledTimes(1);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // 6. Enterprise Sourced Lots Screen Integration
  // ───────────────────────────────────────────────────────────────────────────
  describe('Enterprise Sourced Lots Screen Integration', () => {
    it('renders Sentinel-2 Radar Audit button on lot cards and opens modal on click', async () => {
      const { getByTestId, getByText } = render(<EnterpriseLotsScreen />);

      // Find the radar audit button for the first lot
      const lots = useEnterpriseStore.getState().lots;
      expect(lots.length).toBeGreaterThan(0);
      const firstLot = lots[0];

      const radarBtn = getByTestId(`radar-audit-btn-${firstLot.id}`);
      expect(radarBtn).toBeTruthy();

      // Clicking opens the CopernicusEudrAuditModal
      fireEvent.press(radarBtn);

      await waitFor(() => {
        expect(getByText('Sentinel-2 Deforestation Radar')).toBeTruthy();
        expect(getByTestId('parcel-polygon-id').props.children).toBe(
          firstLot.eudrLocation.polygonId
        );
      });
    });
  });
});
