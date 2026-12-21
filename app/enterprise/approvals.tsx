/**
 * RillField — Unified Approvals Inbox
 *
 * The "Needs you" queue from the ERP IA: one role-filtered list of every
 * pending co-op decision (input advances, payout batches, EUDR lot reviews,
 * contract escalations, member exceptions). Backed by public.approvals via
 * lib/enterprise/approvals.ts — RLS enforces required_role server-side;
 * this screen only renders what the user is allowed to see.
 *
 * Two-tap decisions, member/org context inline, sync status visible.
 */

import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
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
  BookOpen,
  Plus,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import PageScaffold, { GlassCard } from '../../components/PageScaffold';
import {
  useApprovalsStore,
  decideApproval,
  type Approval,
  type ApprovalKind,
} from '../../lib/enterprise/approvals';
import SyncBadge from '../../components/enterprise/SyncBadge';
import { submitKnowledgeDraft } from '../../lib/knowledge/reviewSync';

const KIND_META: Record<ApprovalKind, { icon: any; label: string }> = {
  input_advance: { icon: Banknote, label: 'Input advance' },
  payout_batch: { icon: Banknote, label: 'Payout batch' },
  eudr_lot_review: { icon: Package, label: 'EUDR lot review' },
  contract_escalation: { icon: FileSignature, label: 'Contract escalation' },
  member_exception: { icon: UserX, label: 'Member exception' },
  knowledge_validation: { icon: BookOpen, label: 'Knowledge validation' },
  other: { icon: HelpCircle, label: 'Other' },
};

const ROLE_LABEL: Record<string, string> = {
  clerk: 'Clerk',
  treasurer: 'Treasurer',
  admin: 'Admin',
};

