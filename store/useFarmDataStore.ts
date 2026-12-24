/**
 * RillField — Farm Data Store
 *
 * One persisted Zustand store backing the six "missing feature" PRD pages:
 *   - Livestock
 *   - Inventory
 *   - Insurance Hub
 *   - Input Supply (orders)
 *   - Peer Groups
 *   - Expert Consultations
 *   - P&L ledger entries (drives the RillBadge PDF export)
 *
 * Phase 1 wires UI + state. Phase 2 swaps `useEffect` data loaders for
 * Supabase queries; the shapes here are already DB-friendly.
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ─── Livestock ───────────────────────────────────────────────────────────────
export type LivestockSpecies = 'cattle' | 'goat' | 'sheep' | 'poultry' | 'pig';

export interface LivestockAnimal {
  id: string;
  tag: string; // ear-tag / RFID
  species: LivestockSpecies;
  name?: string;
  birthDate?: string;
  weightKg?: number;
  lastVaccineDate?: string;
  nextVaccineDue?: string;
  healthStatus: 'healthy' | 'attention' | 'sick';
  notes?: string;
}

// ─── Inventory ───────────────────────────────────────────────────────────────
export type InventoryUnit = 'kg' | 'L' | 'bag' | 'piece' | 'pack';

export interface InventoryItem {
  id: string;
  name: string;
  category: 'seed' | 'fertilizer' | 'pesticide' | 'feed' | 'tool' | 'other';
  unit: InventoryUnit;
  qty: number;
  lowStockAt: number;
  costPerUnitTZS?: number;
  expiresOn?: string;
  supplier?: string;
}

// ─── Insurance ───────────────────────────────────────────────────────────────
export type InsurancePolicyStatus = 'browse' | 'pending' | 'active' | 'expired' | 'claimed';

export interface InsurancePolicy {
  id: string;
  product: string; // e.g. "Drought Shield — Maize"
  provider: string;
  coverage: 'crop' | 'livestock';
  premiumTZS: number;
  payoutMaxTZS: number;
  termMonths: number;
  status: InsurancePolicyStatus;
  desc?: string;
  startedAt?: string;
  expiresAt?: string;
  claimReason?: string;
  claimAmountTZS?: number;
  payoutTxId?: string;
  statutoryPolicyNumber?: string;
  parametricPolicyId?: string;
  satelliteRiskScore?: number;
  triggerThresholdMm?: number;
  observedRainfallMm?: number;
}

// ─── Input Supply ────────────────────────────────────────────────────────────
export type InputOrderStatus = 'cart' | 'placed' | 'dispatched' | 'delivered' | 'cancelled';

export interface InputSupplier {
  id: string;
  name: string;
  vetted: boolean;
  region: string;
  rating: number; // 0–5
  category: string;
  /** Seed/demo suppliers carry no real verification — UI must badge them. */
  isSample?: boolean;
}

export interface InputOrder {
  id: string;
  supplierId: string;
  supplierName?: string;
  itemName: string;
  sku?: string;
  qty: number;
  unit: InventoryUnit;
  totalTZS: number;
  status: InputOrderStatus;
  expectedDelivery?: string;
  placedAt: string;
  poNumber?: string;
  orchestratorPoId?: string;
  pickupVerificationCode?: string;
  whatsappDispatchedAt?: string;
  cascadedFromSupplierId?: string;
  cascadedFromSupplierName?: string;
  cascadeCount?: number;
}

// ─── Peer Groups ─────────────────────────────────────────────────────────────
export interface PeerGroup {
  id: string;
  name: string;
  topic: string; // e.g. "Maize · Arusha"
  region: string;
  memberCount: number;
  joined: boolean;
  lastActivity?: string;
}

export interface PeerPost {
  id: string;
  groupId: string;
  author: string;
  body: string;
  createdAt: string;
}

// ─── Expert Consultations ────────────────────────────────────────────────────
export type ConsultationStatus =
  | 'available'
  | 'requested'
  | 'scheduled'
  | 'completed'
  | 'cancelled';

export interface Expert {
  id: string;
  name: string;
  specialty: string; // e.g. "Soil & Fertility"
  yearsExperience: number;
  languages: string[];
  ratePerHourTZS: number;
  rating: number;
  avatarUrl?: string;
}

