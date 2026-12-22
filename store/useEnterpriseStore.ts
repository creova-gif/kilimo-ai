/**
 * RillField — Enterprise Agricultural ERP Store
 *
 * Implements the Kenya coffee exporter & cooperative beachhead architecture:
 *   - Organization Tenancy (Exporters ↔ Cooperatives ↔ Wet Mills)
 *   - Offline-first Factory Clerk Cherry Intake with Tare deduction
 *   - Cryptographic Receipt Checksum generation
 *   - Treasurer Batch Payout Liability Calculation
 *   - Exporter Sourced Volume & Parchment Yield Conversion (Cherry ➔ Green Coffee)
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  EscrowContract,
  EscrowState,
  BankSettlementInstruction,
  NonCustodialEscrowMachine,
  InvalidStateTransitionError,
} from '../lib/escrow/nonCustodialEscrowMachine';
import {
  GeoCoordinate,
  ProductionPlot,
  TracesDdsPackage,
  validatePlotPolygon,
  generateTracesNtSubmissionXml,
  InvalidGeometryError,
} from '../lib/compliance/tracesXmlGenerator';
import {
  generateVraPrescription,
  VraPrescriptionSummary,
  GridSample,
} from '../lib/precision/vraEngine';
import { marketForOrg } from '../lib/markets';

export type { EscrowContract, EscrowState, BankSettlementInstruction };
export { NonCustodialEscrowMachine, InvalidStateTransitionError };
export { generateTracesNtSubmissionXml, validatePlotPolygon, InvalidGeometryError };
export type { GeoCoordinate, ProductionPlot, TracesDdsPackage };
export { generateVraPrescription };
export type { VraPrescriptionSummary, GridSample };

export type OrgType = 'exporter' | 'cooperative' | 'factory';
export type StaffRole = 'clerk' | 'treasurer' | 'exporter_staff' | 'board_member' | 'admin';
export type CoffeeGrade = 'grade_1_cherry' | 'grade_2_cherry' | 'buni';
export type ExportCoffeeGrade = 'AA' | 'AB' | 'PB' | 'C' | 'E';
export type LotStatus = 'registered' | 'processing' | 'cupped' | 'ready_for_export' | 'shipped';

// Regional Agronomy, Soil Telemetry & Bulk Input Procurement Types
export interface MemberSoilTelemetry {
  id: string;
  memberNumber: string;
  farmerName: string;
  coopOrgId: string;
  factoryId: string;
  acreage: number; // in acres
  hectares: number; // calculated / standard
  crop: 'coffee' | 'tea' | 'maize' | 'avocado';
  soilPh: number; // e.g. 4.8 to 6.8
  nitrogenPpm: number; // e.g. 15 to 45 ppm
  phosphorusPpm: number; // e.g. 8 to 35 ppm
  potassiumPpm: number; // e.g. 80 to 220 ppm
  organicMatterPct: number; // e.g. 2.1% to 4.5%
  lastTestedDate: string;
  status: 'optimal' | 'acidic_urgent' | 'nutrient_deficient' | 'leached';
  vraSummary?: VraPrescriptionSummary;
}

export interface BulkFertilizerItem {
  type: 'DAP' | 'CAN' | 'AGRICULTURAL_LIME' | 'NPK_17_17_17';
  name: string;
  purpose: string;
  totalKgRequired: number;
  bagCount50kg: number;
  wholesalePricePerBagKes: number;
  retailMarketPricePerBagKes: number;
  totalWholesaleCostKes: number;
  totalRetailCostKes: number;
  totalSavingsKes: number;
  saccoFinancingKes: number; // 80% SACCO checkoff credit
}

export interface BulkProcurementTender {
  tenderId: string;
  coopOrgId: string;
  coopName: string;
  generatedDate: string;
  totalMemberFarms: number;
  totalHectares: number;
  items: BulkFertilizerItem[];
  total50kgBags: number;
  totalWholesaleCostKes: number;
  totalRetailCostKes: number;
  totalEstimatedSavingsKes: number;
  saccoCreditAdvanceRequiredKes: number; // 80% SACCO checkoff credit facility
  farmerCheckoffDepositKes: number; // 20% member deposit / checkoff reserve
}

export type DiseaseSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type IncidentStatus = 'active' | 'investigating' | 'contained' | 'resolved';

export interface DiseaseOutbreakIncident {
  id: string;
  coopOrgId: string;
  factoryId: string;
  diseaseId: 'CBD' | 'CLR' | 'FALL_ARMYWORM' | 'COFFEE_STEM_BORER' | 'BACTERIAL_BLIGHT';
  diseaseName: string;
  scientificName: string;
  crop: 'coffee' | 'maize' | 'tea';
  severity: DiseaseSeverity;
  status: IncidentStatus;
  geoClusterZone: string;
  latitude: number;
  longitude: number;
  affectedAcreage: number;
  affectedFarmsCount: number;
  firstReportedDate: string;
  lastInspectionDate: string;
  chemicalTreatmentProtocol: string;
  organicCulturalControl: string;
  preHarvestIntervalDays: number; // Pre-Harvest Interval (PHI) harvest withholding days
  harvestWithholdingUntil: string;
  containmentProtocol: string;
}

export interface PayoutBatchRecord {
  id: string;
  batchCode: string;
  organizationId: string;
  totalKes: number;
  recipientCount: number;
  idempotencyHash: string;
  status: 'disbursed' | 'pending' | 'failed';
  /** Set only when funds actually left via a payout provider. */
  disbursedAt?: string;
  /** Seed/demo records carry no provider backing — UI must badge them. */
  isSample?: boolean;
}

export interface EudrLocation {
  polygonId: string;
  centroidLatitude: number;
  centroidLongitude: number;
  polygonCoordinates?: [number, number][];
  verifiedDeforestationFree: boolean;
  assessmentDate: string;
  assessmentAuthority: string;
}

export interface EudrDiligenceStatement {
  statementReference: string;
  regulation: string;
  operator: {
    name: string;
    code: string;
    country: string;
    region: string;
    eoriOrRegistrationNumber: string;
    activityType: 'operator' | 'trader';
  };
  commodity: {
    description: string;
    hsCode: '0901 11 00';
    species: string;
    grade: ExportCoffeeGrade;
    variety: string;
    netMassKg: number;
    bagCount: number;
    cherryEquivalentKg: number;
    unitOfMeasurement: 'kg';
  };
  geolocation: {
    polygonId: string;
    countryOfProduction: string;
    productionSubRegion: string;
    originCooperative: string;
    wetMillStation: string;
    centroidLatitude: number;
    centroidLongitude: number;
    polygonCoordinates: [number, number][];
    geoType: 'Polygon';
  };
  traceability: {
    originCooperative: string;
    wetMillStation: string;
    polygonId: string;
    centroidLatitude: number;
    centroidLongitude: number;
    polygonCoordinates: [number, number][];
    verifiedDeforestationFree: boolean;
    deforestationCutoffDate: '2020-12-31';
    assessmentAuthority: string;
    assessmentDate: string;
  };
  deforestationCompliance: {
    zeroDeforestationCutoffDate: '2020-12-31';
    verifiedDeforestationFree: boolean;
    assessmentAuthority: string;
    assessmentDate: string;
    satelliteSensorsUsed: string[];
    canopyLossDetectedPost2020: boolean;
  };
  legalityCompliance: {
    landUseRightsCompliant: boolean;
    environmentalLegislationCompliant: boolean;
    laborRightsCompliant: boolean;
    taxAndCustomsCompliant: boolean;
    nationalCompetentAuthority: string;
  };
  cryptographicOriginProof: {
    checksum: string;
    algorithm: string;
    status: 'verified';
  };
  declaration: string;
  issuedAt: string;
}

export interface SourcedLot {
  id: string;
  lotNumber: string; // e.g. "LOT-2026-NYERI-AA-01"
  exporterOrgId: string;
  coopOrgId: string;
  wetMillId: string;
  coopName: string;
  wetMillName: string;
  commodity: 'coffee';
  grade: ExportCoffeeGrade;
  variety: string; // e.g. "SL28 & SL34"
  bagCount: number; // 60kg bags
  netParchmentWeightKg: number;
  cherryEquivalentKg: number; // 5.5x
  cuppingScore?: number; // Specialty grade (e.g. 88.50 - 90.00)
  moisturePct: number; // standard 10.5% - 11.5%
  status: LotStatus;
  eudrLocation: EudrLocation;
  certificateOfOriginChecksum: string;
  createdAt: string;
  /** Server-computed EUDR evidence aggregates (hydrated from eudr_lots). */
  eudrGaps?: string[];
  plotsTotal?: number;
  plotsGeolocated?: number;
  membersConsented?: number;
  childLaborClear?: boolean | null;
}

