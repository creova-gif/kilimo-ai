/**
 * Kilimo AI — SyncBadge
 *
 * First-class sync status for ERP surfaces (IA doc priority #3).
 * Derives state from the persistent outbox — never claims "live" or
 * "real-time"; data is sync-based, and the badge says exactly that.
 *
 * States: synced (queue empty) · pending (N queued) · failed is folded
 * into pending here because the outbox retries automatically; the badge
 * taps through to the approvals/sync surface when provided.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Cloud, CloudOff } from 'lucide-react-native';
import { useTheme } from '../../constants/Theme';
import { useKilimoStore, type SyncQueueItem } from '../../store/useKilimoStore';

interface SyncBadgeProps {
  /** Restrict the count to specific queue item types (e.g. ['eudr_lot']). */
  types?: SyncQueueItem['type'][];
  onPress?: () => void;
}

export default function SyncBadge({ types, onPress }: SyncBadgeProps) {
  const { colors, isDark } = useTheme();
  const queue = useKilimoStore((s) => s.syncQueue);
  const count = types ? queue.filter((i) => types.includes(i.type)).length : queue.length;

  const pending = count > 0;
  const fg = pending ? '#B45309' : (colors.success ?? '#166534');
  const bg = pending
    ? isDark
      ? 'rgba(217,164,65,0.14)'
      : 'rgba(217,164,65,0.10)'
    : isDark
      ? 'rgba(34,197,94,0.12)'
      : 'rgba(34,197,94,0.10)';
  const Icon = pending ? CloudOff : Cloud;

  const content = (
    <>
      <Icon size={12} color={fg} />
      <Text style={[styles.label, { color: fg }]}>{pending ? `${count} queued` : 'Synced'}</Text>
    </>
  );

  const style = [styles.badge, { backgroundColor: bg }];

  if (onPress) {
    return (
      <TouchableOpacity
        style={style}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={pending ? `${count} items queued to sync` : 'All changes synced'}
      >
        {content}
      </TouchableOpacity>
    );
  }
  return <View style={style}>{content}</View>;
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
  },
});