export interface Consultation {
  id: string;
  expertId: string;
  scheduledFor?: string;
  status: ConsultationStatus;
  channel: 'video' | 'chat';
  topic: string;
}

// ─── P&L Ledger ──────────────────────────────────────────────────────────────
/**
 * Provenance of a ledger entry. Mirrors the `agro_ledger.source` column
 * (supabase/migrations/20260625000000_agro_ledger.sql).
 *
 * CRE-179 legal hold: a MISSING source means real data. Entries persisted
 * before this field existed have no source and are treated as real (fail
 * closed). Do not back-fill 'synthetic' onto existing entries; only the
 * fixtures in lib/credit/fixtures/ may set it.
 */
export type LedgerSource = 'synthetic' | 'self_reported' | 'verified';

export interface LedgerEntry {
  id: string;
  date: string; // ISO
  category: string; // e.g. "Sale · Maize", "Input · Fertilizer"
  description: string;
  amountTZS: number; // +income / -expense
  source?: LedgerSource;
}

// ─── Store ───────────────────────────────────────────────────────────────────
export interface FarmDataSnapshot {
  livestock: LivestockAnimal[];
  inventory: InventoryItem[];
  insurance: InsurancePolicy[];
  suppliers: InputSupplier[];
  orders: InputOrder[];
  groups: PeerGroup[];
  posts: PeerPost[];
  experts: Expert[];
  consultations: Consultation[];
  ledger: LedgerEntry[];
}

interface FarmDataState extends FarmDataSnapshot {
  // Collections
  livestock: LivestockAnimal[];
  inventory: InventoryItem[];
  insurance: InsurancePolicy[];
  suppliers: InputSupplier[];
  orders: InputOrder[];
  groups: PeerGroup[];
  posts: PeerPost[];
  experts: Expert[];
  consultations: Consultation[];
  ledger: LedgerEntry[];
  /** Saved real/local collections while the opt-in demo session is active. */
  demoSnapshot: FarmDataSnapshot | null;

  // Demo lifecycle
  enterDemoSession: () => void;
  exitDemoSession: () => void;

  // Livestock
  addAnimal: (a: Omit<LivestockAnimal, 'id'>) => void;
  updateAnimal: (id: string, patch: Partial<LivestockAnimal>) => void;
  removeAnimal: (id: string) => void;

  // Inventory
  addItem: (i: Omit<InventoryItem, 'id'>) => void;
  adjustItem: (id: string, delta: number) => void;
  removeItem: (id: string) => void;

  // Insurance
  enrollPolicy: (id: string, policyTemplate?: Partial<InsurancePolicy>) => void;
  fileClaim: (id: string, reason: string, amountTZS: number, payoutTxId?: string) => void;

  // Input Supply
  placeOrder: (o: Omit<InputOrder, 'id' | 'placedAt' | 'status'>) => void;
  advanceOrder: (id: string, status: InputOrderStatus) => void;
  updateOrder: (id: string, patch: Partial<InputOrder>) => void;

  // Peer Groups
  joinGroup: (id: string) => void;
  leaveGroup: (id: string) => void;
  addPost: (groupId: string, author: string, body: string) => void;

  // Consultations
  requestConsultation: (expertId: string, topic: string, channel: 'video' | 'chat') => void;
  cancelConsultation: (id: string) => void;

  // Ledger
  addLedgerEntry: (e: Omit<LedgerEntry, 'id'> & { id?: string }) => void;
  removeLedgerEntry: (id: string) => void;
}

// ─── Seeds ───────────────────────────────────────────────────────────────────
// Inventory starts empty — a hardcoded stock list showed every new user 4
// items they never bought. inventory.tsx renders a real empty state.
const SEED_INVENTORY: InventoryItem[] = [];

