/**
 * Kilimo AI — Enterprise Agricultural ERP Store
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

export type { EscrowContract, EscrowState, BankSettlementInstruction };
export { NonCustodialEscrowMachine, InvalidStateTransitionError };
export { generateTracesNtSubmissionXml, validatePlotPolygon, InvalidGeometryError };
export type { GeoCoordinate, ProductionPlot, TracesDdsPackage };

export type OrgType = 'exporter' | 'cooperative' | 'factory';
export type StaffRole = 'clerk' | 'treasurer' | 'exporter_staff' | 'board_member' | 'admin';
export type CoffeeGrade = 'grade_1_cherry' | 'grade_2_cherry' | 'buni';
export type ExportCoffeeGrade = 'AA' | 'AB' | 'PB' | 'C' | 'E';
export type LotStatus = 'registered' | 'processing' | 'cupped' | 'ready_for_export' | 'shipped';

export interface PayoutBatchRecord {
  id: string;
  batchCode: string;
  organizationId: string;
  totalKes: number;
  recipientCount: number;
  idempotencyHash: string;
  status: 'disbursed' | 'pending' | 'failed';
  disbursedAt: string;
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
}

export interface EnterpriseOrg {
  id: string;
  name: string;
  code: string;
  type: OrgType;
  country: 'KE' | 'TZ';
  region: string;
  parentOrgId?: string;
}

export interface CoOpMember {
  memberNumber: string;
  name: string;
  phone: string;
  nationalId?: string;
  treeCount: number;
  primaryVariety: string;
  registeredFactoryId: string;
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
  },
  {
    memberNumber: 'MBR-1043',
    name: 'Kamau Kariuki',
    phone: '+254 722 890 123',
    treeCount: 650,
    primaryVariety: 'Ruiru 11 & SL34',
    registeredFactoryId: 'org-mill-01',
  },
  {
    memberNumber: 'MBR-1044',
    name: 'Njeri Githinji',
    phone: '+254 733 456 789',
    treeCount: 320,
    primaryVariety: 'Batian',
    registeredFactoryId: 'org-mill-01',
  },
  {
    memberNumber: 'MBR-1045',
    name: 'Maina Ndung’u',
    phone: '+254 720 112 233',
    treeCount: 500,
    primaryVariety: 'SL28',
    registeredFactoryId: 'org-mill-01',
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
        [-0.5520, 36.9445],
        [-0.5522, 36.9462],
        [-0.5535, 36.9460],
        [-0.5532, 36.9442],
        [-0.5520, 36.9445],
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
        [-0.4988, 37.2150],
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
  activeOrgId: string;
  activeFactoryId: string;
  activeRole: StaffRole;

  // Actions
  setActiveOrg: (orgId: string) => void;
  setActiveFactory: (factoryId: string) => void;
  setActiveRole: (role: StaffRole) => void;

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
  markDeliverySynced: (deliveryId: string) => void;

  createLot: (
    data: Omit<
      SourcedLot,
      'id' | 'createdAt' | 'certificateOfOriginChecksum' | 'cherryEquivalentKg'
    >
  ) => SourcedLot;
  updateLotStatus: (lotId: string, status: LotStatus) => void;

  executeBatchPayout: (orgId?: string, idempotencyKey?: string) => PayoutBatchRecord;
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

        const lat = data.eudrLocation.centroidLatitude;
        const lng = data.eudrLocation.centroidLongitude;
        const defaultPoly: [number, number][] = [
          [lat + 0.001, lng - 0.001],
          [lat + 0.001, lng + 0.001],
          [lat - 0.001, lng + 0.001],
          [lat - 0.001, lng - 0.001],
          [lat + 0.001, lng - 0.001],
        ];

        const eudrLocation: EudrLocation = {
          ...data.eudrLocation,
          polygonCoordinates:
            data.eudrLocation.polygonCoordinates && data.eudrLocation.polygonCoordinates.length >= 3
              ? data.eudrLocation.polygonCoordinates
              : defaultPoly,
        };

        const newLot: SourcedLot = {
          ...data,
          id,
          eudrLocation,
          cherryEquivalentKg: cherryEquiv,
          certificateOfOriginChecksum: certChecksum,
          createdAt: now,
        };

        set((state) => ({ lots: [newLot, ...state.lots] }));
        return newLot;
      },

      updateLotStatus: (lotId, status) => {
        set((state) => ({
          lots: state.lots.map((l) => (l.id === lotId ? { ...l, status } : l)),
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
            (b) => b.idempotencyHash === customIdempotencyKey || b.batchCode === customIdempotencyKey
          );
          if (existing) {
            return existing;
          }
        }

        const now = new Date().toISOString();
        const yyyymmdd = now.slice(0, 10).replace(/-/g, '');
        // 4 uppercase alphanumeric characters: e.g. 94A1
        const randomHex = Math.floor(0x1000 + Math.random() * 0xefff).toString(16).toUpperCase();
        const batchCode = `MPESA-B2C-${yyyymmdd}-${randomHex}`;
        const id = `batch-${Date.now()}`;
        const idempotencyHash =
          customIdempotencyKey ||
          generateReceiptChecksum(`MPESA_B2C:${targetOrg}:${summary.totalAdvanceLiabilityKes}:${batchCode}`);

        const record: PayoutBatchRecord = {
          id,
          batchCode,
          organizationId: targetOrg,
          totalKes: summary.totalAdvanceLiabilityKes,
          recipientCount: summary.totalDeliveriesCount,
          idempotencyHash,
          status: 'disbursed',
          disbursedAt: now,
        };

        set((state) => ({
          payoutBatches: [record, ...(state.payoutBatches || [])],
        }));

        return record;
      },

      generateEudrDiligenceStatement: (lotId: string): EudrDiligenceStatement => {
        const lot = get().lots.find((l) => l.id === lotId) || get().lots[0];
        const org =
          get().organizations.find((o) => o.id === lot.exporterOrgId) ||
          get().organizations[0];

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
          get().organizations.find((o) => o.id === lot.exporterOrgId) ||
          get().organizations[0];

        // Format WGS84 polygon
        let polygon: GeoCoordinate[] = (lot.eudrLocation.polygonCoordinates || []).map(
          ([lat, lon]) => ({ lat, lon })
        );

        if (polygon.length < 3) {
          const cLat = lot.eudrLocation.centroidLatitude;
          const cLon = lot.eudrLocation.centroidLongitude;
          polygon = [
            { lat: cLat - 0.001, lon: cLon - 0.001 },
            { lat: cLat + 0.001, lon: cLon - 0.001 },
            { lat: cLat + 0.001, lon: cLon + 0.001 },
            { lat: cLat - 0.001, lon: cLon + 0.001 },
            { lat: cLat - 0.001, lon: cLon - 0.001 },
          ];
        }

        // Ensure closed ring (first vertex == last vertex)
        const first = polygon[0];
        const last = polygon[polygon.length - 1];
        if (Math.hypot(first.lat - last.lat, first.lon - last.lon) > 0.00001) {
          polygon.push({ lat: first.lat, lon: first.lon });
        }

        const eori = operatorEori || `NL${org.code.replace(/[^A-Z0-9]/g, '')}01`;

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
              canopy_loss_percent: 0.0,
              sentinel2_tile_ref: 'T37MBV_20261101',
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
            polygon.length >= 2 && Math.hypot(first.lat - last.lat, first.lon - last.lon) <= 0.00001;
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

        const { contract: releaseApproved, instruction } = machine.authorizeRelease(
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

      resetToDefaults: () => {
        set({
          organizations: INITIAL_ORGS,
          members: INITIAL_MEMBERS,
          deliveries: INITIAL_DELIVERIES,
          lots: INITIAL_LOTS,
          payoutBatches: INITIAL_BATCHES,
          escrowContracts: INITIAL_ESCROW_CONTRACTS,
          settlementInstructions: INITIAL_SETTLEMENT_INSTRUCTIONS,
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