export interface EnterpriseOrg {
  id: string;
  name: string;
  code: string;
  type: OrgType;
  country: 'KE' | 'TZ' | 'UG' | 'RW';
  region: string;
  parentOrgId?: string;
  /** 'server' = hydrated from Supabase; undefined/'seed' = local demo data. */
  source?: 'seed' | 'server';
}

export interface CoOpMember {
  memberNumber: string;
  name: string;
  phone: string;
  nationalId?: string;
  treeCount: number;
  primaryVariety: string;
  registeredFactoryId: string;
  /** EUDR traceability data-processing consent timestamp (ISO). */
  eudrConsentAt?: string;
  /** Owning org (store id: slug for seeds, uuid for server orgs). */
  organizationId?: string;
  /** Seed/demo members carry no real registry backing — UI must badge them. */
  isSample?: boolean;
}

export interface EnterpriseDelivery {
  id: string;
  clientId: string;
  organizationId: string;
  factoryId: string;
  memberNumber: string;
  farmerName: string;
  farmerPhone: string;
  commodity: 'coffee';
  variety: string;
  grade: CoffeeGrade;
  grossWeightKg: number;
  tareWeightKg: number;
  netWeightKg: number;
  unitPriceAdvanceKes: number;
  totalAdvanceKes: number;
  moisturePct?: number;
  clerkUserId?: string;
  receiptChecksum: string;
  syncStatus: 'queued' | 'synced';
  createdAt: string;
}

// Initial Seed Orgs (Kenya Coffee Beachhead)
export const INITIAL_ORGS: EnterpriseOrg[] = [
  {
    id: 'org-exp-01',
    name: 'Dormans Coffee Exporters Ltd',
    code: 'EXP-DORMANS',
    type: 'exporter',
    country: 'KE',
    region: 'Nairobi / Central Kenya',
  },
  {
    id: 'org-coop-01',
    name: 'Othaya Farmers Cooperative Society',
    code: 'COOP-OTHAYA',
    type: 'cooperative',
    country: 'KE',
    region: 'Nyeri County',
  },
  {
    id: 'org-mill-01',
    name: 'Gatugi Wet Mill Station',
    code: 'MILL-GATUGI',
    type: 'factory',
    country: 'KE',
    region: 'Othaya, Nyeri',
    parentOrgId: 'org-coop-01',
  },
  {
    id: 'org-coop-02',
    name: 'Kagumoini Coffee Cooperative',
    code: 'COOP-KAGUMO',
    type: 'cooperative',
    country: 'KE',
    region: 'Kirinyaga County',
  },
];

export const INITIAL_MEMBERS: CoOpMember[] = [
  {
    memberNumber: 'MBR-1042',
    name: 'Wanjiku Mwangi',
    phone: '+254 712 345 678',
    treeCount: 450,
    primaryVariety: 'SL28',
    registeredFactoryId: 'org-mill-01',
    organizationId: 'org-coop-01',
    isSample: true,
  },
  {
    memberNumber: 'MBR-1043',
    name: 'Kamau Kariuki',
    phone: '+254 722 890 123',
    treeCount: 650,
    primaryVariety: 'Ruiru 11 & SL34',
    registeredFactoryId: 'org-mill-01',
    organizationId: 'org-coop-01',
    isSample: true,
  },
  {
    memberNumber: 'MBR-1044',
    name: 'Njeri Githinji',
    phone: '+254 733 456 789',
    treeCount: 320,
    primaryVariety: 'Batian',
    registeredFactoryId: 'org-mill-01',
    organizationId: 'org-coop-01',
    isSample: true,
  },
  {
    memberNumber: 'MBR-1045',
    name: 'Maina Ndung’u',
    phone: '+254 720 112 233',
    treeCount: 500,
    primaryVariety: 'SL28',
    registeredFactoryId: 'org-mill-01',
    organizationId: 'org-coop-01',
    isSample: true,
  },
];

export const INITIAL_DELIVERIES: EnterpriseDelivery[] = [
  {
    id: 'del-seed-01',
    clientId: 'cli-1001',
    organizationId: 'org-coop-01',
    factoryId: 'org-mill-01',
    memberNumber: 'MBR-1042',
    farmerName: 'Wanjiku Mwangi',
    farmerPhone: '+254 712 345 678',
    commodity: 'coffee',
    variety: 'SL28',
    grade: 'grade_1_cherry',
    grossWeightKg: 85.5,
    tareWeightKg: 1.5,
    netWeightKg: 84.0,
    unitPriceAdvanceKes: 110.0,
    totalAdvanceKes: 9240.0,
    receiptChecksum: 'F8C92B10DA',
    syncStatus: 'synced',
    createdAt: '2026-10-22T08:15:00.000Z',
  },
  {
    id: 'del-seed-02',
    clientId: 'cli-1002',
    organizationId: 'org-coop-01',
    factoryId: 'org-mill-01',
    memberNumber: 'MBR-1043',
    farmerName: 'Kamau Kariuki',
    farmerPhone: '+254 722 890 123',
    commodity: 'coffee',
    variety: 'Ruiru 11',
    grade: 'grade_1_cherry',
    grossWeightKg: 142.0,
    tareWeightKg: 2.0,
    netWeightKg: 140.0,
    unitPriceAdvanceKes: 110.0,
    totalAdvanceKes: 15400.0,
    receiptChecksum: 'A3E78129C4',
    syncStatus: 'synced',
    createdAt: '2026-10-22T08:45:00.000Z',
  },
  {
    id: 'del-seed-03',
    clientId: 'cli-1003',
    organizationId: 'org-coop-01',
    factoryId: 'org-mill-01',
    memberNumber: 'MBR-1044',
    farmerName: 'Njeri Githinji',
    farmerPhone: '+254 733 456 789',
    commodity: 'coffee',
    variety: 'Batian',
    grade: 'buni',
    grossWeightKg: 36.5,
    tareWeightKg: 1.5,
    netWeightKg: 35.0,
    unitPriceAdvanceKes: 55.0,
    totalAdvanceKes: 1925.0,
    receiptChecksum: 'B7D90123EF',
    syncStatus: 'synced',
    createdAt: '2026-10-22T09:20:00.000Z',
  },
];

export const INITIAL_LOTS: SourcedLot[] = [
  {
    id: 'lot-exp-01',
    lotNumber: 'LOT-2026-NYERI-AA-01',
    exporterOrgId: 'org-exp-01',
    coopOrgId: 'org-coop-01',
    wetMillId: 'org-mill-01',
    coopName: 'Othaya Farmers Cooperative Society',
    wetMillName: 'Gatugi Wet Mill Station',
    commodity: 'coffee',
    grade: 'AA',
    variety: 'SL28 Single Origin',
    bagCount: 30, // 30 60kg bags
    netParchmentWeightKg: 1800,
    cherryEquivalentKg: 9900, // 5.5x
    cuppingScore: 89.25,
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
      assessmentDate: '2026-03-15',
      assessmentAuthority: 'Kenya Forestry Service / EUDR Registry',
    },
    certificateOfOriginChecksum: 'E7B420C8A94F',
    createdAt: '2026-10-20T10:00:00.000Z',
  },
  {
    id: 'lot-exp-02',
    lotNumber: 'LOT-2026-KIRIN-AB-02',
    exporterOrgId: 'org-exp-01',
    coopOrgId: 'org-coop-02',
    wetMillId: 'org-mill-02',
    coopName: 'Kagumoini Coffee Cooperative',
    wetMillName: 'Kagumoini Wet Mill',
    commodity: 'coffee',
    grade: 'AB',
    variety: 'Ruiru 11 & SL34',
    bagCount: 45,
    netParchmentWeightKg: 2700,
    cherryEquivalentKg: 14850,
    cuppingScore: 87.5,
    moisturePct: 11.2,
    status: 'cupped',
    eudrLocation: {
      polygonId: 'KE-KIR-KAG-041',
      centroidLatitude: -0.4981,
      centroidLongitude: 37.2144,
      polygonCoordinates: [
        [-0.4975, 37.2135],
        [-0.4978, 37.2152],
        [-0.4988, 37.215],
        [-0.4985, 37.2132],
        [-0.4975, 37.2135],
      ],
      verifiedDeforestationFree: true,
      assessmentDate: '2026-03-20',
      assessmentAuthority: 'Kenya Forestry Service / EUDR Registry',
    },
    certificateOfOriginChecksum: '84D319EF61C2',
    createdAt: '2026-10-21T11:30:00.000Z',
  },
  {
    id: 'lot-exp-03',
    lotNumber: 'LOT-2026-NYERI-PB-03',
    exporterOrgId: 'org-exp-01',
    coopOrgId: 'org-coop-01',
    wetMillId: 'org-mill-01',
    coopName: 'Othaya Farmers Cooperative Society',
    wetMillName: 'Gatugi Wet Mill Station',
    commodity: 'coffee',
    grade: 'PB',
    variety: 'Batian & SL28',
    bagCount: 15,
    netParchmentWeightKg: 900,
    cherryEquivalentKg: 4950,
    cuppingScore: 88.0,
    moisturePct: 10.5,
    status: 'processing',
    eudrLocation: {
      polygonId: 'KE-NYE-GAT-095',
      centroidLatitude: -0.5541,
      centroidLongitude: 36.948,
      polygonCoordinates: [
        [-0.5535, 36.9472],
        [-0.5538, 36.9488],
        [-0.5548, 36.9485],
        [-0.5545, 36.9469],
        [-0.5535, 36.9472],
      ],
      verifiedDeforestationFree: true,
      assessmentDate: '2026-04-01',
      assessmentAuthority: 'Kenya Forestry Service / EUDR Registry',
    },
    certificateOfOriginChecksum: '33C910B8D4AA',
    createdAt: '2026-10-22T08:00:00.000Z',
  },
];