// Browsable catalog only. p2 used to be seeded as an 'active' policy, showing
// every new user as covered by a policy they never bought and feeding a false
// hasActiveInsurance into the credit score (lib/credit/score.ts).
const SEED_INSURANCE: InsurancePolicy[] = [
  {
    id: 'p1',
    product: 'Drought Shield — Maize',
    provider: 'Britam',
    coverage: 'crop',
    premiumTZS: 45_000,
    payoutMaxTZS: 1_200_000,
    termMonths: 6,
    status: 'browse',
  },
  {
    id: 'p2',
    product: 'Cattle Mortality Cover',
    provider: 'ACRE Africa',
    coverage: 'livestock',
    premiumTZS: 80_000,
    payoutMaxTZS: 2_500_000,
    termMonths: 12,
    status: 'browse',
  },
  {
    id: 'p3',
    product: 'Hail & Flood — Mixed Crops',
    provider: 'Jubilee',
    coverage: 'crop',
    premiumTZS: 62_000,
    payoutMaxTZS: 1_800_000,
    termMonths: 6,
    status: 'browse',
  },
];

const SEED_SUPPLIERS: InputSupplier[] = [
  {
    id: 's1',
    name: 'Mfano Agrovet Arusha',
    vetted: true,
    region: 'Arusha',
    rating: 4.7,
    category: 'Fertilizer',
    isSample: true,
  },
  {
    id: 's2',
    name: 'Mfano Mbegu Arusha',
    vetted: true,
    region: 'Arusha',
    rating: 4.8,
    category: 'Seed',
    isSample: true,
  },
  {
    id: 's3',
    name: 'Mfano Dawa Dar es Salaam',
    vetted: true,
    region: 'Dar es Salaam',
    rating: 4.5,
    category: 'Pesticide',
    isSample: true,
  },
  {
    id: 's4',
    name: 'Mfano Supplies Mbeya',
    vetted: false,
    region: 'Mbeya',
    rating: 4.1,
    category: 'General',
    isSample: true,
  },
  {
    id: 's5',
    name: 'Mfano Mbegu Tanzania',
    vetted: true,
    region: 'Arusha',
    rating: 4.6,
    category: 'Seed',
    isSample: true,
  },
  {
    id: 's6',
    name: 'Mfano Dawa Tanzania',
    vetted: true,
    region: 'Dar es Salaam',
    rating: 4.4,
    category: 'Pesticide',
    isSample: true,
  },
  {
    id: 's7',
    name: 'Mfano Koperative Kilimanjaro',
    vetted: true,
    region: 'Kilimanjaro',
    rating: 4.9,
    category: 'General',
    isSample: true,
  },
  {
    id: 's8',
    name: 'Mfano Mbolea Dodoma',
    vetted: false,
    region: 'Dodoma',
    rating: 3.9,
    category: 'Fertilizer',
    isSample: true,
  },
  {
    id: 's9',
    name: 'Mfano Agro Tanzania',
    vetted: true,
    region: 'Dar es Salaam',
    rating: 4.3,
    category: 'Pesticide',
    isSample: true,
  },
];

// No real supplier-ordering backend exists anywhere in this codebase (no
// order-placement edge function, no email/SMS/API call to any supplier).
// This used to pre-seed every user with a fake already-"dispatched" order
// for CAN Fertilizer from a real company (YARA East Africa, supplierId
// 's1'), complete with a "Confirm Delivery" button — an order the user
// never placed, from a real named business, that would never actually
// arrive since nothing was ever sent anywhere. Real users start with zero
// orders; see handleOrderSample in app/input-supply.tsx for the matching
// fix to the "Order Sample" button.
const SEED_ORDERS: InputOrder[] = [];

// Public group directory; membership only comes from joinGroup().
const SEED_GROUPS: PeerGroup[] = [
  {
    id: 'g1',
    name: 'Wakulima wa Mahindi · Arusha',
    topic: 'Maize · Arusha',
    region: 'Arusha',
    memberCount: 482,
    joined: false,
    lastActivity: new Date(Date.now() - 30 * 60_000).toISOString(),
  },
  {
    id: 'g2',
    name: 'Mpunga Bora Mbeya',
    topic: 'Rice · Mbeya',
    region: 'Mbeya',
    memberCount: 211,
    joined: false,
    lastActivity: new Date(Date.now() - 6 * 3600_000).toISOString(),
  },
  {
    id: 'g3',
    name: "Ufugaji wa Ng'ombe · Taifa",
    topic: 'Dairy Cattle',
    region: 'National',
    memberCount: 893,
    joined: false,
    lastActivity: new Date(Date.now() - 2 * 3600_000).toISOString(),
  },
  {
    id: 'g4',
    name: 'Korosho Tanzania · Mtwara',
    topic: 'Cashew · Mtwara',
    region: 'Mtwara',
    memberCount: 1240,
    joined: false,
    lastActivity: new Date(Date.now() - 45 * 60_000).toISOString(),
  },
  {
    id: 'g5',
    name: 'Kahawa ya Kilimanjaro',
    topic: 'Coffee · Kilimanjaro',
    region: 'Kilimanjaro',
    memberCount: 678,
    joined: false,
    lastActivity: new Date(Date.now() - 3 * 3600_000).toISOString(),
  },
  {
    id: 'g6',
    name: 'Wakulima Wanawake Iringa',
    topic: 'Mixed Crops · Iringa',
    region: 'Iringa',
    memberCount: 344,
    joined: false,
    lastActivity: new Date(Date.now() - 12 * 3600_000).toISOString(),
  },
  {
    id: 'g7',
    name: 'Horticulture Hub · Arusha',
    topic: 'Vegetables · Arusha',
    region: 'Arusha',
    memberCount: 529,
    joined: false,
    lastActivity: new Date(Date.now() - 1 * 3600_000).toISOString(),
  },
];

