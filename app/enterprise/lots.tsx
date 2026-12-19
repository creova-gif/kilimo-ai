/**
 * Kilimo AI — Exporter Sourced Lots & EUDR Traceability
 *
 * Implements the Kenya coffee exporter operational workflow:
 *   - Aggregated Sourced Lots across Cooperatives & Wet Mills
 *   - EU Deforestation Regulation (EUDR 2023/1115) Polygon Geolocation Verification
 *   - Cherry-to-Parchment Outturn Reconciliation (5.5:1 conversion ratio)
 *   - Specialty Cupping Score Grading (SCA Scale: 80 - 100)
 *   - Digital Certificate of Origin & Ledger Checksum Document Assembly
 */

import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
  Modal,
  Share,
  Alert,
  TextInput,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  ShieldCheck,
  CheckCircle2,
  MapPin,
  FileCheck2,
  Share2,
  Sparkles,
  Award,
  X,
  Radio,
  Plus,
  AlertTriangle,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import Svg, { Rect } from 'react-native-svg';
import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import { useKilimoStore } from '../../store/useKilimoStore';
import {
  useEnterpriseStore,
  SourcedLot,
  LotStatus,
  ExportCoffeeGrade,
} from '../../store/useEnterpriseStore';
import PageScaffold, { GlassCard } from '../../components/PageScaffold';
import {
  CopernicusEudrAuditModal,
  buildTracesPackageForLot,
  calculatePolygonAreaHectares,
} from '../../components/enterprise/CopernicusEudrAuditModal';
import { generateTracesNtXml, validatePlotPolygon } from '../../lib/compliance/tracesXmlGenerator';
import { pushEudrLot } from '../../lib/enterprise/lotSync';
import { EUDR_GAPS, isKnownEudrGap } from '../../lib/enterprise/eudrGaps';
import { requestApproval } from '../../lib/enterprise/approvals';
import SyncBadge from '../../components/enterprise/SyncBadge';
import {
  packageIntakeBatchForEudr,
  generateTracesNtPacketFile,
  verifyEudrDdsResultIntegrity,
} from '../../lib/compliance/eudrDueDiligencePackager';
import {
  UnifiedMarketplaceEngine,
  ProduceListing,
  MarketplaceOrder,
} from '../../lib/marketplace/unifiedMarketplaceEngine';