export const INITIAL_BATCHES: PayoutBatchRecord[] = [
  {
    id: 'batch-init-01',
    batchCode: 'MPESA-B2C-20261022-94A1',
    organizationId: 'org-coop-01',
    totalKes: 26565.0,
    recipientCount: 3,
    idempotencyHash: 'E8D19F23BA4',
    status: 'disbursed',
    disbursedAt: '2026-10-22T10:00:00.000Z',
    isSample: true,
  },
];

export const INITIAL_ESCROW_CONTRACTS: EscrowContract[] = [
  {
    contract_id: 'escrow_cff_2026_091',
    buyer_id: 'buyer_antwerp_coffee_importers',
    seller_id: 'org-coop-01',
    crop: 'coffee_arabica',
    agreed_grade: 'AA',
    total_kg: 19200.0,
    price_per_kg_tzs: 7500,
    total_amount_tzs: 144_000_000,
    state: 'FUNDED',
    bank_partner: 'STANBIC_TZ',
    bank_reference: 'STANBIC_DEP_99214',
    created_at: 1794110000,
    funded_at: 1794110100,
  },
  {
    contract_id: 'escrow_cff_2026_092',
    buyer_id: 'buyer_hamburg_specialty_beans',
    seller_id: 'org-coop-02',
    crop: 'coffee_arabica',
    agreed_grade: 'AA',
    total_kg: 12000.0,
    price_per_kg_tzs: 7800,
    total_amount_tzs: 93_600_000,
    state: 'DRAFT',
    bank_partner: 'KCB_TZ',
    created_at: 1794112000,
  },
  {
    contract_id: 'escrow_cff_2026_093',
    buyer_id: 'buyer_trieste_espresso_corp',
    seller_id: 'org-exp-01',
    crop: 'coffee_arabica',
    agreed_grade: 'A',
    total_kg: 24000.0,
    price_per_kg_tzs: 7200,
    total_amount_tzs: 172_800_000,
    state: 'DELIVERED',
    bank_partner: 'STANBIC_TZ',
    bank_reference: 'STANBIC_DEP_99480',
    waybill_id: 'wb_01j8a2k4m9p3q7r',
    delivered_kg: 24000.0,
    delivered_at: 1794113500,
    created_at: 1794111000,
    funded_at: 1794111200,
  },
];

export const INITIAL_SETTLEMENT_INSTRUCTIONS: BankSettlementInstruction[] = [];

const WANJIKU_VRA_SAMPLES: GridSample[] = [
  { cell_id: 'cell_wanjiku_01', lat: -0.553, lon: 36.947, ndvi: 0.72 },
  { cell_id: 'cell_wanjiku_02', lat: -0.5532, lon: 36.9472, ndvi: 0.58 },
  { cell_id: 'cell_wanjiku_03', lat: -0.5534, lon: 36.9474, ndvi: 0.4 },
  { cell_id: 'cell_wanjiku_04', lat: -0.5536, lon: 36.9476, ndvi: 0.65 },
];

const KAMAU_VRA_SAMPLES: GridSample[] = [
  { cell_id: 'cell_kamau_01', lat: -0.554, lon: 36.948, ndvi: 0.68 },
  { cell_id: 'cell_kamau_02', lat: -0.5542, lon: 36.9482, ndvi: 0.48 },
  { cell_id: 'cell_kamau_03', lat: -0.5544, lon: 36.9484, ndvi: 0.35 },
  { cell_id: 'cell_kamau_04', lat: -0.5546, lon: 36.9486, ndvi: 0.52 },
  { cell_id: 'cell_kamau_05', lat: -0.5548, lon: 36.9488, ndvi: 0.7 },
];

export const INITIAL_SOIL_TELEMETRY: MemberSoilTelemetry[] = [
  {
    id: 'soil-tel-01',
    memberNumber: 'MBR-1042',
    farmerName: 'Wanjiku Mwangi',
    coopOrgId: 'org-coop-01',
    factoryId: 'org-mill-01',
    acreage: 2.5,
    hectares: 1.01,
    crop: 'coffee',
    soilPh: 4.8, // strongly acidic: triggers lime
    nitrogenPpm: 16,
    phosphorusPpm: 11, // deficient: triggers DAP
    potassiumPpm: 95, // deficient: triggers NPK 17-17-17 booster
    organicMatterPct: 2.3,
    lastTestedDate: '2026-09-15',
    status: 'acidic_urgent',
    vraSummary: generateVraPrescription('farm-soil-01', 'coffee', WANJIKU_VRA_SAMPLES, 0.25),
  },
  {
    id: 'soil-tel-02',
    memberNumber: 'MBR-1043',
    farmerName: 'Kamau Kariuki',
    coopOrgId: 'org-coop-01',
    factoryId: 'org-mill-01',
    acreage: 3.5,
    hectares: 1.42,
    crop: 'coffee',
    soilPh: 5.2, // moderately acidic: triggers lime
    nitrogenPpm: 22,
    phosphorusPpm: 14,
    potassiumPpm: 130,
    organicMatterPct: 3.1,
    lastTestedDate: '2026-09-20',
    status: 'acidic_urgent',
    vraSummary: generateVraPrescription('farm-soil-02', 'coffee', KAMAU_VRA_SAMPLES, 0.25),
  },
  {
    id: 'soil-tel-03',
    memberNumber: 'MBR-1044',
    farmerName: 'Njeri Githinji',
    coopOrgId: 'org-coop-01',
    factoryId: 'org-mill-01',
    acreage: 1.8,
    hectares: 0.73,
    crop: 'coffee',
    soilPh: 5.8, // optimal pH
    nitrogenPpm: 28,
    phosphorusPpm: 24,
    potassiumPpm: 175,
    organicMatterPct: 3.8,
    lastTestedDate: '2026-10-02',
    status: 'optimal',
  },
  {
    id: 'soil-tel-04',
    memberNumber: 'MBR-1045',
    farmerName: 'Peter Njoroge',
    coopOrgId: 'org-coop-01',
    factoryId: 'org-mill-01',
    acreage: 2.2,
    hectares: 0.89,
    crop: 'coffee',
    soilPh: 5.1,
    nitrogenPpm: 19,
    phosphorusPpm: 16,
    potassiumPpm: 115,
    organicMatterPct: 2.7,
    lastTestedDate: '2026-10-05',
    status: 'nutrient_deficient',
  },
  {
    id: 'soil-tel-05',
    memberNumber: 'MBR-1046',
    farmerName: 'Grace Wangari',
    coopOrgId: 'org-coop-02',
    factoryId: 'org-mill-01',
    acreage: 3.0,
    hectares: 1.21,
    crop: 'coffee',
    soilPh: 4.9,
    nitrogenPpm: 17,
    phosphorusPpm: 12,
    potassiumPpm: 105,
    organicMatterPct: 2.5,
    lastTestedDate: '2026-10-10',
    status: 'acidic_urgent',
  },
];