const SEED_POSTS: PeerPost[] = [
  {
    id: 'p1',
    groupId: 'g1',
    author: 'Asha M.',
    body: 'Bei ya mahindi imepanda Soko la Arusha leo — TZS 920/kg.',
    createdAt: new Date(Date.now() - 45 * 60_000).toISOString(),
  },
  {
    id: 'p2',
    groupId: 'g1',
    author: 'John K.',
    body: 'Nimepata Maize Streak kwenye plot 3. Sasa nasubiri ushauri wa AgroNudge.',
    createdAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
  },
];

const SEED_EXPERTS: Expert[] = [
  {
    id: 'e1',
    name: 'Dkt. Esther Mushi',
    specialty: 'Udongo & Mbolea',
    yearsExperience: 14,
    languages: ['Kiswahili', 'English'],
    ratePerHourTZS: 35_000,
    rating: 4.9,
    avatarUrl: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=200',
  },
  {
    id: 'e2',
    name: 'Bw. Daudi Kileo',
    specialty: 'Wadudu & Magonjwa',
    yearsExperience: 9,
    languages: ['Kiswahili'],
    ratePerHourTZS: 25_000,
    rating: 4.7,
  },
  {
    id: 'e3',
    name: 'Dkt. Neema Kessy',
    specialty: 'Afya ya Mifugo',
    yearsExperience: 18,
    languages: ['Kiswahili', 'English'],
    ratePerHourTZS: 40_000,
    rating: 4.95,
    avatarUrl: 'https://images.unsplash.com/photo-1594824476967-48c8b964273f?w=200',
  },
  {
    id: 'e4',
    name: 'Bw. Joseph Mramba',
    specialty: 'Kahawa & Korosho',
    yearsExperience: 22,
    languages: ['Kiswahili', 'English'],
    ratePerHourTZS: 45_000,
    rating: 4.88,
  },
  {
    id: 'e5',
    name: 'Bi. Grace Lyimo',
    specialty: 'Bustani & Mboga',
    yearsExperience: 11,
    languages: ['Kiswahili', 'English', 'French'],
    ratePerHourTZS: 30_000,
    rating: 4.82,
    avatarUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200',
  },
  {
    id: 'e6',
    name: 'Bw. Hassan Juma',
    specialty: 'Umwagiliaji & Maji',
    yearsExperience: 15,
    languages: ['Kiswahili', 'Arabic'],
    ratePerHourTZS: 32_000,
    rating: 4.76,
  },
  {
    id: 'e7',
    name: 'Dkt. Amina Suleiman',
    specialty: 'Mpunga & Nafaka',
    yearsExperience: 12,
    languages: ['Kiswahili', 'English'],
    ratePerHourTZS: 38_000,
    rating: 4.91,
    avatarUrl: 'https://images.unsplash.com/photo-1582750433449-648ed127bb54?w=200',
  },
  {
    id: 'e8',
    name: 'Bw. Peter Nkwame',
    specialty: 'Biashara ya Mazao',
    yearsExperience: 8,
    languages: ['Kiswahili', 'English'],
    ratePerHourTZS: 22_000,
    rating: 4.65,
  },
  {
    id: 'e9',
    name: 'Dkt. Fatuma Rashidi',
    specialty: 'Viumbe-Hai & Organic',
    yearsExperience: 16,
    languages: ['Kiswahili', 'English'],
    ratePerHourTZS: 42_000,
    rating: 4.93,
    avatarUrl: 'https://images.unsplash.com/photo-1607746882042-944635dfe10e?w=200',
  },
  {
    id: 'e10',
    name: 'Bw. Emmanuel Tarimo',
    specialty: 'Teknolojia ya Kilimo',
    yearsExperience: 7,
    languages: ['Kiswahili', 'English'],
    ratePerHourTZS: 28_000,
    rating: 4.72,
  },
];