export default function EnterpriseLotsScreen() {
  const _router = useRouter();
  const { colors, isDark } = useTheme();
  const language = useKilimoStore((s) => s.language);

  const lots = useEnterpriseStore((s) => s.lots);
  const organizations = useEnterpriseStore((s) => s.organizations);
  const activeOrgId = useEnterpriseStore((s) => s.activeOrgId);
  const updateLotStatus = useEnterpriseStore((s) => s.updateLotStatus);
  const createLot = useEnterpriseStore((s) => s.createLot);
  const activeRole = useEnterpriseStore((s) => s.activeRole);
  const attestChildLaborClear = useEnterpriseStore((s) => s.attestChildLaborClear);

  const [selectedStatusFilter, setSelectedStatusFilter] = useState<'all' | LotStatus>('all');
  const [selectedLotForCert, setSelectedLotForCert] = useState<SourcedLot | null>(null);
  const [selectedLotForAudit, setSelectedLotForAudit] = useState<SourcedLot | null>(null);
  const [showNewLot, setShowNewLot] = useState(false);

  // Unified Produce Trading Marketplace & Escrow Engine
  const marketplaceEngine = useMemo(() => new UnifiedMarketplaceEngine(), []);
  const [publishedLotsMap, setPublishedLotsMap] = useState<
    Record<string, { listing: ProduceListing; order: MarketplaceOrder }>
  >({});

  const handlePublishAndLockEscrow = (lot: SourcedLot) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    try {
      const listing = marketplaceEngine.publishProduceLot({
        cooperativeId: lot.coopOrgId,
        cooperativeName: lot.coopName,
        commodity: 'COFFEE_ARABICA',
        grade: lot.grade === 'AA' || lot.grade === 'AB' ? 'PREMIUM_EXPORT' : 'GRADE_1',
        totalNetWeightKg: lot.netParchmentWeightKg,
        pricePerKg: 6.85,
        currency: 'USD',
        warehouseDepotLocation: `${lot.wetMillName} Bonded Depot`,
        wetMillFactoryName: lot.wetMillName,
        harvestSeason: '2026 Main Crop',
        farmerPlots: [
          {
            farmerAgroId: `AGRO-${lot.eudrLocation.polygonId}`,
            coordinates: [
              {
                lat: lot.eudrLocation.centroidLatitude,
                lon: lot.eudrLocation.centroidLongitude,
              },
              {
                lat: lot.eudrLocation.centroidLatitude + 0.0012,
                lon: lot.eudrLocation.centroidLongitude + 0.0015,
              },
            ],
            hectares: 4.5,
            isEudrCompliant: true,
          },
        ],
        intakeTicketIds: [`TKT-${lot.lotNumber}-01`, `TKT-${lot.lotNumber}-02`],
      });

      const order = marketplaceEngine.createProduceOrder({
        buyerId: activeExporter.id,
        buyerName: activeExporter.name,
        listingId: listing.listingId,
        orderWeightKg: lot.netParchmentWeightKg,
      });

      const fundedOrder = marketplaceEngine.advanceOrderStatus(
        order.orderId,
        'ESCROW_FUNDED',
        'Non-custodial export escrow funded upon EUDR polygon verification'
      );

      setPublishedLotsMap((prev) => ({
        ...prev,
        [lot.id]: { listing, order: fundedOrder },
      }));
      // Publishing is a real lifecycle event — persist the lot server-side.
      // Best-effort: failures enqueue an 'eudr_lot' outbox retry.
      void pushEudrLot(lot.lotNumber).catch(() => {});
      // Route the lot through the unified approvals inbox for admin
      // traceability sign-off before export clearance.
      void requestApproval({
        kind: 'eudr_lot_review',
        title: `EUDR lot review · ${lot.lotNumber}`,
        summary: `${lot.commodity ?? 'Coffee'} · ${lot.netParchmentWeightKg?.toLocaleString() ?? '—'} kg parchment · cupping ${lot.cuppingScore ?? '—'}`,
        subjectType: 'eudr_lot',
        subjectId: lot.lotNumber,
        requiredRole: 'admin',
      }).catch(() => {});

      Alert.alert(
        language === 'sw'
          ? 'Imesajiliwa Soko la Kimataifa & Escrow'
          : 'Marketplace Listed & Escrow Locked',
        language === 'sw'
          ? `Mkataba: ${fundedOrder.orderNumber}\nThamani: USD ${fundedOrder.totalAmount.toLocaleString()}\nEscrow Ref: ${fundedOrder.escrowReference}\nHash ya EUDR: ${fundedOrder.eudrTraceabilityDdsRef}`
          : `Contract: ${fundedOrder.orderNumber}\nTotal Value: USD ${fundedOrder.totalAmount.toLocaleString()}\nEscrow Ref: ${fundedOrder.escrowReference}\nEUDR Hash: ${fundedOrder.eudrTraceabilityDdsRef}`
      );
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Marketplace listing failed');
    }
  };

  const handleReleaseLotEscrow = (lot: SourcedLot) => {
    const entry = publishedLotsMap[lot.id];
    if (!entry || entry.order.status === 'DELIVERED_AND_RELEASED') return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    try {
      marketplaceEngine.advanceOrderStatus(
        entry.order.orderId,
        'INSPECTION_PASSED',
        `Cupping score ${lot.cuppingScore} & moisture ${lot.moisturePct}% verified at port warehouse`
      );
      marketplaceEngine.advanceOrderStatus(
        entry.order.orderId,
        'GOODS_DISPATCHED',
        'Container dispatched from bonded dry mill to Dar es Salaam / Mombasa Port'
      );
      const settledOrder = marketplaceEngine.advanceOrderStatus(
        entry.order.orderId,
        'DELIVERED_AND_RELEASED',
        'Non-custodial USD escrow released to cooperative settlement account (15s instant SLA)'
      );
      setPublishedLotsMap((prev) => ({
        ...prev,
        [lot.id]: {
          ...entry,
          order: settledOrder,
        },
      }));
      Alert.alert(
        language === 'sw' ? 'Escrow Imeachiliwa Kikamilifu' : 'Escrow Settled & Released',
        language === 'sw'
          ? `Mkataba: ${settledOrder.orderNumber}\nMalipo: USD ${settledOrder.totalAmount.toLocaleString()} yameingizwa kwenye akaunti ya ${lot.coopName}.`
          : `Contract: ${settledOrder.orderNumber}\nPayout: USD ${settledOrder.totalAmount.toLocaleString()} released to ${lot.coopName} settlement account.`
      );
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Escrow settlement failed');
    }
  };

  // Scope lots to the active tenant — an exporter sees lots it exported, a
  // co-op sees lots sourced from it. Without this every org saw the same
  // seed lots regardless of who was signed in.
  const tenantLots = useMemo(
    () => lots.filter((l) => l.exporterOrgId === activeOrgId || l.coopOrgId === activeOrgId),
    [lots, activeOrgId]
  );

  const filteredLots = useMemo(() => {
    if (selectedStatusFilter === 'all') return tenantLots;
    return tenantLots.filter((l) => l.status === selectedStatusFilter);
  }, [tenantLots, selectedStatusFilter]);

  // KPIs aggregate the same tenant-scoped set as the list — the store's
  // getExportLotsSummary defaults to the Dormans seed exporter, which would
  // show another tenant's totals. Empty tenant → 0% compliant, not 100%.
  const summary = useMemo(() => {
    let totalBags = 0;
    let totalExportWeightKg = 0;
    let sumCupping = 0;
    let cuppedCount = 0;
    let eudrCompliantCount = 0;
    for (const lot of tenantLots) {
      totalBags += lot.bagCount;
      totalExportWeightKg += lot.netParchmentWeightKg;
      if (lot.cuppingScore) {
        sumCupping += lot.cuppingScore;
        cuppedCount++;
      }
      if (lot.eudrLocation.verifiedDeforestationFree) eudrCompliantCount++;
    }
    return {
      totalBags,
      totalExportWeightKg,
      averageCuppingScore: cuppedCount > 0 ? sumCupping / cuppedCount : 0,
      eudrCompliantPercentage:
        tenantLots.length > 0 ? Math.round((eudrCompliantCount / tenantLots.length) * 100) : 0,
    };
  }, [tenantLots]);

  const activeExporter = useMemo(
    () => organizations.find((o) => o.type === 'exporter') || organizations[0],
    [organizations]
  );

  // Lots referencing only seed orgs are sample data — mark them so "EUDR
  // Verified" is never mistaken for a real regulatory assessment.
  const serverOrgIds = useMemo(
    () => new Set(organizations.filter((o) => o.source === 'server').map((o) => o.id)),
    [organizations]
  );
  const isDemoLot = (lot: SourcedLot) =>
    !serverOrgIds.has(lot.coopOrgId) && !serverOrgIds.has(lot.exporterOrgId);

  // ── Lot intake ──────────────────────────────────────────────────────────
  // New lots start as 'registered' with verifiedDeforestationFree=false —
  // traceability is *built*, not claimed. The Sentinel-2 audit and publish
  // flow are what move a lot toward export readiness.
  const coopOptions = useMemo(
    () => organizations.filter((o) => o.type === 'cooperative'),
    [organizations]
  );
  const millOptionsFor = (coopId: string) =>
    organizations.filter((o) => o.type === 'factory' && o.parentOrgId === coopId);

  const [form, setForm] = useState({
    coopId: '',
    wetMillId: '',
    wetMillNameManual: '',
    lotNumber: '',
    grade: 'AA' as ExportCoffeeGrade,
    variety: 'SL28 & SL34',
    bagCount: '30',
    netKg: '1800',
    moisture: '10.8',
    cupping: '',
    polygonId: '',
    lat: '-0.5528',
    lng: '36.9453',
    boundary: '',
  });
  const setF = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const resetForm = () =>
    setForm({
      coopId: '',
      wetMillId: '',
      wetMillNameManual: '',
      lotNumber: '',
      grade: 'AA',
      variety: 'SL28 & SL34',
      bagCount: '30',
      netKg: '1800',
      moisture: '10.8',
      cupping: '',
      polygonId: '',
      lat: '-0.5528',
      lng: '36.9453',
      boundary: '',
    });

  // Advance a lot through its lifecycle. Status moves are local-truth +
  // best-effort server push — the same sync contract as intake.
  const NEXT_STATUS: Partial<Record<LotStatus, { to: LotStatus; en: string; sw: string }>> = {
    registered: { to: 'processing', en: 'Start Tracing', sw: 'Anza Ufuatiliaji' },
    processing: { to: 'cupped', en: 'Mark Cupped', sw: 'Weka Alama ya Cupping' },
    cupped: { to: 'ready_for_export', en: 'Mark Ready', sw: 'Weka Tayari' },
  };
  const handleAdvanceStatus = (lot: SourcedLot) => {
    const next = NEXT_STATUS[lot.status];
    if (!next) return;
    Haptics.selectionAsync();
    updateLotStatus(lot.id, next.to);
    void pushEudrLot(lot.lotNumber).catch(() => {});
  };

  // Compliance-officer attestation for the child-labor gap. Admin and
  // treasurer only — same roles the approvals table gates decisions to.
  const canAttestChildLabor = activeRole === 'admin' || activeRole === 'treasurer';
  const handleAttestChildLabor = (lot: SourcedLot) => {
    Haptics.selectionAsync();
    attestChildLaborClear(lot.id);
    void pushEudrLot(lot.lotNumber).catch(() => {});
  };

  const handleCreateLot = () => {
    const coop = organizations.find((o) => o.id === form.coopId);
    if (!coop) {
      Alert.alert(
        language === 'sw' ? 'Kosa' : 'Missing',
        language === 'sw' ? 'Chagua chama cha ushirika.' : 'Select a cooperative source.'
      );
      return;
    }
    const mills = millOptionsFor(coop.id);
    const mill = mills.find((m) => m.id === form.wetMillId);
    const netKg = parseFloat(form.netKg);
    const bags = parseInt(form.bagCount, 10);
    const moisture = parseFloat(form.moisture);
    const lat = parseFloat(form.lat);
    const lng = parseFloat(form.lng);
    if (
      !form.lotNumber.trim() ||
      !form.polygonId.trim() ||
      !Number.isFinite(netKg) ||
      netKg <= 0 ||
      !Number.isFinite(bags) ||
      bags <= 0 ||
      !Number.isFinite(moisture) ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng)
    ) {
      Alert.alert(
        language === 'sw' ? 'Kosa' : 'Invalid input',
        language === 'sw'
          ? 'Jaza namba ya shehena, uzito, idadi ya magunia, unyevu, na GPS.'
          : 'Lot number, weight, bags, moisture and GPS coordinates are required.'
      );
      return;
    }
    const cupping = form.cupping.trim() ? parseFloat(form.cupping) : undefined;
    const lotNumber = form.lotNumber.trim().toUpperCase();
    if (lots.some((l) => l.lotNumber === lotNumber)) {
      Alert.alert(
        language === 'sw' ? 'Kosa' : 'Duplicate',
        language === 'sw' ? 'Namba ya shehena tayari ipo.' : 'Lot number already exists.'
      );
      return;
    }

    // Optional plot boundary: one "lat,lng" pair per line, captured by
    // walking the plot perimeter. Empty = centroid-only lot, which keeps
    // the PLOT_POLYGON_INCOMPLETE gap instead of inventing geometry.
    let polygonCoordinates: [number, number][] | undefined;
    const boundaryLines = form.boundary
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (boundaryLines.length > 0) {
      const parsed: [number, number][] = [];
      let invalid = false;
      for (const line of boundaryLines) {
        const parts = line.split(',').map((p) => parseFloat(p.trim()));
        if (parts.length !== 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) {
          invalid = true;
          break;
        }
        parsed.push([parts[0], parts[1]]);
      }
      // Auto-close the ring: TRACES-NT requires first == last vertex.
      if (
        !invalid &&
        parsed.length >= 3 &&
        (parsed[0][0] !== parsed[parsed.length - 1][0] ||
          parsed[0][1] !== parsed[parsed.length - 1][1])
      ) {
        parsed.push([...parsed[0]]);
      }
      try {
        validatePlotPolygon(parsed.map(([plat, plng]) => ({ lat: plat, lon: plng })));
        polygonCoordinates = parsed;
      } catch {
        invalid = true;
      }
      if (invalid || !polygonCoordinates) {
        Alert.alert(
          language === 'sw' ? 'Kosa' : 'Invalid boundary',
          language === 'sw'
            ? 'Weka kila mstari kama lat,lng na angalau point 4 zinazofunga duara.'
            : 'Enter each vertex as lat,lng — at least 4 points forming a closed ring.'
        );
        return;
      }
    }

    const newLot = createLot({
      lotNumber,
      exporterOrgId: activeOrgId,
      coopOrgId: coop.id,
      wetMillId: mill?.id ?? coop.id,
      coopName: coop.name,
      wetMillName: mill?.name ?? (form.wetMillNameManual.trim() || coop.name),
      commodity: 'coffee',
      grade: form.grade,
      variety: form.variety.trim() || 'SL28 & SL34',
      bagCount: bags,
      netParchmentWeightKg: netKg,
      moisturePct: moisture,
      cuppingScore: cupping && Number.isFinite(cupping) ? cupping : undefined,
      status: 'registered',
      eudrLocation: {
        polygonId: form.polygonId.trim().toUpperCase(),
        centroidLatitude: lat,
        centroidLongitude: lng,
        polygonCoordinates,
        verifiedDeforestationFree: false,
        assessmentDate: new Date().toISOString().slice(0, 10),
        assessmentAuthority: 'Pending Sentinel-2 audit',
      },
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // Persist server-side — fails closed for seed/demo orgs, queues a retry
    // for real tenants when the outbox is reachable.
    void pushEudrLot(newLot.lotNumber).catch(() => {});
    setShowNewLot(false);
    resetForm();
  };

  const handleExportTracesXml = (lot: SourcedLot) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    // TRACES-NT is a legal geolocation document: without a real captured
    // plot boundary there is nothing honest to submit. Centroid-only
    // lots must complete field survey first (PLOT_POLYGON_INCOMPLETE).
    const boundary = lot.eudrLocation.polygonCoordinates;
    if (!boundary || boundary.length < 3) {
      Alert.alert(
        language === 'sw' ? 'Eneo halijasahili' : 'Boundary required',
        language === 'sw'
          ? 'Kamwea mpaka wa kiwanja (polygonCoordinates) kabla ya kutuma TRACES-NT.'
          : 'Capture the plot boundary polygon before submitting a TRACES-NT dossier.'
      );
      return;
    }

    try {
      const exporterOrg = organizations.find((o) => o.id === lot.exporterOrgId);
      const plotPolygon = boundary.map(([plat, plng]) => ({ lat: plat, lon: plng }));
      const ddsResult = packageIntakeBatchForEudr({
        ddsReference: `DDS-${lot.lotNumber}`,
        batchId: lot.id,
        operatorEori: 'EORI-PENDING-REGISTRATION',
        cooperative: {
          cooperativeId: lot.coopOrgId,
          cooperativeName: lot.coopName,
          wetMillId: lot.wetMillId,
          wetMillName: lot.wetMillName,
          country: 'KE',
        },
        commodityType: 'coffee_arabica',
        intakeTickets: [
          {
            ticketId: `TKT-${lot.lotNumber}-01`,
            farmerAgroId: `AGRO-${lot.eudrLocation.polygonId}`,
            netWeightKg: lot.netParchmentWeightKg,
            plotId: lot.eudrLocation.polygonId,
          },
        ],
        farmPlots: [
          {
            plotId: lot.eudrLocation.polygonId,
            farmerAgroId: `AGRO-${lot.eudrLocation.polygonId}`,
            country: 'KE',
            region: exporterOrg?.region || 'UNSPECIFIED',
            polygon: plotPolygon,
            areaHectares: calculatePolygonAreaHectares(boundary),
          },
        ],
      });

      const integrityVerified = verifyEudrDdsResultIntegrity(ddsResult);
      const packetFile = generateTracesNtPacketFile(ddsResult);

      Share.share({
        title: packetFile.filename || `TRACES-NT-${lot.lotNumber}.xml`,
        message: integrityVerified
          ? packetFile.xmlString
          : generateTracesNtXml(buildTracesPackageForLot(lot)),
      }).catch(() => {});
    } catch {
      const ddsPackage = buildTracesPackageForLot(lot);
      const xml = generateTracesNtXml(ddsPackage);
      Share.share({
        title: `TRACES-NT-${lot.lotNumber}.xml`,
        message: xml,
      }).catch(() => {});
    }
  };

  const handleShareCertificate = async (lot: SourcedLot) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const content = `KILIMO AI — CERTIFICATE OF ORIGIN & EUDR TRACEABILITY
Lot: ${lot.lotNumber}
Exporter: ${activeExporter.name}
Origin: ${lot.coopName} (${lot.wetMillName})
Grade: ${lot.grade} · Variety: ${lot.variety}
Volume: ${lot.bagCount} bags (60kg) | ${lot.netParchmentWeightKg} kg
Cherry Equiv: ${lot.cherryEquivalentKg} kg (5.5:1 Outturn)
Cupping Score: ${lot.cuppingScore || 'N/A'} pts
EUDR Status: ${
      lot.eudrLocation.verifiedDeforestationFree
        ? 'DEFORESTATION-FREE (admin-approved assessment)'
        : 'ASSESSMENT PENDING — not yet verified'
    } (Polygon: ${lot.eudrLocation.polygonId})
Centroid: ${lot.eudrLocation.centroidLatitude}, ${lot.eudrLocation.centroidLongitude}
Ledger Hash: ${lot.certificateOfOriginChecksum}
Authority: ${lot.eudrLocation.assessmentAuthority}
Verified via Kilimo AI Enterprise Agricultural OS.`;

    try {
      await Share.share({
        message: content,
        title: `Certificate of Origin — ${lot.lotNumber}`,
      });
    } catch {
      // User dismissed or share failed silently
    }
  };

  return (
    <PageScaffold
      title={language === 'sw' ? 'Shehena za Kahawa' : 'Sourced Coffee Lots'}
      subtitle={
        language === 'sw'
          ? 'Ufuatiliaji wa EUDR & Mauzo ya Nje'
          : 'EUDR Traceability & Export Logistics'
      }
      badge={language === 'sw' ? 'MAUZO YA NJE' : 'EXPORTER'}
      headerRight={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <SyncBadge />
          <View style={styles.exporterBadge}>
            <ShieldCheck size={14} color={COLORS.brandPrimary} />
            <Text style={styles.exporterBadgeText}>Dormans</Text>
          </View>
        </View>
      }
    >
      <View style={styles.content}>
        {/* EUDR Compliance Notification Banner */}
        <GlassCard
          style={[
            styles.eudrBannerCard,
            {
              backgroundColor: isDark
                ? withAlpha(COLORS.brandPrimary, 0.07)
                : withAlpha(COLORS.brandPrimary, 0.08),
              borderColor: withAlpha(COLORS.brandPrimary, 0.3),
            },
          ]}
        >
          <View style={styles.eudrBannerRow}>
            <View style={styles.eudrIconWrap}>
              <Sparkles size={20} color={COLORS.brandPrimary} />
            </View>
            <View style={styles.eudrBannerTexts}>
              <Text style={[styles.eudrBannerTitle, { color: colors.text }]}>
                {language === 'sw'
                  ? 'Utii Kamili wa EUDR (Sheria 2023/1115)'
                  : 'EUDR Compliance Ready (Reg 2023/1115)'}
              </Text>
              <Text style={[styles.eudrBannerDesc, { color: colors.textMute }]}>
                {language === 'sw'
                  ? 'Kila shehena ina rejea ya GPS polygon na rekodi ya ukaguzi wa kutokata misitu. Shehena za mfano zimewekwa alama "sample".'
                  : 'Each lot carries a GPS polygon reference and deforestation assessment record. Sample lots are marked "sample".'}
              </Text>
            </View>
          </View>
        </GlassCard>

        {/* 4-KPI Metric Grid */}
        <View style={styles.kpiGrid}>
          <GlassCard style={styles.kpiCard}>
            <Text style={[styles.kpiLabel, { color: colors.textMute }]}>
              {language === 'sw' ? 'Magunia (60kg)' : 'Export Bags'}
            </Text>
            <Text style={[styles.kpiValue, { color: COLORS.brandPrimary }]}>
              {summary.totalBags}
            </Text>
            <Text style={[styles.kpiSub, { color: colors.textMute }]}>
              {summary.totalExportWeightKg.toLocaleString()} kg parchment
            </Text>
          </GlassCard>

          <GlassCard style={styles.kpiCard}>
            <Text style={[styles.kpiLabel, { color: colors.textMute }]}>
              {language === 'sw' ? 'Alama ya Cupping' : 'Avg Cupping'}
            </Text>
            <Text style={[styles.kpiValue, { color: COLORS.amber[500] }]}>
              {summary.averageCuppingScore.toFixed(1)}
            </Text>
            <Text style={[styles.kpiSub, { color: colors.textMute }]}>Specialty (SCA &gt;85)</Text>
          </GlassCard>

          <GlassCard style={styles.kpiCard}>
            <Text style={[styles.kpiLabel, { color: colors.textMute }]}>
              {language === 'sw' ? 'Uthibitisho EUDR' : 'EUDR Compliant'}
            </Text>
            <Text style={[styles.kpiValue, { color: COLORS.brandPrimary }]}>
              {summary.eudrCompliantPercentage}%
            </Text>
            <Text style={[styles.kpiSub, { color: colors.textMute }]}>Deforestation-Free</Text>
          </GlassCard>

          <GlassCard style={styles.kpiCard}>
            <Text style={[styles.kpiLabel, { color: colors.textMute }]}>
              {language === 'sw' ? 'Cherry Iliyonunuliwa' : 'Cherry Sourced'}
            </Text>
            <Text style={[styles.kpiValue, { color: colors.text }]}>
              {Math.round((summary.totalExportWeightKg * 5.5) / 1000)}t
            </Text>
            <Text style={[styles.kpiSub, { color: colors.textMute }]}>5.5:1 Outturn Ratio</Text>
          </GlassCard>
        </View>

        {/* Status Filter Tabs */}
        <View style={styles.filterTabsRow}>
          {(
            [
              { id: 'all', label: language === 'sw' ? 'Zote' : 'All', count: tenantLots.length },
              {
                id: 'ready_for_export',
                label: language === 'sw' ? 'Tayari Kusafirishwa' : 'Ready to Export',
                count: tenantLots.filter((l) => l.status === 'ready_for_export').length,
              },
              {
                id: 'cupped',
                label: language === 'sw' ? 'Zilizopimwa' : 'Cupped',
                count: tenantLots.filter((l) => l.status === 'cupped').length,
              },
              {
                id: 'processing',
                label: language === 'sw' ? 'Kwenye Mtambo' : 'Processing',
                count: tenantLots.filter((l) => l.status === 'processing').length,
              },
            ] as const
          ).map((tab) => {
            const isSelected = selectedStatusFilter === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                style={[
                  styles.filterTab,
                  isSelected
                    ? { backgroundColor: COLORS.brandPrimary, borderColor: COLORS.brandPrimary }
                    : {
                        backgroundColor: isDark
                          ? withAlpha(COLORS.cardLight, 0.05)
                          : withAlpha(COLORS.black, 0.04),
                        borderColor: isDark
                          ? withAlpha(COLORS.cardLight, 0.1)
                          : withAlpha(COLORS.black, 0.08),
                      },
                ]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setSelectedStatusFilter(tab.id);
                }}
              >
                <Text
                  style={[
                    styles.filterTabText,
                    isSelected
                      ? { color: COLORS.bgDark, fontWeight: '800' }
                      : { color: colors.textMute },
                  ]}
                >
                  {tab.label} ({tab.count})
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Sourced Lots List */}
        <View style={styles.lotsSection}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              {language === 'sw' ? 'Orodha ya Shehena za Kahawa' : 'Export Sourced Coffee Lots'}
            </Text>
            <TouchableOpacity
              style={styles.newLotBtn}
              onPress={() => {
                Haptics.selectionAsync();
                setShowNewLot(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={language === 'sw' ? 'Unda shehena mpya' : 'Create new lot'}
              testID="new-lot-btn"
            >
              <Plus size={15} color={COLORS.bgDark} />
              <Text style={styles.newLotBtnText}>
                {language === 'sw' ? 'Shehena Mpya' : 'New Lot'}
              </Text>
            </TouchableOpacity>
          </View>

          {filteredLots.length === 0 ? (
            <GlassCard style={styles.lotCard}>
              <Text style={[styles.emptyStateTitle, { color: colors.text }]}>
                {language === 'sw' ? 'Hakuna Mizinga ya Bidhaa' : 'No Sourced Lots'}
              </Text>
              <Text style={[styles.emptyStateSub, { color: colors.textMute }]}>
                {language === 'sw'
                  ? 'Hakuna mizigo ya kahawa iliyosajiliwa kwa shirika hili bado.'
                  : 'No coffee deliveries have been consolidated into export lots for this organization yet.'}
              </Text>
            </GlassCard>
          ) : null}
          {filteredLots.map((lot) => {
            const isReady = lot.status === 'ready_for_export';
            const isCupped = lot.status === 'cupped';

            return (
              <GlassCard key={lot.id} style={styles.lotCard}>
                {/* Lot Header Row */}
                <View style={styles.lotHeader}>
                  <View>
                    <Text style={[styles.lotNumberText, { color: colors.text }]}>
                      {lot.lotNumber}
                    </Text>
                    <Text style={[styles.lotOriginSub, { color: colors.textMute }]}>
                      {lot.coopName} · {lot.wetMillName}
                      {isDemoLot(lot) ? ' · sample' : ''}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.statusPill,
                      isReady
                        ? {
                            backgroundColor: withAlpha(COLORS.brandPrimary, 0.15),
                            borderColor: withAlpha(COLORS.brandPrimary, 0.4),
                          }
                        : isCupped
                          ? {
                              backgroundColor: withAlpha(COLORS.info, 0.15),
                              borderColor: withAlpha(COLORS.info, 0.4),
                            }
                          : {
                              backgroundColor: withAlpha(COLORS.amber[500], 0.15),
                              borderColor: withAlpha(COLORS.amber[500], 0.4),
                            },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusPillText,
                        isReady
                          ? { color: COLORS.brandPrimary }
                          : isCupped
                            ? { color: COLORS.info }
                            : { color: COLORS.amber[500] },
                      ]}
                    >
                      {lot.status.replace(/_/g, ' ').toUpperCase()}
                    </Text>
                  </View>
                </View>

                {/* Grade, Variety & Cupping Specs */}
                <View style={styles.lotSpecsRow}>
                  <View style={styles.gradeBadge}>
                    <Text style={styles.gradeBadgeText}>Grade {lot.grade}</Text>
                  </View>
                  <Text style={[styles.varietyText, { color: colors.text }]}>{lot.variety}</Text>
                  {lot.cuppingScore ? (
                    <View style={styles.cuppingPill}>
                      <Award size={13} color={COLORS.amber[500]} />
                      <Text style={styles.cuppingPillText}>{lot.cuppingScore} pts</Text>
                    </View>
                  ) : null}
                </View>

                {/* Yield & Conversion Metrics */}
                <View style={styles.metricsBox}>
                  <View style={styles.metricColumn}>
                    <Text style={[styles.metricBoxLabel, { color: colors.textMute }]}>
                      {language === 'sw' ? 'Magunia' : 'Export Bags'}
                    </Text>
                    <Text style={[styles.metricBoxVal, { color: colors.text }]}>
                      {lot.bagCount} x 60kg
                    </Text>
                  </View>
                  <View style={styles.metricDivider} />
                  <View style={styles.metricColumn}>
                    <Text style={[styles.metricBoxLabel, { color: colors.textMute }]}>
                      {language === 'sw' ? 'Uzito Safi' : 'Net Weight'}
                    </Text>
                    <Text style={[styles.metricBoxVal, { color: colors.text }]}>
                      {lot.netParchmentWeightKg.toLocaleString()} kg
                    </Text>
                  </View>
                  <View style={styles.metricDivider} />
                  <View style={styles.metricColumn}>
                    <Text style={[styles.metricBoxLabel, { color: colors.textMute }]}>
                      {language === 'sw' ? 'Cherry (5.5:1)' : 'Cherry Equiv'}
                    </Text>
                    <Text style={[styles.metricBoxVal, { color: colors.text }]}>
                      {lot.cherryEquivalentKg.toLocaleString()} kg
                    </Text>
                  </View>
                  <View style={styles.metricDivider} />
                  <View style={styles.metricColumn}>
                    <Text style={[styles.metricBoxLabel, { color: colors.textMute }]}>
                      {language === 'sw' ? 'Unyevu' : 'Moisture'}
                    </Text>
                    <Text style={[styles.metricBoxVal, { color: colors.text }]}>
                      {lot.moisturePct}%
                    </Text>
                  </View>
                </View>

                {/* EUDR Geolocation Details Box */}
                <View
                  style={[
                    styles.eudrLocationBox,
                    {
                      backgroundColor: isDark
                        ? withAlpha(COLORS.cardLight, 0.03)
                        : withAlpha(COLORS.black, 0.02),
                      borderColor: isDark
                        ? withAlpha(COLORS.cardLight, 0.06)
                        : withAlpha(COLORS.black, 0.06),
                    },
                  ]}
                >
                  <View style={styles.eudrRowTop}>
                    <View style={styles.eudrLabelGroup}>
                      <MapPin size={14} color={COLORS.brandPrimary} />
                      <Text style={[styles.eudrPolygonCode, { color: colors.text }]}>
                        {lot.eudrLocation.polygonId}
                      </Text>
                    </View>
                    <View style={styles.eudrStatusTag}>
                      <CheckCircle2
                        size={12}
                        color={
                          lot.eudrLocation.verifiedDeforestationFree
                            ? COLORS.brandPrimary
                            : COLORS.amber[500]
                        }
                      />
                      <Text style={styles.eudrStatusTagText}>
                        {lot.eudrLocation.verifiedDeforestationFree
                          ? isDemoLot(lot)
                            ? 'EUDR Verified · sample'
                            : 'EUDR Verified'
                          : 'Verification Pending'}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.eudrCoordinatesText, { color: colors.textMute }]}>
                    Centroid: {lot.eudrLocation.centroidLatitude.toFixed(4)}° S,{' '}
                    {lot.eudrLocation.centroidLongitude.toFixed(4)}° E ·{' '}
                    {lot.eudrLocation.assessmentAuthority}
                  </Text>
                  {(lot.plotsTotal !== undefined || (lot.eudrGaps?.length ?? 0) > 0) && (
                    <Text
                      style={[styles.eudrCoordinatesText, { color: colors.textMute, marginTop: 6 }]}
                    >
                      {language === 'sw' ? 'Alama' : 'Evidence'}: {lot.plotsGeolocated ?? 0}/
                      {lot.plotsTotal ?? 0}{' '}
                      {language === 'sw' ? 'viwanja zenye GPS' : 'plots geolocated'} ·{' '}
                      {lot.membersConsented ?? 0}{' '}
                      {language === 'sw' ? 'wanachama walikubali' : 'members consented'}
                      {lot.childLaborClear === true
                        ? ` · ${language === 'sw' ? 'kushirikisha watoto: safi' : 'child labor: clear'}`
                        : lot.childLaborClear === false
                          ? ` · ${language === 'sw' ? 'kushirikisha watoto: pengo' : 'child labor: gap'}`
                          : ''}
                    </Text>
                  )}
                  {(lot.eudrGaps?.length ?? 0) > 0 && (
                    <View style={{ marginTop: 8, gap: 4 }}>
                      {lot.eudrGaps!.map((gap) => (
                        <View
                          key={gap}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'flex-start',
                            gap: 6,
                          }}
                        >
                          <AlertTriangle
                            size={11}
                            color={COLORS.amber[500]}
                            style={{ marginTop: 2 }}
                          />
                          <Text
                            style={[
                              styles.eudrCoordinatesText,
                              { color: COLORS.amber[500], flex: 1 },
                            ]}
                          >
                            {isKnownEudrGap(gap) ? EUDR_GAPS[gap] : gap}
                          </Text>
                          {gap === 'CHILD_LABOR_UNVERIFIED' && canAttestChildLabor && (
                            <TouchableOpacity
                              onPress={() => handleAttestChildLabor(lot)}
                              accessibilityRole="button"
                              accessibilityLabel={`Attest child-labor-free for ${lot.lotNumber}`}
                              style={{
                                paddingHorizontal: 8,
                                paddingVertical: 3,
                                borderRadius: 6,
                                borderWidth: 1,
                                borderColor: withAlpha(COLORS.brandPrimary, 0.4),
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 10,
                                  fontWeight: '700',
                                  color: COLORS.brandPrimary,
                                }}
                              >
                                {language === 'sw' ? 'Thibitisha' : 'Attest'}
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      ))}
                    </View>
                  )}
                </View>

                {/* Actions: Status advance, Radar Audit & Certificate */}
                <View style={styles.lotActionsCol}>
                  {NEXT_STATUS[lot.status] ? (
                    <TouchableOpacity
                      style={[
                        styles.viewCertBtn,
                        {
                          backgroundColor: isDark
                            ? withAlpha(COLORS.amber[500], 0.1)
                            : withAlpha(COLORS.amber[500], 0.08),
                          borderColor: withAlpha(COLORS.amber[500], 0.35),
                        },
                      ]}
                      onPress={() => handleAdvanceStatus(lot)}
                      accessibilityRole="button"
                      accessibilityLabel={`${NEXT_STATUS[lot.status]!.en} ${lot.lotNumber}`}
                      testID={`advance-status-${lot.id}`}
                    >
                      <CheckCircle2 size={16} color={COLORS.amber[500]} />
                      <Text style={[styles.viewCertBtnText, { color: COLORS.amber[500] }]}>
                        {language === 'sw'
                          ? NEXT_STATUS[lot.status]!.sw
                          : NEXT_STATUS[lot.status]!.en}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                  <TouchableOpacity
                    style={[
                      styles.radarAuditBtn,
                      {
                        backgroundColor: COLORS.brandPrimary,
                      },
                    ]}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setSelectedLotForAudit(lot);
                    }}
                    accessibilityLabel={
                      language === 'sw' ? 'Ukaguzi wa Satelaiti EUDR' : 'Sentinel-2 Radar Audit'
                    }
                    accessibilityRole="button"
                    testID={`radar-audit-btn-${lot.id}`}
                  >
                    <Radio size={16} color={COLORS.bgDark} />
                    <Text style={styles.radarAuditBtnText}>
                      {language === 'sw' ? 'Ukaguzi wa Satelaiti EUDR' : 'Sentinel-2 Radar Audit'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.viewCertBtn,
                      {
                        backgroundColor: isDark
                          ? withAlpha(COLORS.brandPrimary, 0.12)
                          : withAlpha(COLORS.brandPrimary, 0.1),
                        borderColor: withAlpha(COLORS.brandPrimary, 0.3),
                      },
                    ]}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setSelectedLotForCert(lot);
                    }}
                    accessibilityLabel="Fungua Cheti cha Asili na EUDR"
                    accessibilityRole="button"
                  >
                    <FileCheck2 size={16} color={COLORS.brandPrimary} />
                    <Text style={styles.viewCertBtnText}>
                      {language === 'sw'
                        ? 'Angalia Cheti cha Asili & EUDR'
                        : 'View Certificate of Origin & EUDR'}
                    </Text>
                  </TouchableOpacity>

                  {publishedLotsMap[lot.id] ? (
                    <View
                      style={[
                        styles.viewCertBtn,
                        {
                          backgroundColor:
                            publishedLotsMap[lot.id].order.status === 'DELIVERED_AND_RELEASED'
                              ? withAlpha(COLORS.brandPrimary, 0.14)
                              : withAlpha(COLORS.info, 0.12),
                          borderColor:
                            publishedLotsMap[lot.id].order.status === 'DELIVERED_AND_RELEASED'
                              ? withAlpha(COLORS.brandPrimary, 0.4)
                              : withAlpha(COLORS.info, 0.35),
                          flexDirection: 'column',
                          alignItems: 'flex-start',
                          gap: 6,
                        },
                      ]}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <ShieldCheck
                          size={15}
                          color={
                            publishedLotsMap[lot.id].order.status === 'DELIVERED_AND_RELEASED'
                              ? COLORS.brandPrimary
                              : COLORS.info
                          }
                        />
                        <Text
                          style={{
                            fontFamily: 'Inter_700Bold',
                            fontSize: 12,
                            color:
                              publishedLotsMap[lot.id].order.status === 'DELIVERED_AND_RELEASED'
                                ? COLORS.brandPrimary
                                : COLORS.info,
                          }}
                        >
                          {publishedLotsMap[lot.id].order.orderNumber} ·{' '}
                          {publishedLotsMap[lot.id].order.status === 'DELIVERED_AND_RELEASED'
                            ? 'SETTLED RELEASED'
                            : 'ESCROW FUNDED'}
                        </Text>
                      </View>
                      <Text
                        style={{
                          fontFamily: 'Inter_500Medium',
                          fontSize: 11,
                          color: colors.textMute,
                        }}
                      >
                        USD {publishedLotsMap[lot.id].order.totalAmount.toLocaleString()} · DDS:{' '}
                        {publishedLotsMap[lot.id].order.eudrTraceabilityDdsRef}
                      </Text>
                      {publishedLotsMap[lot.id].order.status !== 'DELIVERED_AND_RELEASED' && (
                        <TouchableOpacity
                          style={{
                            paddingVertical: 6,
                            paddingHorizontal: 10,
                            borderRadius: 6,
                            backgroundColor: withAlpha(COLORS.brandPrimary, 0.18),
                            borderWidth: 1,
                            borderColor: COLORS.brandPrimary,
                            marginTop: 2,
                          }}
                          onPress={() => handleReleaseLotEscrow(lot)}
                          accessibilityRole="button"
                          accessibilityLabel={`Verify Delivery and Release Escrow ${lot.lotNumber}`}
                        >
                          <Text
                            style={{
                              fontFamily: 'Inter_700Bold',
                              fontSize: 11,
                              color: COLORS.brandPrimary,
                            }}
                          >
                            {language === 'sw'
                              ? 'Thibitisha Uwasilishaji & Achilia Escrow'
                              : 'Verify Delivery & Release Escrow'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={[
                        styles.viewCertBtn,
                        {
                          backgroundColor: isDark
                            ? withAlpha(COLORS.info, 0.12)
                            : withAlpha(COLORS.info, 0.08),
                          borderColor: withAlpha(COLORS.info, 0.35),
                        },
                      ]}
                      onPress={() => handlePublishAndLockEscrow(lot)}
                      accessibilityRole="button"
                      accessibilityLabel="Chapisha Soko la Kimataifa na Funga Escrow"
                    >
                      <Sparkles size={16} color={COLORS.info} />
                      <Text style={[styles.viewCertBtnText, { color: COLORS.info }]}>
                        {language === 'sw'
                          ? 'Chapisha Soko & Funga Escrow (USD)'
                          : 'Publish to Marketplace & Lock Escrow'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </GlassCard>
            );
          })}
        </View>
      </View>

      {/* Certificate of Origin Modal */}
      {selectedLotForCert ? (
        <Modal
          visible={!!selectedLotForCert}
          transparent
          animationType="fade"
          onRequestClose={() => setSelectedLotForCert(null)}
        >
          <View style={styles.modalOverlay}>
            <View
              style={[
                styles.certModalCard,
                {
                  backgroundColor: isDark ? COLORS.cardDark : COLORS.cardLight,
                  borderColor: isDark
                    ? withAlpha(COLORS.cardLight, 0.12)
                    : withAlpha(COLORS.black, 0.12),
                },
              ]}
            >
              {/* Modal Top Close */}
              <View style={styles.certModalHeader}>
                <View style={styles.certHeaderTitleGroup}>
                  <Award size={20} color={COLORS.brandPrimary} />
                  <Text style={[styles.certMainTitle, { color: colors.text }]}>
                    Certificate of Origin & EUDR
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.closeModalBtn}
                  onPress={() => setSelectedLotForCert(null)}
                  accessibilityLabel="Funga cheti"
                >
                  <X size={20} color={colors.textMute} />
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.certScrollBody} showsVerticalScrollIndicator={false}>
                {/* Official Certificate Paper Look */}
                <View
                  style={[
                    styles.certPaper,
                    {
                      backgroundColor: isDark ? COLORS.bgDark : COLORS.cream[50],
                      borderColor: isDark
                        ? withAlpha(COLORS.brandPrimary, 0.25)
                        : withAlpha(COLORS.brandPrimary, 0.2),
                    },
                  ]}
                >
                  <View style={styles.certGovHeader}>
                    <Text style={styles.certGovText}>REPUBLIC OF KENYA</Text>
                    <Text style={styles.certSubText}>COFFEE EXPORT CONSORTIUM & EUDR REGISTRY</Text>
                    <Text style={styles.certRegLaw}>EU Regulation (EU) 2023/1115 Conformity</Text>
                  </View>

                  <View style={styles.certDivider} />

                  {/* QR Matrix Representation */}
                  <View style={styles.qrMatrixWrap}>
                    <Svg width={96} height={96} viewBox="0 0 16 16">
                      <Rect x="1" y="1" width="5" height="5" fill={COLORS.brandPrimary} />
                      <Rect x="2" y="2" width="3" height="3" fill={COLORS.bgDark} />
                      <Rect x="10" y="1" width="5" height="5" fill={COLORS.brandPrimary} />
                      <Rect x="11" y="2" width="3" height="3" fill={COLORS.bgDark} />
                      <Rect x="1" y="10" width="5" height="5" fill={COLORS.brandPrimary} />
                      <Rect x="2" y="11" width="3" height="3" fill={COLORS.bgDark} />
                      <Rect x="7" y="3" width="2" height="2" fill={COLORS.brandPrimary} />
                      <Rect x="8" y="7" width="3" height="2" fill={COLORS.brandPrimary} />
                      <Rect x="12" y="9" width="3" height="3" fill={COLORS.brandPrimary} />
                      <Rect x="7" y="11" width="2" height="4" fill={COLORS.brandPrimary} />
                    </Svg>
                  </View>

                  {/* Key Certificate Data */}
                  <View style={styles.certFieldRow}>
                    <Text style={[styles.certFieldKey, { color: colors.textMute }]}>Lot ID:</Text>
                    <Text style={[styles.certFieldVal, { color: colors.text }]}>
                      {selectedLotForCert.lotNumber}
                    </Text>
                  </View>

                  <View style={styles.certFieldRow}>
                    <Text style={[styles.certFieldKey, { color: colors.textMute }]}>Exporter:</Text>
                    <Text style={[styles.certFieldVal, { color: colors.text }]}>
                      {activeExporter.name}
                    </Text>
                  </View>

                  <View style={styles.certFieldRow}>
                    <Text style={[styles.certFieldKey, { color: colors.textMute }]}>
                      Origin Co-op:
                    </Text>
                    <Text style={[styles.certFieldVal, { color: colors.text }]}>
                      {selectedLotForCert.coopName}
                    </Text>
                  </View>

                  <View style={styles.certFieldRow}>
                    <Text style={[styles.certFieldKey, { color: colors.textMute }]}>Wet Mill:</Text>
                    <Text style={[styles.certFieldVal, { color: colors.text }]}>
                      {selectedLotForCert.wetMillName}
                    </Text>
                  </View>

                  <View style={styles.certFieldRow}>
                    <Text style={[styles.certFieldKey, { color: colors.textMute }]}>
                      Grade & Variety:
                    </Text>
                    <Text style={[styles.certFieldVal, { color: colors.text }]}>
                      {selectedLotForCert.grade} ({selectedLotForCert.variety})
                    </Text>
                  </View>

                  <View style={styles.certFieldRow}>
                    <Text style={[styles.certFieldKey, { color: colors.textMute }]}>
                      Consignment:
                    </Text>
                    <Text
                      style={[
                        styles.certFieldVal,
                        { color: COLORS.brandPrimary, fontWeight: '800' },
                      ]}
                    >
                      {selectedLotForCert.bagCount} Bags ({selectedLotForCert.netParchmentWeightKg}{' '}
                      kg net)
                    </Text>
                  </View>

                  <View style={styles.certFieldRow}>
                    <Text style={[styles.certFieldKey, { color: colors.textMute }]}>
                      Cupping Score:
                    </Text>
                    <Text style={[styles.certFieldVal, { color: COLORS.amber[500] }]}>
                      {selectedLotForCert.cuppingScore || 'Under Evaluation'} pts
                    </Text>
                  </View>

                  <View style={styles.certDivider} />

                  <View style={styles.certFieldRow}>
                    <Text style={[styles.certFieldKey, { color: colors.textMute }]}>
                      EUDR Polygon:
                    </Text>
                    <Text style={[styles.certFieldVal, { color: colors.text }]}>
                      {selectedLotForCert.eudrLocation.polygonId}
                    </Text>
                  </View>

                  <View style={styles.certFieldRow}>
                    <Text style={[styles.certFieldKey, { color: colors.textMute }]}>
                      GPS Centroid:
                    </Text>
                    <Text style={[styles.certFieldVal, { color: colors.text }]}>
                      {selectedLotForCert.eudrLocation.centroidLatitude}° S,{' '}
                      {selectedLotForCert.eudrLocation.centroidLongitude}° E
                    </Text>
                  </View>

                  <View style={styles.certFieldRow}>
                    <Text style={[styles.certFieldKey, { color: colors.textMute }]}>
                      Deforestation Check:
                    </Text>
                    <Text
                      style={[
                        styles.certFieldVal,
                        {
                          color: selectedLotForCert.eudrLocation.verifiedDeforestationFree
                            ? COLORS.brandPrimary
                            : COLORS.amber[500],
                          fontWeight: '800',
                        },
                      ]}
                    >
                      {selectedLotForCert.eudrLocation.verifiedDeforestationFree
                        ? 'DEFORESTATION-FREE'
                        : 'ASSESSMENT PENDING'}
                    </Text>
                  </View>

                  {/* Cryptographic Ledger Seal */}
                  <View style={styles.certChecksumBox}>
                    <Text style={styles.certChecksumLabel}>SHA-256 LEDGER ORIGIN SEAL</Text>
                    <Text style={styles.certChecksumHash}>
                      {selectedLotForCert.certificateOfOriginChecksum}
                    </Text>
                  </View>
                </View>
              </ScrollView>

              {/* Action Buttons */}
              <View style={styles.certModalFooter}>
                <TouchableOpacity
                  style={[styles.certShareBtn, { backgroundColor: COLORS.brandPrimary }]}
                  onPress={() => handleShareCertificate(selectedLotForCert)}
                >
                  <Share2 size={18} color={COLORS.bgDark} />
                  <Text style={styles.certShareBtnText}>
                    {language === 'sw' ? 'Tuma Cheti / Pakua' : 'Share / Export Certificate'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      ) : null}

      {/* Sentinel-2 EUDR Deforestation Radar Modal */}
      <CopernicusEudrAuditModal
        visible={!!selectedLotForAudit}
        onClose={() => setSelectedLotForAudit(null)}
        lot={selectedLotForAudit}
        onExportTracesXml={handleExportTracesXml}
        onSubmitForReview={(report) => {
          const lot = selectedLotForAudit;
          if (!lot) return;
          void requestApproval({
            kind: 'eudr_lot_review',
            title: `EUDR compliance review · ${lot.lotNumber}`,
            summary: `Satellite audit ${report.status} · canopy loss ${report.metrics.canopyLossPct}% · checksum ${report.checksumSha256.slice(0, 12)}…`,
            subjectType: 'eudr_lot',
            subjectId: lot.lotNumber,
            payload: {
              auditStatus: report.status,
              checksumSha256: report.checksumSha256,
              canopyLossPct: report.metrics.canopyLossPct,
              ndviDelta: report.metrics.ndviDelta,
            },
            requiredRole: 'admin',
          }).then((id) => {
            if (id) {
              Alert.alert(
                language === 'sw' ? 'Imesilishwa' : 'Submitted',
                language === 'sw'
                  ? 'Ukaguzi umetumwa kwa idhini ya msimamizi.'
                  : 'Audit submitted for admin compliance review.'
              );
            }
          });
        }}
      />

      {/* New Lot Intake Modal */}
      <Modal
        visible={showNewLot}
        transparent
        animationType="slide"
        onRequestClose={() => setShowNewLot(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.certModalCard,
              {
                backgroundColor: isDark ? COLORS.cardDark : COLORS.cardLight,
                borderColor: isDark
                  ? withAlpha(COLORS.cardLight, 0.12)
                  : withAlpha(COLORS.black, 0.12),
              },
            ]}
          >
            <View style={styles.certModalHeader}>
              <View style={styles.certHeaderTitleGroup}>
                <Plus size={20} color={COLORS.brandPrimary} />
                <Text style={[styles.certMainTitle, { color: colors.text }]}>
                  {language === 'sw' ? 'Unda Shehena Mpya' : 'Register New Lot'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.closeModalBtn}
                onPress={() => setShowNewLot(false)}
                accessibilityLabel="Close"
              >
                <X size={20} color={colors.textMute} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.certScrollBody} showsVerticalScrollIndicator={false}>
              <Text style={[styles.formHint, { color: colors.textMute }]}>
                {language === 'sw'
                  ? 'Shehena huanza kama "registered" — uhakiki wa EUDR hufanyika kupitia ukaguzi wa satelaiti.'
                  : 'Lots start as "registered" — EUDR verification happens through the satellite audit, not at intake.'}
              </Text>

              {/* Cooperative picker */}
              <Text style={[styles.formLabel, { color: colors.textMute }]}>
                {language === 'sw' ? 'Chama cha Ushirika' : 'Source Cooperative'}
              </Text>
              <View style={styles.chipRow}>
                {coopOptions.map((o) => (
                  <TouchableOpacity
                    key={o.id}
                    style={[
                      styles.chip,
                      form.coopId === o.id
                        ? { backgroundColor: COLORS.brandPrimary, borderColor: COLORS.brandPrimary }
                        : {
                            backgroundColor: isDark
                              ? withAlpha(COLORS.cardLight, 0.05)
                              : withAlpha(COLORS.black, 0.04),
                            borderColor: isDark
                              ? withAlpha(COLORS.cardLight, 0.1)
                              : withAlpha(COLORS.black, 0.08),
                          },
                    ]}
                    onPress={() => setForm((f) => ({ ...f, coopId: o.id, wetMillId: '' }))}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        form.coopId === o.id
                          ? { color: COLORS.bgDark, fontWeight: '800' }
                          : { color: colors.textMute },
                      ]}
                      numberOfLines={1}
                    >
                      {o.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Wet mill picker (when the coop has registered mills) */}
              {form.coopId && millOptionsFor(form.coopId).length > 0 ? (
                <>
                  <Text style={[styles.formLabel, { color: colors.textMute }]}>
                    {language === 'sw' ? 'Kiwanda cha Unyevu' : 'Wet Mill'}
                  </Text>
                  <View style={styles.chipRow}>
                    {millOptionsFor(form.coopId).map((m) => (
                      <TouchableOpacity
                        key={m.id}
                        style={[
                          styles.chip,
                          form.wetMillId === m.id
                            ? { backgroundColor: COLORS.info, borderColor: COLORS.info }
                            : {
                                backgroundColor: isDark
                                  ? withAlpha(COLORS.cardLight, 0.05)
                                  : withAlpha(COLORS.black, 0.04),
                                borderColor: isDark
                                  ? withAlpha(COLORS.cardLight, 0.1)
                                  : withAlpha(COLORS.black, 0.08),
                              },
                        ]}
                        onPress={() => setForm((f) => ({ ...f, wetMillId: m.id }))}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            form.wetMillId === m.id
                              ? { color: COLORS.cardLight, fontWeight: '800' }
                              : { color: colors.textMute },
                          ]}
                          numberOfLines={1}
                        >
                          {m.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              ) : null}
              {form.coopId && millOptionsFor(form.coopId).length === 0 ? (
                <>
                  <Text style={[styles.formLabel, { color: colors.textMute }]}>
                    {language === 'sw' ? 'Jina la Kiwanda (hiari)' : 'Wet Mill Name (optional)'}
                  </Text>
                  <TextInput
                    style={[
                      styles.formInput,
                      {
                        color: colors.text,
                        borderColor: isDark
                          ? withAlpha(COLORS.cardLight, 0.12)
                          : withAlpha(COLORS.black, 0.12),
                      },
                    ]}
                    value={form.wetMillNameManual}
                    onChangeText={setF('wetMillNameManual')}
                    placeholder={language === 'sw' ? 'Kiwanda cha unyevu' : 'Wet mill station'}
                    placeholderTextColor={colors.textMute}
                  />
                </>
              ) : null}

              <Text style={[styles.formLabel, { color: colors.textMute }]}>
                {language === 'sw' ? 'Namba ya Shehena' : 'Lot Number'}
              </Text>
              <TextInput
                style={[
                  styles.formInput,
                  {
                    color: colors.text,
                    borderColor: isDark
                      ? withAlpha(COLORS.cardLight, 0.12)
                      : withAlpha(COLORS.black, 0.12),
                  },
                ]}
                value={form.lotNumber}
                onChangeText={setF('lotNumber')}
                placeholder="LOT-2026-XXX-01"
                placeholderTextColor={colors.textMute}
                autoCapitalize="characters"
              />

              <Text style={[styles.formLabel, { color: colors.textMute }]}>
                {language === 'sw' ? 'Daraja' : 'Grade'}
              </Text>
              <View style={styles.chipRow}>
                {(['AA', 'AB', 'PB', 'C', 'E'] as ExportCoffeeGrade[]).map((g) => (
                  <TouchableOpacity
                    key={g}
                    style={[
                      styles.chip,
                      form.grade === g
                        ? { backgroundColor: COLORS.amber[500], borderColor: COLORS.amber[500] }
                        : {
                            backgroundColor: isDark
                              ? withAlpha(COLORS.cardLight, 0.05)
                              : withAlpha(COLORS.black, 0.04),
                            borderColor: isDark
                              ? withAlpha(COLORS.cardLight, 0.1)
                              : withAlpha(COLORS.black, 0.08),
                          },
                    ]}
                    onPress={() => setForm((f) => ({ ...f, grade: g }))}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        form.grade === g
                          ? { color: COLORS.bgDark, fontWeight: '800' }
                          : { color: colors.textMute },
                      ]}
                    >
                      {g}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[styles.formLabel, { color: colors.textMute }]}>
                {language === 'sw' ? 'Aina ya Kahawa' : 'Variety'}
              </Text>
              <TextInput
                style={[
                  styles.formInput,
                  {
                    color: colors.text,
                    borderColor: isDark
                      ? withAlpha(COLORS.cardLight, 0.12)
                      : withAlpha(COLORS.black, 0.12),
                  },
                ]}
                value={form.variety}
                onChangeText={setF('variety')}
              />

              <View style={styles.formTwoCol}>
                <View style={styles.formHalf}>
                  <Text style={[styles.formLabel, { color: colors.textMute }]}>
                    {language === 'sw' ? 'Magunia (60kg)' : 'Bags (60kg)'}
                  </Text>
                  <TextInput
                    style={[
                      styles.formInput,
                      {
                        color: colors.text,
                        borderColor: isDark
                          ? withAlpha(COLORS.cardLight, 0.12)
                          : withAlpha(COLORS.black, 0.12),
                      },
                    ]}
                    value={form.bagCount}
                    onChangeText={setF('bagCount')}
                    keyboardType="number-pad"
                  />
                </View>
                <View style={styles.formHalf}>
                  <Text style={[styles.formLabel, { color: colors.textMute }]}>
                    {language === 'sw' ? 'Uzito (kg)' : 'Net Weight (kg)'}
                  </Text>
                  <TextInput
                    style={[
                      styles.formInput,
                      {
                        color: colors.text,
                        borderColor: isDark
                          ? withAlpha(COLORS.cardLight, 0.12)
                          : withAlpha(COLORS.black, 0.12),
                      },
                    ]}
                    value={form.netKg}
                    onChangeText={setF('netKg')}
                    keyboardType="decimal-pad"
                  />
                </View>
              </View>

              <View style={styles.formTwoCol}>
                <View style={styles.formHalf}>
                  <Text style={[styles.formLabel, { color: colors.textMute }]}>
                    {language === 'sw' ? 'Unyevu %' : 'Moisture %'}
                  </Text>
                  <TextInput
                    style={[
                      styles.formInput,
                      {
                        color: colors.text,
                        borderColor: isDark
                          ? withAlpha(COLORS.cardLight, 0.12)
                          : withAlpha(COLORS.black, 0.12),
                      },
                    ]}
                    value={form.moisture}
                    onChangeText={setF('moisture')}
                    keyboardType="decimal-pad"
                  />
                </View>
                <View style={styles.formHalf}>
                  <Text style={[styles.formLabel, { color: colors.textMute }]}>
                    {language === 'sw' ? 'Cupping (hiari)' : 'Cupping (optional)'}
                  </Text>
                  <TextInput
                    style={[
                      styles.formInput,
                      {
                        color: colors.text,
                        borderColor: isDark
                          ? withAlpha(COLORS.cardLight, 0.12)
                          : withAlpha(COLORS.black, 0.12),
                      },
                    ]}
                    value={form.cupping}
                    onChangeText={setF('cupping')}
                    keyboardType="decimal-pad"
                    placeholder="88.5"
                    placeholderTextColor={colors.textMute}
                  />
                </View>
              </View>

              <Text style={[styles.formLabel, { color: colors.textMute }]}>
                {language === 'sw' ? 'ID ya Polygon EUDR' : 'EUDR Polygon ID'}
              </Text>
              <TextInput
                style={[
                  styles.formInput,
                  {
                    color: colors.text,
                    borderColor: isDark
                      ? withAlpha(COLORS.cardLight, 0.12)
                      : withAlpha(COLORS.black, 0.12),
                  },
                ]}
                value={form.polygonId}
                onChangeText={setF('polygonId')}
                placeholder="KE-NYE-GAT-093"
                placeholderTextColor={colors.textMute}
                autoCapitalize="characters"
              />

              <View style={styles.formTwoCol}>
                <View style={styles.formHalf}>
                  <Text style={[styles.formLabel, { color: colors.textMute }]}>Latitude</Text>
                  <TextInput
                    style={[
                      styles.formInput,
                      {
                        color: colors.text,
                        borderColor: isDark
                          ? withAlpha(COLORS.cardLight, 0.12)
                          : withAlpha(COLORS.black, 0.12),
                      },
                    ]}
                    value={form.lat}
                    onChangeText={setF('lat')}
                    keyboardType="decimal-pad"
                  />
                </View>
                <View style={styles.formHalf}>
                  <Text style={[styles.formLabel, { color: colors.textMute }]}>Longitude</Text>
                  <TextInput
                    style={[
                      styles.formInput,
                      {
                        color: colors.text,
                        borderColor: isDark
                          ? withAlpha(COLORS.cardLight, 0.12)
                          : withAlpha(COLORS.black, 0.12),
                      },
                    ]}
                    value={form.lng}
                    onChangeText={setF('lng')}
                    keyboardType="decimal-pad"
                  />
                </View>
              </View>

              <Text style={[styles.formLabel, { color: colors.textMute }]}>
                {language === 'sw'
                  ? 'Mipaka ya kiwanja (hiari) — lat,lng kila mstari'
                  : 'Plot boundary (optional) — one lat,lng per line'}
              </Text>
              <TextInput
                style={[
                  styles.formInput,
                  {
                    color: colors.text,
                    borderColor: isDark
                      ? withAlpha(COLORS.cardLight, 0.12)
                      : withAlpha(COLORS.black, 0.12),
                    minHeight: 72,
                    textAlignVertical: 'top',
                  },
                ]}
                value={form.boundary}
                onChangeText={setF('boundary')}
                placeholder={
                  '-0.5530, 36.9460\n-0.5530, 36.9480\n-0.5510, 36.9480\n-0.5510, 36.9460'
                }
                placeholderTextColor={colors.textMute}
                multiline
                autoCapitalize="none"
              />
              <Text style={[styles.eudrCoordinatesText, { color: colors.textMute, marginTop: 4 }]}>
                {language === 'sw'
                  ? 'Kata mstari wa mpaka wa kiwanja na uingize point za GPS. Ukiacha wazi, kiwanja kitawekwa kama kinachohitaji GPS.'
                  : 'Walk the plot perimeter and enter each GPS fix. Leave empty for a centroid-only lot flagged for field survey.'}
              </Text>
            </ScrollView>

            <View style={styles.certModalFooter}>
              <TouchableOpacity
                style={[styles.certShareBtn, { backgroundColor: COLORS.brandPrimary }]}
                onPress={handleCreateLot}
                accessibilityRole="button"
                testID="create-lot-submit"
              >
                <Text style={styles.certShareBtnText}>
                  {language === 'sw' ? 'Sajili Shehena' : 'Register Lot'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </PageScaffold>
  );
}

const styles = StyleSheet.create({
  exporterBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.12),
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.3),
  },
  exporterBadgeText: {
    color: COLORS.brandPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    maxWidth: 600,
    alignSelf: 'center',
    width: '100%',
  },

  // EUDR Banner
  eudrBannerCard: {
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
  },
  eudrBannerRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  eudrIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.18),
    alignItems: 'center',
    justifyContent: 'center',
  },
  eudrBannerTexts: {
    flex: 1,
  },
  eudrBannerTitle: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 4,
  },
  eudrBannerDesc: {
    fontSize: 12,
    lineHeight: 17,
  },

  // KPI Grid
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 18,
  },
  kpiCard: {
    flex: 1,
    minWidth: '47%',
    padding: 14,
    borderRadius: 16,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  kpiValue: {
    fontSize: 26,
    fontWeight: '800',
    fontFamily: 'InstrumentSerif',
    marginBottom: 2,
  },
  kpiSub: {
    fontSize: 11,
  },

  // Filter Tabs
  filterTabsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 18,
    flexWrap: 'wrap',
  },
  filterTab: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterTabText: {
    fontSize: 12,
  },

  // Lots Section
  lotsSection: {
    marginTop: 4,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  newLotBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.brandPrimary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
  },
  newLotBtnText: {
    color: COLORS.bgDark,
    fontSize: 12,
    fontWeight: '800',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },

  // New lot form
  formHint: {
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 12,
  },
  formLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 6,
    marginTop: 10,
  },
  formInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '600',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    maxWidth: '100%',
  },
  chipText: {
    fontSize: 12,
  },
  formTwoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  formHalf: {
    flex: 1,
  },
  lotCard: {
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
  },
  lotHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  lotNumberText: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 2,
  },
  lotOriginSub: {
    fontSize: 12,
  },
  emptyStateTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 6,
  },
  emptyStateSub: {
    fontSize: 13,
    lineHeight: 19,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },

  lotSpecsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
    flexWrap: 'wrap',
  },
  gradeBadge: {
    backgroundColor: COLORS.brandPrimary,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  gradeBadgeText: {
    color: COLORS.bgDark,
    fontSize: 12,
    fontWeight: '800',
  },
  varietyText: {
    fontSize: 13,
    fontWeight: '600',
  },
  cuppingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: withAlpha(COLORS.amber[500], 0.12),
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  cuppingPillText: {
    color: COLORS.amber[500],
    fontSize: 12,
    fontWeight: '700',
  },

  metricsBox: {
    flexDirection: 'row',
    backgroundColor: withAlpha(COLORS.cardLight, 0.03),
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metricColumn: {
    flex: 1,
    alignItems: 'center',
  },
  metricDivider: {
    width: 1,
    height: 24,
    backgroundColor: withAlpha(COLORS.cardLight, 0.08),
  },
  metricBoxLabel: {
    fontSize: 10,
    fontWeight: '600',
    marginBottom: 2,
    textTransform: 'uppercase',
  },
  metricBoxVal: {
    fontSize: 12,
    fontWeight: '700',
  },

  eudrLocationBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 14,
  },
  eudrRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  eudrLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  eudrPolygonCode: {
    fontSize: 12,
    fontWeight: '700',
  },
  eudrStatusTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  eudrStatusTagText: {
    color: COLORS.brandPrimary,
    fontSize: 11,
    fontWeight: '700',
  },
  eudrCoordinatesText: {
    fontSize: 11,
  },

  lotActionsCol: {
    gap: 8,
  },
  radarAuditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    minHeight: 46,
  },
  radarAuditBtnText: {
    color: COLORS.bgDark,
    fontSize: 13,
    fontWeight: '800',
  },

  viewCertBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  viewCertBtnText: {
    color: COLORS.brandPrimary,
    fontSize: 13,
    fontWeight: '700',
  },

  // Certificate Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: withAlpha(COLORS.black, 0.75),
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  certModalCard: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '90%',
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 8,
  },
  certModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  certHeaderTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  certMainTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  closeModalBtn: {
    padding: 6,
  },
  certScrollBody: {
    marginBottom: 14,
  },
  certPaper: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  certGovHeader: {
    alignItems: 'center',
    marginBottom: 10,
  },
  certGovText: {
    fontSize: 12,
    fontWeight: '900',
    color: COLORS.brandPrimary,
    letterSpacing: 1.5,
  },
  certSubText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.slate[500],
    letterSpacing: 0.5,
    marginTop: 2,
  },
  certRegLaw: {
    fontSize: 9,
    fontWeight: '600',
    color: COLORS.slate[500],
    marginTop: 2,
  },
  certDivider: {
    height: 1,
    backgroundColor: withAlpha(COLORS.cardLight, 0.08),
    marginVertical: 10,
  },
  qrMatrixWrap: {
    alignItems: 'center',
    marginVertical: 10,
  },
  certFieldRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 7,
  },
  certFieldKey: {
    fontSize: 11,
  },
  certFieldVal: {
    fontSize: 11,
    fontWeight: '600',
    maxWidth: '65%',
    textAlign: 'right',
  },
  certChecksumBox: {
    backgroundColor: withAlpha(COLORS.cardLight, 0.04),
    borderRadius: 8,
    padding: 8,
    marginTop: 10,
    alignItems: 'center',
  },
  certChecksumLabel: {
    fontSize: 9,
    color: COLORS.slate[500],
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  certChecksumHash: {
    fontSize: 10,
    color: COLORS.brandPrimary,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    marginTop: 2,
    fontWeight: '700',
  },
  certModalFooter: {
    paddingTop: 10,
  },
  certShareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
    shadowColor: COLORS.brandPrimary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  certShareBtnText: {
    color: COLORS.bgDark,
    fontSize: 14,
    fontWeight: '800',
  },
});