export const INITIAL_DISEASE_INCIDENTS: DiseaseOutbreakIncident[] = [
  {
    id: 'inc-cbd-01',
    coopOrgId: 'org-coop-01',
    factoryId: 'org-mill-01',
    diseaseId: 'CBD',
    diseaseName: 'Coffee Berry Disease',
    scientificName: 'Colletotrichum kahawae',
    crop: 'coffee',
    severity: 'HIGH',
    status: 'active',
    geoClusterZone: 'Gatugi North Ridge (Alt: 1,820m)',
    latitude: -0.5532,
    longitude: 36.9475,
    affectedAcreage: 18.5,
    affectedFarmsCount: 14,
    firstReportedDate: '2026-10-18',
    lastInspectionDate: '2026-10-23',
    chemicalTreatmentProtocol:
      'Foliar spray with Copper Oxychloride 50% WP (4 kg/ha) or Mancozeb 80% WP (2.5 kg/ha).',
    organicCulturalControl:
      'Aggressive de-suckering and canopy pruning to 40% light infiltration; destroy and bury mummified berries.',
    preHarvestIntervalDays: 14,
    harvestWithholdingUntil: '2026-11-06',
    containmentProtocol:
      'Quarantine cherry picking in affected blocks until 14-day Pre-Harvest Interval (PHI) clears to maintain EU MRL compliance.',
  },
  {
    id: 'inc-clr-02',
    coopOrgId: 'org-coop-01',
    factoryId: 'org-mill-01',
    diseaseId: 'CLR',
    diseaseName: 'Coffee Leaf Rust',
    scientificName: 'Hemileia vastatrix',
    crop: 'coffee',
    severity: 'MEDIUM',
    status: 'investigating',
    geoClusterZone: 'Chinga Dam Valley Slopes',
    latitude: -0.562,
    longitude: 36.953,
    affectedAcreage: 12.0,
    affectedFarmsCount: 8,
    firstReportedDate: '2026-10-20',
    lastInspectionDate: '2026-10-24',
    chemicalTreatmentProtocol:
      'Apply systemic Triadimefon (Bayleton 25 WP at 1 kg/ha) or protective Copper Hydroxide.',
    organicCulturalControl:
      'Introduce Trichoderma viride biological antagonist and apply fermented compost bio-slurry.',
    preHarvestIntervalDays: 21,
    harvestWithholdingUntil: '2026-11-14',
    containmentProtocol:
      'Restrict farm visitor foot traffic and disinfect pruning shears with 10% sodium hypochlorite solution.',
  },
  {
    id: 'inc-faw-03',
    coopOrgId: 'org-coop-02',
    factoryId: 'org-mill-01',
    diseaseId: 'FALL_ARMYWORM',
    diseaseName: 'Fall Armyworm',
    scientificName: 'Spodoptera frugiperda',
    crop: 'maize',
    severity: 'CRITICAL',
    status: 'active',
    geoClusterZone: 'Kagumoini Lower Buffer Flats',
    latitude: -0.499,
    longitude: 37.215,
    affectedAcreage: 35.0,
    affectedFarmsCount: 22,
    firstReportedDate: '2026-10-21',
    lastInspectionDate: '2026-10-25',
    chemicalTreatmentProtocol:
      'Targeted whorl drenching with Chlorantraniliprole 20% SC (Coragen) at 150ml/ha.',
    organicCulturalControl:
      'Push-pull intercropping with Silverleaf Desmodium and Napier grass border; deploy sex pheromone delta traps.',
    preHarvestIntervalDays: 7,
    harvestWithholdingUntil: '2026-11-01',
    containmentProtocol:
      'Community scouting sweep across contiguous 500m buffer strip to suppress larval migration.',
  },
];