// No pre-booked consultation — the seed showed a video call with a real-named
// expert the user never booked.
const SEED_CONSULTATIONS: Consultation[] = [];

// Ledger starts empty: it is the direct input to computeCreditScore() on the
// RillBadge screen, so seeded rows gave every new user a score built from
// transactions that never happened.
const SEED_LEDGER: LedgerEntry[] = [];

const DEMO_PREFIX = 'demo_';

const copyCollections = (state: FarmDataSnapshot): FarmDataSnapshot => ({
  livestock: state.livestock.map((item) => ({ ...item })),
  inventory: state.inventory.map((item) => ({ ...item })),
  insurance: state.insurance.map((item) => ({ ...item })),
  suppliers: state.suppliers.map((item) => ({ ...item })),
  orders: state.orders.map((item) => ({ ...item })),
  groups: state.groups.map((item) => ({ ...item })),
  posts: state.posts.map((item) => ({ ...item })),
  experts: state.experts.map((item) => ({ ...item, languages: [...item.languages] })),
  consultations: state.consultations.map((item) => ({ ...item })),
  ledger: state.ledger.map((item) => ({ ...item })),
});

/**
 * Sample records used only inside the explicit, persistently labelled demo.
 * IDs are prefixed so they remain distinguishable in diagnostics and tests.
 */