export default function ApprovalsScreen() {
  const router = useRouter();
  const { colors, isDark: _isDark } = useTheme();
  const approvals = useApprovalsStore((s) => s.approvals);
  const hydrated = useApprovalsStore((s) => s.hydrated);

  const [showKnowledgeForm, setShowKnowledgeForm] = useState(false);
  const [kTitle, setKTitle] = useState('');
  const [kContent, setKContent] = useState('');
  const [kRegion, setKRegion] = useState('');
  const [kCrop, setKCrop] = useState('');
  const [kSource, setKSource] = useState('');
  const [kBusy, setKBusy] = useState(false);
  const [kMsg, setKMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSubmitKnowledge = async () => {
    if (!kTitle.trim() || !kContent.trim() || kBusy) return;
    setKBusy(true);
    setKMsg(null);
    const res = await submitKnowledgeDraft({
      title: kTitle.trim(),
      content: kContent.trim(),
      region: kRegion.trim() || undefined,
      crop: kCrop.trim() || undefined,
      source: kSource.trim() || undefined,
    });
    setKBusy(false);
    if (res.ok) {
      setKMsg({ ok: true, text: 'Submitted — an org admin can now review it in this queue.' });
      setKTitle('');
      setKContent('');
      setKRegion('');
      setKCrop('');
      setKSource('');
      setShowKnowledgeForm(false);
    } else {
      setKMsg({ ok: false, text: `Submit failed: ${res.error ?? 'unknown'}` });
    }
  };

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
      ? (colors.warning ?? COLORS.accentGold)
      : a.status === 'approved'
        ? (colors.success ?? COLORS.success)
        : (colors.error ?? COLORS.red[500]);

    return (
      <GlassCard
        key={a.id}
        style={[styles.card, { borderLeftColor: borderColor, borderLeftWidth: 4 }]}
      >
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
                  ? withAlpha(COLORS.accentGold, 0.15)
                  : a.status === 'approved'
                    ? withAlpha(COLORS.success, 0.15)
                    : withAlpha(COLORS.red[500], 0.15),
              },
            ]}
          >
            <Text
              style={[
                styles.statusText,
                {
                  color: isPending
                    ? (colors.warning ?? COLORS.warningText)
                    : a.status === 'approved'
                      ? COLORS.brandPrimaryDim
                      : COLORS.red[800],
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
              <Check size={15} color={COLORS.cardLight} />
              <Text style={styles.actionBtnText}>Approve</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.actionBtn,
                styles.declineBtn,
                { borderColor: colors.error ?? COLORS.red[500] },
              ]}
              onPress={() => handleDecide(a, 'declined')}
              accessibilityRole="button"
              accessibilityLabel={`Decline ${a.title}`}
            >
              <X size={15} color={colors.error ?? COLORS.red[500]} />
              <Text style={[styles.actionBtnText, { color: colors.error ?? COLORS.red[500] }]}>
                Decline
              </Text>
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
          <SyncBadge types={['approval']} />
        </View>

        <TouchableOpacity
          style={[styles.knowledgeToggle, { borderColor: colors.border }]}
          onPress={() => setShowKnowledgeForm(!showKnowledgeForm)}
          accessibilityRole="button"
        >
          <BookOpen size={15} color={colors.primary} />
          <Text style={[styles.knowledgeToggleText, { color: colors.primary }]}>
            {showKnowledgeForm ? 'Close' : 'Submit knowledge for review'}
          </Text>
          <Plus
            size={15}
            color={colors.primary}
            style={{ transform: [{ rotate: showKnowledgeForm ? '45deg' : '0deg' }] }}
          />
        </TouchableOpacity>

        {showKnowledgeForm && (
          <GlassCard style={styles.knowledgeForm}>
            <Text style={[styles.formLabel, { color: colors.text }]}>Title</Text>
            <TextInput
              style={[styles.formInput, { color: colors.text, borderColor: colors.border }]}
              placeholder="e.g. Maize stem borer control in Nyeri highlands"
              placeholderTextColor={colors.textMute}
              value={kTitle}
              onChangeText={setKTitle}
            />
            <Text style={[styles.formLabel, { color: colors.text }]}>Content</Text>
            <TextInput
              style={[
                styles.formInput,
                styles.formArea,
                { color: colors.text, borderColor: colors.border },
              ]}
              placeholder="The agronomic guidance itself…"
              placeholderTextColor={colors.textMute}
              value={kContent}
              onChangeText={setKContent}
              multiline
            />
            <View style={styles.formRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.formLabel, { color: colors.text }]}>Region</Text>
                <TextInput
                  style={[styles.formInput, { color: colors.text, borderColor: colors.border }]}
                  placeholder="e.g. Nyeri"
                  placeholderTextColor={colors.textMute}
                  value={kRegion}
                  onChangeText={setKRegion}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.formLabel, { color: colors.text }]}>Crop</Text>
                <TextInput
                  style={[styles.formInput, { color: colors.text, borderColor: colors.border }]}
                  placeholder="e.g. Maize"
                  placeholderTextColor={colors.textMute}
                  value={kCrop}
                  onChangeText={setKCrop}
                />
              </View>
            </View>
            <Text style={[styles.formLabel, { color: colors.text }]}>Source (optional)</Text>
            <TextInput
              style={[styles.formInput, { color: colors.text, borderColor: colors.border }]}
              placeholder="e.g. KALRO bulletin 2024, field trial"
              placeholderTextColor={colors.textMute}
              value={kSource}
              onChangeText={setKSource}
            />
            {kMsg && (
              <Text style={{ color: kMsg.ok ? COLORS.success : COLORS.error, fontSize: 12 }}>
                {kMsg.text}
              </Text>
            )}
            <TouchableOpacity
              style={[
                styles.submitBtn,
                {
                  backgroundColor: colors.primary,
                  opacity: kTitle.trim() && kContent.trim() ? 1 : 0.5,
                },
              ]}
              onPress={() => {
                void handleSubmitKnowledge();
              }}
              disabled={!kTitle.trim() || !kContent.trim() || kBusy}
            >
              <Text style={styles.submitBtnText}>
                {kBusy ? 'Submitting…' : 'Submit for review'}
              </Text>
            </TouchableOpacity>
          </GlassCard>
        )}

        {!hydrated && approvals.length === 0 ? (
          <GlassCard style={styles.emptyCard}>
            <ClipboardCheck size={28} color={colors.textMute} />
            <Text style={[styles.emptyText, { color: colors.textMute }]}>Loading approvals…</Text>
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
                <Text style={[styles.sectionLabel, { color: colors.textMute, marginTop: 16 }]}>
                  DECIDED
                </Text>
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
    color: COLORS.cardLight,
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
  knowledgeToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  knowledgeToggleText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  knowledgeForm: {
    padding: 14,
    gap: 8,
    marginBottom: 16,
  },
  formLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  formInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  formArea: {
    minHeight: 90,
    textAlignVertical: 'top',
  },
  formRow: {
    flexDirection: 'row',
    gap: 10,
  },
  submitBtn: {
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 4,
  },
  submitBtnText: {
    color: COLORS.cardLight,
    fontWeight: '700',
    fontSize: 13,
  },
});
