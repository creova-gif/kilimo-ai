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

export type OrgType = 'exporter' | 'cooperative' | 'factory';
export type StaffRole = 'clerk' | 'treasurer' | 'exporter_staff' | 'board_member' | 'admin';
export type CoffeeGrade = 'grade_1_cherry' | 'grade_2_cherry' | 'buni';
export type ExportCoffeeGrade = 'AA' | 'AB' | 'PB' | 'C' | 'E';
export type LotStatus = 'registered' | 'processing' | 'cupped' | 'ready_for_export' | 'shipped';

export interface EudrLocation {
  polygonId: string;
  centroidLatitude: number;
  centroidLongitude: number;
  verifiedDeforestationFree: boolean;
  assessmentDate: string;
  assessmentAuthority: string;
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
      verifiedDeforestationFree: true,
      assessmentDate: '2026-04-01',
      assessmentAuthority: 'Kenya Forestry Service / EUDR Registry',
    },
    certificateOfOriginChecksum: '33C910B8D4AA',
    createdAt: '2026-10-22T08:00:00.000Z',
  },
];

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
      activeOrgId: 'org-coop-01',
      activeFactoryId: 'org-mill-01',
      activeRole: 'clerk',

      setActiveOrg: (orgId) => set({ activeOrgId: orgId }),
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

        const newLot: SourcedLot = {
          ...data,
          id,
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

      resetToDefaults: () => {
        set({
          organizations: INITIAL_ORGS,
          members: INITIAL_MEMBERS,
          deliveries: INITIAL_DELIVERIES,
          lots: INITIAL_LOTS,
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