function buildDemoCollections(state: FarmDataSnapshot, now = new Date()): FarmDataSnapshot {
  const isoDaysFromNow = (days: number) =>
    new Date(now.getTime() + days * 86_400_000).toISOString();

  return {
    livestock: [
      {
        id: `${DEMO_PREFIX}animal_1`,
        tag: 'MFANO-0421',
        species: 'cattle',
        name: 'Sita',
        birthDate: '2022-03-12',
        weightKg: 380,
        lastVaccineDate: isoDaysFromNow(-120),
        nextVaccineDue: isoDaysFromNow(8),
        healthStatus: 'healthy',
      },
      {
        id: `${DEMO_PREFIX}animal_2`,
        tag: 'MFANO-0422',
        species: 'cattle',
        name: 'Bahati',
        birthDate: '2023-08-01',
        weightKg: 290,
        lastVaccineDate: isoDaysFromNow(-150),
        nextVaccineDue: isoDaysFromNow(21),
        healthStatus: 'attention',
        notes: 'Sample note — slight limp on rear leg',
      },
      {
        id: `${DEMO_PREFIX}animal_3`,
        tag: 'MFANO-GT-118',
        species: 'goat',
        birthDate: '2024-11-20',
        weightKg: 32,
        lastVaccineDate: isoDaysFromNow(-90),
        nextVaccineDue: isoDaysFromNow(40),
        healthStatus: 'healthy',
      },
    ],
    inventory: [
      {
        id: `${DEMO_PREFIX}inventory_1`,
        name: 'DAP Fertilizer — Sample',
        category: 'fertilizer',
        unit: 'bag',
        qty: 4,
        lowStockAt: 2,
        costPerUnitTZS: 95_000,
        supplier: 'Sample supplier',
      },
      {
        id: `${DEMO_PREFIX}inventory_2`,
        name: 'Maize Seed — Sample',
        category: 'seed',
        unit: 'kg',
        qty: 15,
        lowStockAt: 5,
        costPerUnitTZS: 12_000,
        supplier: 'Sample supplier',
      },
      {
        id: `${DEMO_PREFIX}inventory_3`,
        name: 'Crop treatment — Sample',
        category: 'pesticide',
        unit: 'L',
        qty: 1,
        lowStockAt: 2,
        costPerUnitTZS: 18_000,
      },
      {
        id: `${DEMO_PREFIX}inventory_4`,
        name: 'Layer Mash — Sample',
        category: 'feed',
        unit: 'bag',
        qty: 6,
        lowStockAt: 3,
        costPerUnitTZS: 64_000,
      },
    ],
    insurance: [
      {
        id: `${DEMO_PREFIX}policy_1`,
        product: 'Sample Crop Protection Cover',
        provider: 'Sample Insurer',
        coverage: 'crop',
        premiumTZS: 45_000,
        payoutMaxTZS: 1_200_000,
        termMonths: 6,
        status: 'active',
        startedAt: isoDaysFromNow(-90),
        expiresAt: isoDaysFromNow(90),
      },
      ...state.insurance.map((policy) => ({ ...policy })),
    ],
    suppliers: [
      {
        id: `${DEMO_PREFIX}supplier_1`,
        name: 'Sample Agro Supplier',
        vetted: false,
        region: 'Arusha',
        rating: 4.6,
        category: 'Fertilizer',
      },
      ...state.suppliers.map((supplier) => ({ ...supplier })),
    ],
    orders: [
      {
        id: `${DEMO_PREFIX}order_1`,
        supplierId: `${DEMO_PREFIX}supplier_1`,
        itemName: 'CAN Fertilizer — Sample order',
        qty: 6,
        unit: 'bag',
        totalTZS: 510_000,
        status: 'dispatched',
        expectedDelivery: isoDaysFromNow(2),
        placedAt: isoDaysFromNow(-3),
      },
    ],
    groups: [
      {
        id: `${DEMO_PREFIX}group_1`,
        name: 'Kikundi cha Mfano · Arusha',
        topic: 'Sample farm operations',
        region: 'Arusha',
        memberCount: 24,
        joined: true,
        lastActivity: isoDaysFromNow(0),
      },
      ...state.groups.map((group) => ({ ...group })),
    ],
    posts: [
      {
        id: `${DEMO_PREFIX}post_1`,
        groupId: `${DEMO_PREFIX}group_1`,
        author: 'Mkulima wa Mfano',
        body: 'MFANO — rekodi ya mazungumzo ya kikundi.',
        createdAt: isoDaysFromNow(0),
      },
      ...state.posts.map((post) => ({ ...post })),
    ],
    experts: [
      {
        id: `${DEMO_PREFIX}expert_1`,
        name: 'Mtaalamu wa Mfano',
        specialty: 'Soil & Irrigation Demo',
        yearsExperience: 10,
        languages: ['Kiswahili', 'English'],
        ratePerHourTZS: 30_000,
        rating: 4.8,
      },
      ...state.experts.map((expert) => ({ ...expert, languages: [...expert.languages] })),
    ],
    consultations: [
      {
        id: `${DEMO_PREFIX}consultation_1`,
        expertId: `${DEMO_PREFIX}expert_1`,
        scheduledFor: new Date(now.getTime() + 36 * 3_600_000).toISOString(),
        status: 'scheduled',
        channel: 'video',
        topic: 'Sample soil test review',
      },
    ],
    ledger: [
      {
        id: `${DEMO_PREFIX}ledger_1`,
        date: isoDaysFromNow(-60),
        category: 'Input · Seed',
        description: 'Sample maize seed — 30kg',
        amountTZS: -360_000,
      },
      {
        id: `${DEMO_PREFIX}ledger_2`,
        date: isoDaysFromNow(-58),
        category: 'Input · Fertilizer',
        description: 'Sample DAP fertilizer — 8 bags',
        amountTZS: -760_000,
      },
      {
        id: `${DEMO_PREFIX}ledger_3`,
        date: isoDaysFromNow(-40),
        category: 'Labour',
        description: 'Sample planting crew — 6 days',
        amountTZS: -180_000,
      },
      {
        id: `${DEMO_PREFIX}ledger_4`,
        date: isoDaysFromNow(-30),
        category: 'Sale · Beans',
        description: 'Sample beans sale — 200kg',
        amountTZS: 460_000,
      },
      {
        id: `${DEMO_PREFIX}ledger_5`,
        date: isoDaysFromNow(-10),
        category: 'Sale · Maize',
        description: 'Sample maize harvest — 1,200kg',
        amountTZS: 1_020_000,
      },
      {
        id: `${DEMO_PREFIX}ledger_6`,
        date: isoDaysFromNow(-7),
        category: 'Cooperative',
        description: 'Sample cooperative payout',
        amountTZS: 540_000,
      },
      {
        id: `${DEMO_PREFIX}ledger_7`,
        date: isoDaysFromNow(-3),
        category: 'Input · Crop treatment',
        description: 'Sample crop treatment — 4L',
        amountTZS: -72_000,
      },
    ],
  };
}

