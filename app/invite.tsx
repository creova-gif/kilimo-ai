/**
 * RillField — Beta Invite Redemption
 *
 * Clarks/co-op staff receive a KIL-XXXXXXXX code from Rillstone ops and redeem
 * it here to join their organization. Redemption goes through the
 * `redeem-invite` edge function (service role) — the client never touches
 * beta_invites or organization_memberships directly.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  StyleSheet as _StyleSheet,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { TicketCheck } from 'lucide-react-native';
import PageScaffold from '../components/PageScaffold';
import { useTheme, COLORS } from '../constants/Theme';
import { useT } from '../lib/i18n';
import { invokeAuthedFunction } from '../lib/supabase';
import { hydrateEnterpriseOrgs } from '../lib/enterprise/orgHydration';

export default function InviteScreen() {
  const { t } = useT('screens');
  const router = useRouter();
  const { colors, isDark } = useTheme();

  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const redeem = async () => {
    const normalized = code.trim().toUpperCase();
    if (!normalized) return;
    setBusy(true);
    setError(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const { data, error: fnError } = await invokeAuthedFunction<{
      ok?: boolean;
      error?: string;
      organization?: { name?: string };
    }>('redeem-invite', { body: { code: normalized } });

    setBusy(false);

    if (fnError || !data?.ok) {
      const code_err = (data as any)?.error ?? fnError?.message ?? 'unknown';
      const messages: Record<string, [string, string]> = {
        not_authenticated: [t('signInToYourAccount'), t('openRillfieldSignInThen')],
        invalid_code: [t('invalidCode'), t('checkTheCodeRillfieldGave')],
        code_expired: [t('codeExpired'), t('requestANewCodeFrom')],
        code_exhausted: [t('codeFullyUsed'), t('requestANewCodeFrom')],
        supabase_not_configured: [t('connectionUnavailable'), t('tryAgainLater')],
      };
      const [title, bodyMsg] = messages[code_err] ?? [
        t('couldNotRedeem'),
        t('tryAgainOrContactRillfield'),
      ];
      setError(bodyMsg);
      Alert.alert(title, bodyMsg);
      return;
    }

    // Membership now exists server-side — rehydrate orgs and land in ERP.
    await hydrateEnterpriseOrgs().catch(() => {});
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert(
      t('welcomeAboard'),
      data.organization?.name
        ? t('youJoined', { name: data.organization.name })
        : t('youJoinedYourOrganization'),
      [{ text: t('continue'), onPress: () => router.replace('/enterprise') }]
    );
  };

  return (
    <PageScaffold title={t('inviteCode')}>
      <View style={{ paddingHorizontal: 20, paddingTop: 24, gap: 16 }}>
        <View style={{ alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 20,
              backgroundColor: colors.primaryLight,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <TicketCheck size={30} color={colors.primary} />
          </View>
          <Text
            style={{
              fontFamily: 'Inter_700Bold',
              fontSize: 18,
              color: colors.text,
              textAlign: 'center',
            }}
          >
            {t('haveAnInviteCode')}
          </Text>
          <Text
            style={{
              fontFamily: 'Inter_400Regular',
              fontSize: 13,
              color: colors.textMute,
              textAlign: 'center',
              lineHeight: 19,
            }}
          >
            {t('enterTheKilCodeRillfield')}
          </Text>
        </View>

        <TextInput
          value={code}
          onChangeText={(t) => setCode(t.toUpperCase())}
          placeholder={t('kilXxxxxxxx')}
          placeholderTextColor={colors.textMute}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={12}
          style={{
            backgroundColor: isDark ? COLORS.ink[700] : COLORS.slate[100],
            borderRadius: 14,
            borderWidth: 1,
            borderColor: colors.border,
            paddingHorizontal: 18,
            paddingVertical: 16,
            fontFamily: 'Inter_700Bold',
            fontSize: 18,
            letterSpacing: 2,
            color: colors.text,
            textAlign: 'center',
          }}
        />

        {error ? (
          <Text
            style={{
              fontFamily: 'Inter_500Medium',
              fontSize: 12,
              color: COLORS.red[500],
              textAlign: 'center',
            }}
          >
            {error}
          </Text>
        ) : null}

        <TouchableOpacity
          onPress={redeem}
          disabled={busy || !code.trim()}
          style={{
            backgroundColor: colors.primary,
            borderRadius: 14,
            paddingVertical: 16,
            alignItems: 'center',
            opacity: busy || !code.trim() ? 0.6 : 1,
          }}
          accessibilityRole="button"
          accessibilityLabel={t('redeemInvite')}
        >
          {busy ? (
            <ActivityIndicator color={COLORS.bgDark} />
          ) : (
            <Text style={{ fontFamily: 'Inter_700Bold', fontSize: 15, color: COLORS.bgDark }}>
              {t('redeemInvite2')}
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.back()}
          style={{ alignItems: 'center', paddingVertical: 8 }}
        >
          <Text style={{ fontFamily: 'Inter_500Medium', fontSize: 13, color: colors.textMute }}>
            {t('goBack')}
          </Text>
        </TouchableOpacity>
      </View>
    </PageScaffold>
  );
}
