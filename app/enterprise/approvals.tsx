/**
 * Kilimo AI — Unified Approvals Inbox
 *
 * The "Needs you" queue from the ERP IA: one role-filtered list of every
 * pending co-op decision (input advances, payout batches, EUDR lot reviews,
 * contract escalations, member exceptions). Backed by public.approvals via
 * lib/enterprise/approvals.ts — RLS enforces required_role server-side;
 * this screen only renders what the user is allowed to see.
 *
 * Two-tap decisions, member/org context inline, sync status visible.
 */

import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import {
  ChevronLeft,
  Check,
  X,
  ClipboardCheck,
  Banknote,
  Package,
  FileSignature,
  UserX,
  HelpCircle,
  CloudOff,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../../constants/Theme';
import PageScaffold, { GlassCard } from '../../components/PageScaffold';
import {
  useApprovalsStore,
  decideApproval,
  type Approval,
  type ApprovalKind,
} from '../../lib/enterprise/approvals';
import { useKilimoStore } from '../../store/useKilimoStore';

const KIND_META: Record<ApprovalKind, { icon: any; label: string }> = {
  input_advance: { icon: Banknote, label: 'Input advance' },
  payout_batch: { icon: Banknote, label: 'Payout batch' },
  eudr_lot_review: { icon: Package, label: 'EUDR lot review' },
  contract_escalation: { icon: FileSignature, label: 'Contract escalation' },
  member_exception: { icon: UserX, label: 'Member exception' },
  other: { icon: HelpCircle, label: 'Other' },
};

const ROLE_LABEL: Record<string, string> = {
  clerk: 'Clerk',
  treasurer: 'Treasurer',
  admin: 'Admin',
};

export default function ApprovalsScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const approvals = useApprovalsStore((s) => s.approvals);
  const hydrated = useApprovalsStore((s) => s.hydrated);
  const syncQueue = useKilimoStore((s) => s.syncQueue);
  const pendingSync = syncQueue.filter((i) => i.type === 'approval').length;

  const { pending, decided } = useMemo(() => {
    const sorted = [...approvals].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return {
      pending: sorted.filter((a) => a.status === 'pending'),
      decided: sorted.filter((a) => a.status !== 'pending'),
    };
  }, [approvals]);

  const handleDecide = async (a: Approval, decision: 'approved' | 'declined') => {
    await Haptics.notificationAsync(
      decision === 'approved'
        ? Haptics.NotificationFeedbackType.Success
        : Haptics.NotificationFeedbackType.Warning
    );
    await decideApproval(a.id, decision).catch(() => {});
  };

  const renderItem = (a: Approval) => {
    const meta = KIND_META[a.kind] ?? KIND_META.other;
    const Icon = meta.icon;
    const isPending = a.status === 'pending';
    const borderColor = isPending
      ? colors.warning ?? '#D9A441'
      : a.status === 'approved'
        ? colors.success ?? '#22c55e'
        : colors.error ?? '#ef4444';

    return (
      <GlassCard key={a.id} style={[styles.card, { borderLeftColor: borderColor, borderLeftWidth: 4 }]}>
        <View style={styles.cardHeader}>
          <View style={[styles.kindIcon, { backgroundColor: colors.primaryLight }]}>
            <Icon size={16} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
              {a.title}
            </Text>
            <Text style={[styles.subtitle, { color: colors.textMute }]}>
              {meta.label} · requires {ROLE_LABEL[a.requiredRole] ?? a.requiredRole}
            </Text>
          </View>
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: isPending
                  ? 'rgba(217,164,65,0.15)'
                  : a.status === 'approved'
                    ? 'rgba(34,197,94,0.15)'
                    : 'rgba(239,68,68,0.15)',
              },
            ]}
          >
            <Text
              style={[
                styles.statusText,
                {
                  color: isPending
                    ? colors.warning ?? '#B45309'
                    : a.status === 'approved'
                      ? '#166534'
                      : '#991B1B',
                },
              ]}
            >
              {a.status.toUpperCase()}
            </Text>
          </View>
        </View>
        {a.summary ? (
          <Text style={[styles.summary, { color: colors.textMute }]} numberOfLines={3}>
            {a.summary}
          </Text>
        ) : null}
        {a.decisionNote ? (
          <Text style={[styles.decisionNote, { color: colors.textMute }]}>
            Note: {a.decisionNote}
          </Text>
        ) : null}
        {isPending && (
          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: colors.primary }]}
              onPress={() => handleDecide(a, 'approved')}
              accessibilityRole="button"
              accessibilityLabel={`Approve ${a.title}`}
            >
              <Check size={15} color="#fff" />
              <Text style={styles.actionBtnText}>Approve</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionBtn, styles.declineBtn, { borderColor: colors.error ?? '#ef4444' }]}
              onPress={() => handleDecide(a, 'declined')}
              accessibilityRole="button"
              accessibilityLabel={`Decline ${a.title}`}
            >
              <X size={15} color={colors.error ?? '#ef4444'} />
              <Text style={[styles.actionBtnText, { color: colors.error ?? '#ef4444' }]}>Decline</Text>
            </TouchableOpacity>
          </View>
        )}
      </GlassCard>
    );
  };

  return (
    <PageScaffold title="" scroll>
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Go back">
            <ChevronLeft size={24} color={colors.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Approvals</Text>
            <Text style={[styles.headerSub, { color: colors.textMute }]}>
              {pending.length} pending{decided.length > 0 ? ` · ${decided.length} decided` : ''}
            </Text>
          </View>
          {pendingSync > 0 && (
            <View style={[styles.syncBadge, { backgroundColor: 'rgba(217,164,65,0.15)' }]}>
              <CloudOff size={12} color={colors.warning ?? '#B45309'} />
              <Text style={[styles.syncBadgeText, { color: colors.warning ?? '#B45309' }]}>
                {pendingSync} queued
              </Text>
            </View>
          )}
        </View>

        {!hydrated && approvals.length === 0 ? (
          <GlassCard style={styles.emptyCard}>
            <ClipboardCheck size={28} color={colors.textMute} />
            <Text style={[styles.emptyText, { color: colors.textMute }]}>
              Loading approvals…
            </Text>
          </GlassCard>
        ) : pending.length === 0 && decided.length === 0 ? (
          <GlassCard style={styles.emptyCard}>
            <ClipboardCheck size={28} color={colors.textMute} />
            <Text style={[styles.emptyText, { color: colors.textMute }]}>
              No approvals for your role. You're all caught up.
            </Text>
          </GlassCard>
        ) : (
          <>
            {pending.length > 0 && (
              <>
                <Text style={[styles.sectionLabel, { color: colors.textMute }]}>NEEDS YOU</Text>
                {pending.map(renderItem)}
              </>
            )}
            {decided.length > 0 && (
              <>
                <Text style={[styles.sectionLabel, { color: colors.textMute, marginTop: 16 }]}>DECIDED</Text>
                {decided.map(renderItem)}
              </>
            )}
          </>
        )}
      </View>
    </PageScaffold>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
  },
  headerSub: {
    fontSize: 13,
    marginTop: 2,
  },
  syncBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  syncBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  card: {
    marginBottom: 10,
    padding: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  kindIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  statusPill: {
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  summary: {
    fontSize: 12,
    marginTop: 10,
    lineHeight: 17,
  },
  decisionNote: {
    fontSize: 11,
    marginTop: 8,
    fontStyle: 'italic',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    paddingVertical: 10,
  },
  declineBtn: {
    backgroundColor: 'transparent',
    borderWidth: 1,
  },
  actionBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 40,
    gap: 10,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
  },
});