const LEGACY_FIXTURE_IDS = {
  livestock: ['a1', 'a2', 'a3'],
  inventory: ['i1', 'i2', 'i3', 'i4'],
  consultations: ['co1'],
  ledger: ['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7'],
} as const;

const withoutIds = <T extends { id: string }>(arr: T[] | undefined, ids: readonly string[]) =>
  Array.isArray(arr) ? arr.filter((x) => !ids.includes(x.id)) : [];

/**
 * Persist migration for `kilimo-farm-data` (v0/v1 → v2). Removes the fixture
 * records older builds seeded (by exact id) and resets the seeded g1 group
 * membership and p2 "active" policy. User-created records keep their
 * uid()-style ids and pass through untouched. Idempotent.
 */
export function migrateFarmData(persistedState: unknown): Partial<FarmDataState> {
  const state = (persistedState ?? {}) as Partial<FarmDataState>;
  const next: Partial<FarmDataState> = {
    ...state,
    livestock: withoutIds(state.livestock, LEGACY_FIXTURE_IDS.livestock),
    inventory: withoutIds(state.inventory, LEGACY_FIXTURE_IDS.inventory),
    consultations: withoutIds(state.consultations, LEGACY_FIXTURE_IDS.consultations),
    ledger: withoutIds(state.ledger, LEGACY_FIXTURE_IDS.ledger),
  };
  if (Array.isArray(state.groups)) {
    next.groups = state.groups.map((g) => (g.id === 'g1' ? { ...g, joined: false } : g));
  }
  if (Array.isArray(state.insurance)) {
    next.insurance = state.insurance.map((p) =>
      p.id === 'p2' ? { ...p, status: 'browse', startedAt: undefined, expiresAt: undefined } : p
    );
  }
  return next;
}

const uid = (prefix: string) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