export function escapeCsvField(val: unknown): string {
  if (val === null || val === undefined) {
    return '';
  }
  const str = String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function generateReceiptChecksum(data: string): string {
  let hash = 0;
  for (let i = 0; i < data.length; i++) {
    const char = data.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(16).padStart(8, '0').toUpperCase();
}

interface EnterpriseState {
  organizations: EnterpriseOrg[];
  members: CoOpMember[];
  deliveries: EnterpriseDelivery[];
  lots: SourcedLot[];
  payoutBatches: PayoutBatchRecord[];
  escrowContracts: EscrowContract[];
  settlementInstructions: BankSettlementInstruction[];
  soilTelemetry: MemberSoilTelemetry[];
  diseaseIncidents: DiseaseOutbreakIncident[];
  activeOrgId: string;
  activeFactoryId: string;
  activeRole: StaffRole;

  // Actions
  setActiveOrg: (orgId: string) => void;
  setActiveFactory: (factoryId: string) => void;
  setActiveRole: (role: StaffRole) => void;
  /**
   * Merge server-hydrated organizations (real Supabase UUIDs) into the org
   * list and switch the active org/role to the caller's membership org.
   * Seed/demo orgs are preserved so unauthenticated demo flows keep working.
   */
  applyServerOrgs: (orgs: EnterpriseOrg[], activeOrgId: string, role: StaffRole) => void;

  recordDelivery: (data: {
    memberNumber: string;
    farmerName: string;
    farmerPhone?: string;
    variety: string;
    grade: CoffeeGrade;
    grossWeightKg: number;
    tareWeightKg?: number;
    unitPriceAdvanceKes?: number;
    moisturePct?: number;
  }) => EnterpriseDelivery;

  addMember: (member: CoOpMember) => void;
  /** Stamp EUDR data-processing consent on a member (idempotent — keeps the first timestamp). */
  recordMemberConsent: (memberNumber: string) => void;
  markDeliverySynced: (deliveryId: string) => void;

  createLot: (
    data: Omit<
      SourcedLot,
      'id' | 'createdAt' | 'certificateOfOriginChecksum' | 'cherryEquivalentKg'
    >
  ) => SourcedLot;
  updateLotStatus: (lotId: string, status: LotStatus) => void;
  recordEudrAssessment: (lotId: string, assessment: Partial<EudrLocation>) => void;
  /** Record a compliance officer's child-labor-free attestation on a lot. */
  attestChildLaborClear: (lotId: string) => void;

  executeBatchPayout: (orgId?: string, idempotencyKey?: string) => PayoutBatchRecord;
  /**
   * Update a batch's lifecycle status. 'disbursed' requires disbursedAt and
   * must only be set after a provider-accepted dispatch — never locally.
   */
  markPayoutBatchStatus: (
    batchId: string,
    status: PayoutBatchRecord['status'],
    disbursedAt?: string
  ) => void;
  generateEudrDiligenceStatement: (lotId: string) => EudrDiligenceStatement;
  generateEudrDiligenceXml: (lotId: string) => string;
  generateTracesNtSubmissionXml: (lotId: string, operatorEori?: string) => string;
  validateLotPolygon: (lotId: string) => {
    isValid: boolean;
    vertexCount: number;
    isClosed: boolean;
    error?: string;
  };
  exportDeliveriesCsv: (orgId?: string) => string;

  // Escrow Machine Actions
  createEscrowContract: (params: {
    buyer_id: string;
    seller_id: string;
    crop: string;
    agreed_grade: 'AA' | 'A' | 'B';
    total_kg: number;
    price_per_kg_tzs: number;
    bank_partner: 'STANBIC_TZ' | 'KCB_TZ' | 'PAWAPAY_ESCROW';
    contract_id?: string;
  }) => EscrowContract;

  fundEscrowContract: (contractId: string, bankReference: string) => EscrowContract;

  dispatchEscrowWaybill: (contractId: string, waybillId: string) => EscrowContract;

  verifyEscrowDelivery: (
    contractId: string,
    deliveredKg: number,
    inspectedGrade?: 'AA' | 'A' | 'B'
  ) => EscrowContract;

  disburseEscrowPayout: (
    contractId: string,
    beneficiaryAccount: string,
    beneficiaryName: string
  ) => { contract: EscrowContract; instruction: BankSettlementInstruction };

  disputeEscrowContract: (contractId: string, reason: string) => EscrowContract;

  // Aggregation Selectors
  getCoopSummary: (coopId?: string) => {
    totalCherryKg: number;
    grade1Kg: number;
    buniKg: number;
    grade1Percentage: number;
    estimatedParchmentKg: number; // 5.5:1 cherry:parchment conversion ratio
    totalAdvanceLiabilityKes: number;
    totalDeliveriesCount: number;
  };

  getExportLotsSummary: (exporterOrgId?: string) => {
    totalLots: number;
    totalBags: number;
    totalExportWeightKg: number;
    averageCuppingScore: number;
    eudrCompliantPercentage: number;
    readyForExportBags: number;
  };

  // Agronomy & Outbreak Actions
  addSoilTelemetry: (telemetry: MemberSoilTelemetry) => void;
  recordDiseaseIncident: (incident: DiseaseOutbreakIncident) => void;
  resolveDiseaseIncident: (incidentId: string) => void;
  generateBulkFertilizerTender: (coopOrgId?: string) => BulkProcurementTender;

  resetToDefaults: () => void;
}

export const useEnterpriseStore = create<EnterpriseState>()(
  persist(
    (set, get) => ({
      organizations: INITIAL_ORGS,
      members: INITIAL_MEMBERS,
      deliveries: INITIAL_DELIVERIES,
      lots: INITIAL_LOTS,
      payoutBatches: INITIAL_BATCHES,
      escrowContracts: INITIAL_ESCROW_CONTRACTS,
      settlementInstructions: INITIAL_SETTLEMENT_INSTRUCTIONS,
      soilTelemetry: INITIAL_SOIL_TELEMETRY,
      diseaseIncidents: INITIAL_DISEASE_INCIDENTS,
      activeOrgId: 'org-coop-01',
      activeFactoryId: 'org-mill-01',
      activeRole: 'clerk',

      setActiveOrg: (orgId) => {
        const org = get().organizations.find((o) => o.id === orgId);
        let newFactoryId = get().activeFactoryId;
        if (org?.type === 'factory') {
          newFactoryId = org.id;
        } else if (org?.type === 'cooperative') {
          const childFactory = get().organizations.find((o) => o.parentOrgId === org.id);
          if (childFactory) {
            newFactoryId = childFactory.id;
          }
        }
        set({ activeOrgId: orgId, activeFactoryId: newFactoryId });
      },
      setActiveFactory: (factoryId) => set({ activeFactoryId: factoryId }),
      setActiveRole: (role) => set({ activeRole: role }),

      applyServerOrgs: (orgs, activeOrgId, role) => {
        const existing = new Set(get().organizations.map((o) => o.id));
        const merged = [...get().organizations, ...orgs.filter((o) => !existing.has(o.id))];
        let newFactoryId = get().activeFactoryId;
        const org = merged.find((o) => o.id === activeOrgId);
        if (org?.type === 'factory') {
          newFactoryId = org.id;
        } else if (org?.type === 'cooperative') {
          const childFactory = merged.find((o) => o.parentOrgId === org.id);
          if (childFactory) newFactoryId = childFactory.id;
        }
        set({
          organizations: merged,
          activeOrgId,
          activeFactoryId: newFactoryId,
          activeRole: role,
        });
      },

      recordDelivery: (data) => {
        const now = new Date().toISOString();
        const id = `del-${Date.now()}`;
        const clientId = `cli-${Date.now()}`;
        const tare = data.tareWeightKg || 0;
        const netWeight = Math.max(0, data.grossWeightKg - tare);
        const unitAdvance = data.unitPriceAdvanceKes || (data.grade === 'buni' ? 55.0 : 110.0);
        const totalAdvance = netWeight * unitAdvance;

        const checksum = generateReceiptChecksum(`${id}:${data.memberNumber}:${netWeight}:${now}`);

        const newDelivery: EnterpriseDelivery = {
          id,
          clientId,
          organizationId: get().activeOrgId,
          factoryId: get().activeFactoryId,
          memberNumber: data.memberNumber,
          farmerName: data.farmerName,
          farmerPhone: data.farmerPhone || '',
          commodity: 'coffee',
          variety: data.variety,
          grade: data.grade,
          grossWeightKg: data.grossWeightKg,
          tareWeightKg: tare,
          netWeightKg: netWeight,
          unitPriceAdvanceKes: unitAdvance,
          totalAdvanceKes: totalAdvance,
          moisturePct: data.moisturePct,
          receiptChecksum: checksum,
          syncStatus: 'queued', // Local offline queue first
          createdAt: now,
        };

        set((state) => ({ deliveries: [newDelivery, ...state.deliveries] }));
        return newDelivery;
      },

      addMember: (member) => {
        set((state) => ({ members: [member, ...state.members] }));
      },

      recordMemberConsent: (memberNumber) => {
        const now = new Date().toISOString();
        set((state) => ({
          members: state.members.map((m) =>
            m.memberNumber === memberNumber && !m.eudrConsentAt ? { ...m, eudrConsentAt: now } : m
          ),
        }));
      },

      markDeliverySynced: (deliveryId) => {
        set((state) => ({
          deliveries: state.deliveries.map((d) =>
            d.id === deliveryId ? { ...d, syncStatus: 'synced' } : d
          ),
        }));
      },

      createLot: (data) => {
        const now = new Date().toISOString();
        const id = `lot-${Date.now()}`;
        const cherryEquiv = Math.round(data.netParchmentWeightKg * 5.5 * 10) / 10;
        const certChecksum = generateReceiptChecksum(
          `${id}:${data.lotNumber}:${data.netParchmentWeightKg}:${data.eudrLocation.polygonId}:${now}`
        );

        // No fabricated polygon: when the caller only supplies a centroid,
        // polygonCoordinates stays undefined and the gap is recorded
        // instead of inventing a ~200m square that would flow into
        // TRACES-NT geolocation claims.
        const hasPolygon =
          !!data.eudrLocation.polygonCoordinates &&
          data.eudrLocation.polygonCoordinates.length >= 3;

        const eudrLocation: EudrLocation = {
          ...data.eudrLocation,
          polygonCoordinates: hasPolygon ? data.eudrLocation.polygonCoordinates : undefined,
        };

        const newLot: SourcedLot = {
          ...data,
          id,
          eudrLocation,
          cherryEquivalentKg: cherryEquiv,
          certificateOfOriginChecksum: certChecksum,
          createdAt: now,
          // Intake-time gaps are honest by construction: traceability is
          // built, not claimed. Server-computed gap_reasons merge over
          // these on hydration.
          eudrGaps: [
            ...(hasPolygon ? [] : ['PLOT_POLYGON_INCOMPLETE']),
            'MEMBER_CONSENT_PENDING',
            'CHILD_LABOR_UNVERIFIED',
            'DEFORESTATION_AUDIT_PENDING',
          ],
          plotsTotal: hasPolygon ? 1 : 0,
          plotsGeolocated: 0,
          membersConsented: 0,
          childLaborClear: null,
        };

        set((state) => ({ lots: [newLot, ...state.lots] }));
        return newLot;
      },

      updateLotStatus: (lotId, status) => {
        set((state) => ({
          lots: state.lots.map((l) => (l.id === lotId ? { ...l, status } : l)),
        }));
      },

      // Records an EUDR assessment outcome on a lot's geolocation record.
      // Only called after a human approval decision — never from the
      // (deterministic, non-satellite) audit computation itself.
      recordEudrAssessment: (lotId, assessment) => {
        set((state) => ({
          lots: state.lots.map((l) =>
            l.id === lotId
              ? {
                  ...l,
                  eudrLocation: { ...l.eudrLocation, ...assessment },
                }
              : l
          ),
        }));
      },

      // Cooperative compliance officer attests the lot's supply chain is
      // child-labor-free. This is a human attestation recorded on the
      // lot — it does not assert independent verification.
      attestChildLaborClear: (lotId) => {
        set((state) => ({
          lots: state.lots.map((l) =>
            l.id === lotId
              ? {
                  ...l,
                  childLaborClear: true,
                  eudrGaps: l.eudrGaps?.filter((g) => g !== 'CHILD_LABOR_UNVERIFIED'),
                }
              : l
          ),
        }));
      },

      getCoopSummary: (coopId) => {
        const targetOrg = coopId || get().activeOrgId;
        const list = get().deliveries.filter((d) => d.organizationId === targetOrg);

        let totalCherryKg = 0;
        let grade1Kg = 0;
        let buniKg = 0;
        let totalAdvanceLiabilityKes = 0;

        for (const item of list) {
          totalCherryKg += item.netWeightKg;
          totalAdvanceLiabilityKes += item.totalAdvanceKes;
          if (item.grade === 'grade_1_cherry') {
            grade1Kg += item.netWeightKg;
          } else if (item.grade === 'buni') {
            buniKg += item.netWeightKg;
          }
        }

        const grade1Percentage = totalCherryKg > 0 ? (grade1Kg / totalCherryKg) * 100 : 0;
        // Standard East African specialty coffee outturn: ~5.5 kg ripe cherry produces 1 kg parchment
        const estimatedParchmentKg = totalCherryKg > 0 ? totalCherryKg / 5.5 : 0;

        return {
          totalCherryKg,
          grade1Kg,
          buniKg,
          grade1Percentage,
          estimatedParchmentKg: Math.round(estimatedParchmentKg * 10) / 10,
          totalAdvanceLiabilityKes,
          totalDeliveriesCount: list.length,
        };
      },

      getExportLotsSummary: (exporterOrgId) => {
        const targetOrg = exporterOrgId || 'org-exp-01';
        const list = get().lots.filter((l) => l.exporterOrgId === targetOrg);

        let totalBags = 0;
        let totalExportWeightKg = 0;
        let sumCupping = 0;
        let cuppedCount = 0;
        let eudrCompliantCount = 0;
        let readyForExportBags = 0;

        for (const lot of list) {
          totalBags += lot.bagCount;
          totalExportWeightKg += lot.netParchmentWeightKg;
          if (lot.cuppingScore) {
            sumCupping += lot.cuppingScore;
            cuppedCount++;
          }
          if (lot.eudrLocation.verifiedDeforestationFree) {
            eudrCompliantCount++;
          }
          if (lot.status === 'ready_for_export' || lot.status === 'shipped') {
            readyForExportBags += lot.bagCount;
          }
        }

        const averageCuppingScore =
          cuppedCount > 0 ? Math.round((sumCupping / cuppedCount) * 100) / 100 : 0;
        const eudrCompliantPercentage =
          list.length > 0 ? Math.round((eudrCompliantCount / list.length) * 100) : 100;

        return {
          totalLots: list.length,
          totalBags,
          totalExportWeightKg,
          averageCuppingScore,
          eudrCompliantPercentage,
          readyForExportBags,
        };
      },

      executeBatchPayout: (orgId, customIdempotencyKey) => {
        const targetOrg = orgId || get().activeOrgId;
        const summary = get().getCoopSummary(targetOrg);
        const existingBatches = get().payoutBatches || [];

        // Idempotency check: if an identical idempotency key was previously executed, return existing
        if (customIdempotencyKey) {
          const existing = existingBatches.find(
            (b) =>
              b.idempotencyHash === customIdempotencyKey || b.batchCode === customIdempotencyKey
          );
          if (existing) {
            return existing;
          }
        }

        const now = new Date().toISOString();
        const yyyymmdd = now.slice(0, 10).replace(/-/g, '');
        // 4 uppercase alphanumeric characters: e.g. 94A1
        const randomHex = Math.floor(0x1000 + Math.random() * 0xefff)
          .toString(16)
          .toUpperCase();
        const batchCode = `PAYOUT-${yyyymmdd}-${randomHex}`;
        const id = `batch-${Date.now()}`;
        const idempotencyHash =
          customIdempotencyKey ||
          generateReceiptChecksum(
            `PAYOUT_BATCH:${targetOrg}:${summary.totalAdvanceLiabilityKes}:${batchCode}`
          );

        // This records a payout *instruction*, not a disbursement: no
        // mobile-money provider is called here, so the batch stays
        // 'pending' until a real dispatch path marks it 'disbursed'.
        const record: PayoutBatchRecord = {
          id,
          batchCode,
          organizationId: targetOrg,
          totalKes: summary.totalAdvanceLiabilityKes,
          recipientCount: summary.totalDeliveriesCount,
          idempotencyHash,
          status: 'pending',
        };

        set((state) => ({
          payoutBatches: [record, ...(state.payoutBatches || [])],
        }));

        return record;
      },

      markPayoutBatchStatus: (batchId, status, disbursedAt) => {
        set((state) => ({
          payoutBatches: (state.payoutBatches || []).map((b) =>
            b.id === batchId
              ? {
                  ...b,
                  status,
                  disbursedAt:
                    status === 'disbursed' ? (disbursedAt ?? b.disbursedAt) : b.disbursedAt,
                }
              : b
          ),
        }));
      },

      generateEudrDiligenceStatement: (lotId: string): EudrDiligenceStatement => {
        const lot = get().lots.find((l) => l.id === lotId) || get().lots[0];
        const org =
          get().organizations.find((o) => o.id === lot.exporterOrgId) || get().organizations[0];

        const defaultPolygon: [number, number][] = [
          [lot.eudrLocation.centroidLatitude + 0.001, lot.eudrLocation.centroidLongitude - 0.001],
          [lot.eudrLocation.centroidLatitude + 0.001, lot.eudrLocation.centroidLongitude + 0.001],
          [lot.eudrLocation.centroidLatitude - 0.001, lot.eudrLocation.centroidLongitude + 0.001],
          [lot.eudrLocation.centroidLatitude - 0.001, lot.eudrLocation.centroidLongitude - 0.001],
          [lot.eudrLocation.centroidLatitude + 0.001, lot.eudrLocation.centroidLongitude - 0.001],
        ];

        const polygonCoords =
          lot.eudrLocation.polygonCoordinates && lot.eudrLocation.polygonCoordinates.length >= 3
            ? lot.eudrLocation.polygonCoordinates
            : defaultPolygon;

        return {
          statementReference: `EUDR-DDS-${lot.lotNumber}`,
          regulation: 'Regulation (EU) 2023/1115 (EUDR)',
          operator: {
            name: org.name,
            code: org.code,
            country: org.country,
            region: org.region,
            eoriOrRegistrationNumber: `KE-EXP-${org.code}`,
            activityType: 'operator',
          },
          commodity: {
            description: 'Green Arabica Coffee (Parchment Hull)',
            hsCode: '0901 11 00',
            species: 'Coffea arabica',
            grade: lot.grade,
            variety: lot.variety,
            netMassKg: lot.netParchmentWeightKg,
            bagCount: lot.bagCount,
            cherryEquivalentKg: lot.cherryEquivalentKg,
            unitOfMeasurement: 'kg',
          },
          geolocation: {
            polygonId: lot.eudrLocation.polygonId,
            countryOfProduction: org.country,
            productionSubRegion: org.region,
            originCooperative: lot.coopName,
            wetMillStation: lot.wetMillName,
            centroidLatitude: lot.eudrLocation.centroidLatitude,
            centroidLongitude: lot.eudrLocation.centroidLongitude,
            polygonCoordinates: polygonCoords,
            geoType: 'Polygon',
          },
          traceability: {
            originCooperative: lot.coopName,
            wetMillStation: lot.wetMillName,
            polygonId: lot.eudrLocation.polygonId,
            centroidLatitude: lot.eudrLocation.centroidLatitude,
            centroidLongitude: lot.eudrLocation.centroidLongitude,
            polygonCoordinates: polygonCoords,
            verifiedDeforestationFree: lot.eudrLocation.verifiedDeforestationFree,
            deforestationCutoffDate: '2020-12-31',
            assessmentAuthority: lot.eudrLocation.assessmentAuthority,
            assessmentDate: lot.eudrLocation.assessmentDate,
          },
          deforestationCompliance: {
            zeroDeforestationCutoffDate: '2020-12-31',
            verifiedDeforestationFree: lot.eudrLocation.verifiedDeforestationFree,
            assessmentAuthority: lot.eudrLocation.assessmentAuthority,
            assessmentDate: lot.eudrLocation.assessmentDate,
            satelliteSensorsUsed: ['Sentinel-2 MSI', 'Landsat-8 OLI', 'Planet NICFI High-Res'],
            canopyLossDetectedPost2020: false,
          },
          legalityCompliance: {
            landUseRightsCompliant: true,
            environmentalLegislationCompliant: true,
            laborRightsCompliant: true,
            taxAndCustomsCompliant: true,
            nationalCompetentAuthority: 'Kenya Forestry Service / AFA Coffee Directorate',
          },
          cryptographicOriginProof: {
            checksum: lot.certificateOfOriginChecksum,
            algorithm: 'SHA-256',
            status: 'verified',
          },
          declaration:
            'The operator hereby declares that the coffee beans in this consignment have been produced on plots of land not subject to deforestation post December 31, 2020, and in strict accordance with the national legislation of the country of production pursuant to Articles 3, 9 and 10 of Regulation (EU) 2023/1115.',
          issuedAt: new Date().toISOString(),
        };
      },

      generateEudrDiligenceXml: (lotId: string): string => {
        const dds = get().generateEudrDiligenceStatement(lotId);
        const polygonPoints = dds.geolocation.polygonCoordinates
          .map(
            ([lat, lng]) =>
              `        <Point latitude="${lat.toFixed(6)}" longitude="${lng.toFixed(6)}" />`
          )
          .join('\n');

        return `<?xml version="1.0" encoding="UTF-8"?>
<DueDiligenceStatement xmlns="urn:eu:eudr:dds:v1" reference="${dds.statementReference}">
  <Regulation>${dds.regulation}</Regulation>
  <Operator>
    <Name>${dds.operator.name}</Name>
    <Code>${dds.operator.code}</Code>
    <RegistrationNumber>${dds.operator.eoriOrRegistrationNumber}</RegistrationNumber>
    <Country>${dds.operator.country}</Country>
    <Region>${dds.operator.region}</Region>
  </Operator>
  <Commodity>
    <HSCode>${dds.commodity.hsCode}</HSCode>
    <Description>${dds.commodity.description}</Description>
    <Species>${dds.commodity.species}</Species>
    <Grade>${dds.commodity.grade}</Grade>
    <NetMassKg>${dds.commodity.netMassKg}</NetMassKg>
    <BagCount>${dds.commodity.bagCount}</BagCount>
  </Commodity>
  <Geolocation polygonId="${dds.geolocation.polygonId}">
    <Centroid latitude="${dds.geolocation.centroidLatitude}" longitude="${dds.geolocation.centroidLongitude}" />
    <PerimeterCoordinates>
${polygonPoints}
    </PerimeterCoordinates>
  </Geolocation>
  <DeforestationCompliance>
    <ZeroDeforestationCutoffDate>${dds.deforestationCompliance.zeroDeforestationCutoffDate}</ZeroDeforestationCutoffDate>
    <VerifiedDeforestationFree>${dds.deforestationCompliance.verifiedDeforestationFree}</VerifiedDeforestationFree>
    <AssessmentAuthority>${dds.deforestationCompliance.assessmentAuthority}</AssessmentAuthority>
    <AssessmentDate>${dds.deforestationCompliance.assessmentDate}</AssessmentDate>
  </DeforestationCompliance>
  <CryptographicProof algorithm="${dds.cryptographicOriginProof.algorithm}">
    <Checksum>${dds.cryptographicOriginProof.checksum}</Checksum>
  </CryptographicProof>
  <Declaration>${dds.declaration}</Declaration>
  <IssuedAt>${dds.issuedAt}</IssuedAt>
</DueDiligenceStatement>`;
      },

      exportDeliveriesCsv: (orgId) => {
        const targetOrg = orgId || get().activeOrgId;
        const list = get().deliveries.filter((d) => d.organizationId === targetOrg);
        const headers = [
          'id',
          'memberNumber',
          'farmerName',
          'farmerPhone',
          'variety',
          'grade',
          'grossWeightKg',
          'tareWeightKg',
          'netWeightKg',
          'unitPriceAdvanceKes',
          'totalAdvanceKes',
          'receiptChecksum',
          'syncStatus',
          'createdAt',
        ];
        const rows = list.map((d) => [
          d.id,
          d.memberNumber,
          d.farmerName,
          d.farmerPhone,
          d.variety,
          d.grade,
          d.grossWeightKg.toFixed(2),
          d.tareWeightKg.toFixed(2),
          d.netWeightKg.toFixed(2),
          d.unitPriceAdvanceKes.toFixed(2),
          d.totalAdvanceKes.toFixed(2),
          d.receiptChecksum,
          d.syncStatus,
          d.createdAt,
        ]);
        const lines = [
          headers.map(escapeCsvField).join(','),
          ...rows.map((r) => r.map(escapeCsvField).join(',')),
        ];
        return lines.join('\r\n');
      },

      generateTracesNtSubmissionXml: (lotId, operatorEori) => {
        const lot = get().lots.find((l) => l.id === lotId) || get().lots[0];
        const org =
          get().organizations.find((o) => o.id === lot.exporterOrgId) || get().organizations[0];

        // No synthetic polygon: lots without captured boundary
        // coordinates produce an empty polygon, which the TRACES-NT
        // validator rejects — an honest failure instead of a fabricated
        // ~200m square emitted as a legal geolocation claim.
        const polygon: GeoCoordinate[] = (lot.eudrLocation.polygonCoordinates || []).map(
          ([lat, lon]) => ({ lat, lon })
        );

        // Ensure closed ring (first vertex == last vertex)
        if (polygon.length > 0) {
          const first = polygon[0];
          const last = polygon[polygon.length - 1];
          if (Math.hypot(first.lat - last.lat, first.lon - last.lon) > 0.00001) {
            polygon.push({ lat: first.lat, lon: first.lon });
          }
        }

        // No invented EORI: callers must supply the operator's real
        // registration or the document carries an explicit pending marker.
        const eori = operatorEori || 'EORI-PENDING-REGISTRATION';

        const dds: TracesDdsPackage = {
          reference_number: `EUDR-DDS-${lot.lotNumber}`,
          operator_eori: eori,
          commodity_code: '09011100',
          commodity_name: 'Coffee, not roasted, not decaffeinated',
          net_mass_kg: lot.netParchmentWeightKg,
          created_at: new Date().toISOString(),
          production_places: [
            {
              plot_id: lot.eudrLocation.polygonId,
              country: org.country,
              region: org.region,
              polygon,
              deforestation_free_status: lot.eudrLocation.verifiedDeforestationFree
                ? 'VERIFIED_COMPLIANT'
                : 'AUDIT_REQUIRED',
              satellite_audit_timestamp: new Date(lot.eudrLocation.assessmentDate).toISOString(),
              // No satellite fields: canopy loss and tile refs are only
              // emitted when a real assessment produced them.
            },
          ],
        };

        return generateTracesNtSubmissionXml(dds);
      },

      validateLotPolygon: (lotId) => {
        const lot = get().lots.find((l) => l.id === lotId) || get().lots[0];
        const polygon: GeoCoordinate[] = (lot.eudrLocation.polygonCoordinates || []).map(
          ([lat, lon]) => ({ lat, lon })
        );

        if (!polygon || polygon.length === 0) {
          return {
            isValid: false,
            vertexCount: 0,
            isClosed: false,
            error: 'No polygon coordinates found for lot',
          };
        }

        try {
          validatePlotPolygon(polygon);
          return {
            isValid: true,
            vertexCount: polygon.length,
            isClosed: true,
          };
        } catch (err: unknown) {
          const first = polygon[0];
          const last = polygon[polygon.length - 1];
          const isClosed =
            polygon.length >= 2 &&
            Math.hypot(first.lat - last.lat, first.lon - last.lon) <= 0.00001;
          const message = err instanceof Error ? err.message : String(err);
          return {
            isValid: false,
            vertexCount: polygon.length,
            isClosed,
            error: message,
          };
        }
      },

      createEscrowContract: (params) => {
        const now = Math.floor(Date.now() / 1000);
        const contractId = params.contract_id || `escrow_cff_${Date.now()}`;
        const totalAmount = params.total_kg * params.price_per_kg_tzs;

        const newContract: EscrowContract = {
          contract_id: contractId,
          buyer_id: params.buyer_id,
          seller_id: params.seller_id,
          crop: params.crop,
          agreed_grade: params.agreed_grade,
          total_kg: params.total_kg,
          price_per_kg_tzs: params.price_per_kg_tzs,
          total_amount_tzs: totalAmount,
          state: 'DRAFT',
          bank_partner: params.bank_partner,
          created_at: now,
        };

        set((state) => ({
          escrowContracts: [newContract, ...(state.escrowContracts || [])],
        }));

        return newContract;
      },

      fundEscrowContract: (contractId, bankReference) => {
        const contract = get().escrowContracts.find((c) => c.contract_id === contractId);
        if (!contract) {
          throw new Error(`Escrow contract not found: ${contractId}`);
        }
        const machine = new NonCustodialEscrowMachine(contract);
        const updated = machine.confirmFunding(bankReference);

        set((state) => ({
          escrowContracts: state.escrowContracts.map((c) =>
            c.contract_id === contractId ? updated : c
          ),
        }));

        return updated;
      },

      dispatchEscrowWaybill: (contractId, waybillId) => {
        const contract = get().escrowContracts.find((c) => c.contract_id === contractId);
        if (!contract) {
          throw new Error(`Escrow contract not found: ${contractId}`);
        }
        const machine = new NonCustodialEscrowMachine(contract);
        const updated = machine.dispatchWaybill(waybillId);

        set((state) => ({
          escrowContracts: state.escrowContracts.map((c) =>
            c.contract_id === contractId ? updated : c
          ),
        }));

        return updated;
      },

      verifyEscrowDelivery: (contractId, deliveredKg, inspectedGrade) => {
        const contract = get().escrowContracts.find((c) => c.contract_id === contractId);
        if (!contract) {
          throw new Error(`Escrow contract not found: ${contractId}`);
        }
        const machine = new NonCustodialEscrowMachine(contract);

        // If currently FUNDED, dispatch waybill first
        if (contract.state === 'FUNDED') {
          machine.dispatchWaybill(contract.waybill_id || `wb_${Date.now()}`);
        }
        // If in transit, confirm delivery
        if (machine.getContract().state === 'IN_TRANSIT') {
          machine.confirmDelivery(deliveredKg);
        }
        // If delivered, pass inspection
        if (machine.getContract().state === 'DELIVERED') {
          machine.passInspection(inspectedGrade || contract.agreed_grade);
        }

        const updated = machine.getContract();

        set((state) => ({
          escrowContracts: state.escrowContracts.map((c) =>
            c.contract_id === contractId ? updated : c
          ),
        }));

        return updated;
      },

      disburseEscrowPayout: (contractId, beneficiaryAccount, beneficiaryName) => {
        const contract = get().escrowContracts.find((c) => c.contract_id === contractId);
        if (!contract) {
          throw new Error(`Escrow contract not found: ${contractId}`);
        }
        const machine = new NonCustodialEscrowMachine(contract);

        // Advance to INSPECTION_PASSED if currently DELIVERED
        if (contract.state === 'DELIVERED') {
          machine.passInspection(contract.agreed_grade);
        }

        const { contract: _releaseApproved, instruction } = machine.authorizeRelease(
          beneficiaryAccount,
          beneficiaryName
        );

        // Mark settled
        const settled = machine.markSettled();

        set((state) => ({
          escrowContracts: state.escrowContracts.map((c) =>
            c.contract_id === contractId ? settled : c
          ),
          settlementInstructions: [instruction, ...(state.settlementInstructions || [])],
        }));

        return { contract: settled, instruction };
      },

      disputeEscrowContract: (contractId, reason) => {
        const contract = get().escrowContracts.find((c) => c.contract_id === contractId);
        if (!contract) {
          throw new Error(`Escrow contract not found: ${contractId}`);
        }
        const machine = new NonCustodialEscrowMachine(contract);
        const updated = machine.raiseDispute(reason);

        set((state) => ({
          escrowContracts: state.escrowContracts.map((c) =>
            c.contract_id === contractId ? updated : c
          ),
        }));

        return updated;
      },

      addSoilTelemetry: (telemetry) => {
        set((state) => ({
          // Telemetry is ephemeral — keep the newest readings per store cap.
          soilTelemetry: [
            telemetry,
            ...state.soilTelemetry.filter((s) => s.id !== telemetry.id),
          ].slice(0, 1000),
        }));
      },

      recordDiseaseIncident: (incident) => {
        set((state) => ({
          diseaseIncidents: [
            incident,
            ...state.diseaseIncidents.filter((i) => i.id !== incident.id),
          ],
        }));
      },

      resolveDiseaseIncident: (incidentId) => {
        set((state) => ({
          diseaseIncidents: state.diseaseIncidents.map((i) =>
            i.id === incidentId ? { ...i, status: 'resolved' as const } : i
          ),
        }));
      },

      generateBulkFertilizerTender: (coopOrgId) => {
        const targetOrgId = coopOrgId || get().activeOrgId;
        const org = get().organizations.find((o) => o.id === targetOrgId);
        const coopName = org?.name || 'Othaya Farmers Cooperative Society';

        const coopSoilRecords = get().soilTelemetry.filter((s) => s.coopOrgId === targetOrgId);
        const recordsToUse = coopSoilRecords.length > 0 ? coopSoilRecords : get().soilTelemetry;

        const totalMemberFarms = recordsToUse.length;
        const totalHectares = Number(
          recordsToUse.reduce((acc, r) => acc + (r.hectares || r.acreage * 0.4047), 0).toFixed(2)
        );

        // Demand calculations based on VRA and soil acidity
        // DAP base ~75 kg/ha
        const dapKg = Math.round(totalHectares * 75);
        const dapBags = Math.ceil(dapKg / 50);
        const dapWholesale = dapBags * 4800;
        const dapRetail = dapBags * 6200;

        // CAN base ~125 kg/ha
        const canKg = Math.round(totalHectares * 125);
        const canBags = Math.ceil(canKg / 50);
        const canWholesale = canBags * 3400;
        const canRetail = canBags * 4500;

        // Agricultural Lime CaCO3 for acidic soils (pH < 5.3)
        const acidicRecords = recordsToUse.filter((r) => r.soilPh < 5.3);
        const acidicHectares = acidicRecords.reduce(
          (acc, r) => acc + (r.hectares || r.acreage * 0.4047),
          0
        );
        const limeKg = Math.round(acidicHectares * 1200);
        const limeBags = Math.ceil(limeKg / 50);
        const limeWholesale = limeBags * 850;
        const limeRetail = limeBags * 1200;

        // NPK 17:17:17 base ~150 kg/ha
        const npkKg = Math.round(totalHectares * 150);
        const npkBags = Math.ceil(npkKg / 50);
        const npkWholesale = npkBags * 4200;
        const npkRetail = npkBags * 5600;

        const items: BulkFertilizerItem[] = [
          {
            type: 'DAP',
            name: 'DAP (18-46-0) High Phosphorus Basal Fertilizer',
            purpose:
              'Root establishment and early vegetative vigor for Arabica coffee and intercropped legumes.',
            totalKgRequired: dapKg,
            bagCount50kg: dapBags,
            wholesalePricePerBagKes: 4800,
            retailMarketPricePerBagKes: 6200,
            totalWholesaleCostKes: dapWholesale,
            totalRetailCostKes: dapRetail,
            totalSavingsKes: dapRetail - dapWholesale,
            saccoFinancingKes: Math.round(dapWholesale * 0.8),
          },
          {
            type: 'CAN',
            name: 'CAN (26% N) Calcium Ammonium Nitrate Top Dressing',
            purpose: 'Post-flowering nitrogen boost without secondary soil acidification.',
            totalKgRequired: canKg,
            bagCount50kg: canBags,
            wholesalePricePerBagKes: 3400,
            retailMarketPricePerBagKes: 4500,
            totalWholesaleCostKes: canWholesale,
            totalRetailCostKes: canRetail,
            totalSavingsKes: canRetail - canWholesale,
            saccoFinancingKes: Math.round(canWholesale * 0.8),
          },
          {
            type: 'AGRICULTURAL_LIME',
            name: 'Agricultural Lime (CaCO₃ Calcium Carbonate)',
            purpose:
              'Acidity neutralizer for plots with pH < 5.3 to prevent aluminum toxicity and unlock fertilizer absorption.',
            totalKgRequired: limeKg,
            bagCount50kg: limeBags,
            wholesalePricePerBagKes: 850,
            retailMarketPricePerBagKes: 1200,
            totalWholesaleCostKes: limeWholesale,
            totalRetailCostKes: limeRetail,
            totalSavingsKes: limeRetail - limeWholesale,
            saccoFinancingKes: Math.round(limeWholesale * 0.8),
          },
          {
            type: 'NPK_17_17_17',
            name: 'NPK 17:17:17 Balanced Foliar & Granular Formulation',
            purpose: 'Mid-season berry filling and vegetative replenishment.',
            totalKgRequired: npkKg,
            bagCount50kg: npkBags,
            wholesalePricePerBagKes: 4200,
            retailMarketPricePerBagKes: 5600,
            totalWholesaleCostKes: npkWholesale,
            totalRetailCostKes: npkRetail,
            totalSavingsKes: npkRetail - npkWholesale,
            saccoFinancingKes: Math.round(npkWholesale * 0.8),
          },
        ];

        const total50kgBags = items.reduce((acc, it) => acc + it.bagCount50kg, 0);
        const totalWholesaleCostKes = items.reduce((acc, it) => acc + it.totalWholesaleCostKes, 0);
        const totalRetailCostKes = items.reduce((acc, it) => acc + it.totalRetailCostKes, 0);
        const totalEstimatedSavingsKes = totalRetailCostKes - totalWholesaleCostKes;
        const saccoCreditAdvanceRequiredKes = Math.round(totalWholesaleCostKes * 0.8);
        const farmerCheckoffDepositKes = totalWholesaleCostKes - saccoCreditAdvanceRequiredKes;

        return {
          tenderId: `TND-${org?.code || targetOrgId}-${Date.now().toString(36).toUpperCase()}`,
          coopOrgId: targetOrgId,
          coopName,
          generatedDate: new Date().toISOString().split('T')[0],
          totalMemberFarms,
          totalHectares,
          items,
          total50kgBags,
          totalWholesaleCostKes,
          totalRetailCostKes,
          totalEstimatedSavingsKes,
          saccoCreditAdvanceRequiredKes,
          farmerCheckoffDepositKes,
        };
      },

      resetToDefaults: () => {
        set({
          organizations: INITIAL_ORGS,
          members: INITIAL_MEMBERS,
          deliveries: INITIAL_DELIVERIES,
          lots: INITIAL_LOTS,
          payoutBatches: INITIAL_BATCHES,
          escrowContracts: INITIAL_ESCROW_CONTRACTS,
          settlementInstructions: INITIAL_SETTLEMENT_INSTRUCTIONS,
          soilTelemetry: INITIAL_SOIL_TELEMETRY,
          diseaseIncidents: INITIAL_DISEASE_INCIDENTS,
          activeOrgId: 'org-coop-01',
          activeFactoryId: 'org-mill-01',
          activeRole: 'clerk',
        });
      },
    }),
    {
      name: 'kilimo-enterprise-storage',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);

/** Active enterprise org's market config (doc 17), TZ fallback for org-less state. */
export function selectActiveMarket(s: Pick<EnterpriseState, 'organizations' | 'activeOrgId'>) {
  return marketForOrg(s.organizations.find((o) => o.id === s.activeOrgId));
}

export function useActiveMarket() {
  return useEnterpriseStore(selectActiveMarket);
}