export const useFarmDataStore = create<FarmDataState>()(
  persist(
    (set) => ({
      livestock: [],
      inventory: SEED_INVENTORY,
      insurance: SEED_INSURANCE,
      suppliers: SEED_SUPPLIERS,
      orders: SEED_ORDERS,
      groups: SEED_GROUPS,
      posts: SEED_POSTS,
      experts: SEED_EXPERTS,
      consultations: SEED_CONSULTATIONS,
      ledger: SEED_LEDGER,
      demoSnapshot: null,

      enterDemoSession: () =>
        set((state) => {
          if (state.demoSnapshot) return state;
          const snapshot = copyCollections(state);
          return { ...buildDemoCollections(state), demoSnapshot: snapshot };
        }),
      exitDemoSession: () =>
        set((state) =>
          state.demoSnapshot
            ? { ...copyCollections(state.demoSnapshot), demoSnapshot: null }
            : { demoSnapshot: null }
        ),

      addAnimal: (a) => set((s) => ({ livestock: [{ ...a, id: uid('a') }, ...s.livestock] })),
      updateAnimal: (id, patch) =>
        set((s) => ({ livestock: s.livestock.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
      removeAnimal: (id) => set((s) => ({ livestock: s.livestock.filter((x) => x.id !== id) })),

      addItem: (i) => set((s) => ({ inventory: [{ ...i, id: uid('i') }, ...s.inventory] })),
      adjustItem: (id, delta) =>
        set((s) => ({
          inventory: s.inventory.map((x) =>
            x.id === id ? { ...x, qty: Math.max(0, x.qty + delta) } : x
          ),
        })),
      removeItem: (id) => set((s) => ({ inventory: s.inventory.filter((x) => x.id !== id) })),

      enrollPolicy: (id, policyTemplate) =>
        set((s) => {
          const exists = s.insurance.some((p) => p.id === id);
          if (!exists && policyTemplate) {
            const newPolicy: InsurancePolicy = {
              id,
              product: policyTemplate.product || 'Mazao Bima',
              provider: policyTemplate.provider || 'Jubilee Insurance',
              coverage: policyTemplate.coverage || 'crop',
              premiumTZS: policyTemplate.premiumTZS || 55_000,
              payoutMaxTZS: policyTemplate.payoutMaxTZS || 1_500_000,
              termMonths: policyTemplate.termMonths || 6,
              status: 'active',
              startedAt: new Date().toISOString(),
              expiresAt: new Date(
                Date.now() + (policyTemplate.termMonths || 6) * 30 * 86400_000
              ).toISOString(),
              ...policyTemplate,
            };
            return { insurance: [...s.insurance, newPolicy] };
          }
          return {
            insurance: s.insurance.map((p) =>
              p.id === id
                ? {
                    ...p,
                    ...policyTemplate,
                    status: 'active',
                    startedAt: new Date().toISOString(),
                    expiresAt: new Date(
                      Date.now() + (policyTemplate?.termMonths || p.termMonths) * 30 * 86400_000
                    ).toISOString(),
                  }
                : p
            ),
          };
        }),
      fileClaim: (id, reason, amountTZS, payoutTxId) =>
        set((s) => ({
          insurance: s.insurance.map((p) =>
            p.id === id
              ? {
                  ...p,
                  status: 'claimed',
                  claimReason: reason,
                  claimAmountTZS: amountTZS,
                  ...(payoutTxId ? { payoutTxId } : {}),
                }
              : p
          ),
        })),

      placeOrder: (o) =>
        set((s) => ({
          orders: [
            { ...o, id: uid('o'), status: 'placed', placedAt: new Date().toISOString() },
            ...s.orders,
          ],
        })),
      advanceOrder: (id, status) =>
        set((s) => ({
          orders: s.orders.map((x) => (x.id === id ? { ...x, status } : x)),
        })),
      updateOrder: (id, patch) =>
        set((s) => ({
          orders: s.orders.map((x) => (x.id === id ? { ...x, ...patch } : x)),
        })),

      joinGroup: (id) =>
        set((s) => ({
          groups: s.groups.map((g) =>
            g.id === id ? { ...g, joined: true, memberCount: g.memberCount + 1 } : g
          ),
        })),
      leaveGroup: (id) =>
        set((s) => ({
          groups: s.groups.map((g) =>
            g.id === id ? { ...g, joined: false, memberCount: Math.max(0, g.memberCount - 1) } : g
          ),
        })),
      addPost: (groupId, author, body) =>
        set((s) => ({
          posts: [
            { id: uid('p'), groupId, author, body, createdAt: new Date().toISOString() },
            ...s.posts,
          ],
        })),

      requestConsultation: (expertId, topic, channel) =>
        set((s) => ({
          consultations: [
            {
              id: uid('co'),
              expertId,
              status: 'requested',
              channel,
              topic,
            },
            ...s.consultations,
          ],
        })),
      cancelConsultation: (id) =>
        set((s) => ({
          consultations: s.consultations.map((c) =>
            c.id === id ? { ...c, status: 'cancelled' } : c
          ),
        })),

      addLedgerEntry: (e) =>
        set((s) => {
          // A caller may supply an explicit id for offline-first reconciliation
          // (same client_id added locally then re-synced); skip if it already
          // exists so we never double-count in the income/expense/net reducers.
          const id = e.id ?? uid('l');
          if (s.ledger.some((x) => x.id === id)) return s;
          return { ledger: [{ ...e, id }, ...s.ledger] };
        }),
      removeLedgerEntry: (id) => set((s) => ({ ledger: s.ledger.filter((x) => x.id !== id) })),
    }),
    {
      name: 'kilimo-farm-data',
      storage: createJSONStorage(() => AsyncStorage),
      version: 3,
      // Persist rehydration merges cached state over fresh defaults, so devices
      // that ran older builds keep the old fixtures unless we strip them here.
      // Only the known fixture ids are touched: real records always carry a
      // uid()-style id (e.g. "l_1700000000000_ab12"), which no fixture shares.
      // Every step is idempotent, so it is safe to re-run on v1 state.
      migrate: (persistedState) => ({ ...migrateFarmData(persistedState), demoSnapshot: null }),
    }
  )
);
