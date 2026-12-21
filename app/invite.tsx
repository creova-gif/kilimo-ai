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
import { useKilimoStore } from '../store/useKilimoStore';
import { invokeAuthedFunction } from '../lib/supabase';
import { hydrateEnterpriseOrgs } from '../lib/enterprise/orgHydration';

export default function InviteScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const language = useKilimoStore((s) => s.language);
  const sw = language === 'sw';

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
        not_authenticated: [
          sw ? 'Ingia kwanza kwenye akaunti yako' : 'Sign in to your account first',
          sw
            ? 'Fungua RillField, ingia, kisha rudi hapa kukamilisha msimbo.'
            : 'Open RillField, sign in, then return here to redeem your code.',
        ],
        invalid_code: [
          sw ? 'Msimbo si sahihi' : 'Invalid code',
          sw
            ? 'Angalia msimbo uliopewa na RillField kisha jaribu tena.'
            : 'Check the code RillField gave you and try again.',
        ],
        code_expired: [
          sw ? 'Msimbo umeisha muda' : 'Code expired',
          sw ? 'Omba msimbo mpya kutoka kwa RillField.' : 'Request a new code from RillField.',
        ],
        code_exhausted: [
          sw ? 'Msimbo umetumika vyote' : 'Code fully used',
          sw ? 'Omba msimbo mpya kutoka kwa RillField.' : 'Request a new code from RillField.',
        ],
        supabase_not_configured: [
          sw ? 'Muunganisho haupo' : 'Connection unavailable',
          sw ? 'Jaribu tena baadaye.' : 'Try again later.',
        ],
      };
      const [title, bodyMsg] = messages[code_err] ?? [
        sw ? 'Imeshindwa kukamilika' : 'Could not redeem',
        sw ? 'Jaribu tena au wasiliana na RillField.' : 'Try again or contact RillField.',
      ];
      setError(bodyMsg);
      Alert.alert(title, bodyMsg);
      return;
    }

    // Membership now exists server-side — rehydrate orgs and land in ERP.
    await hydrateEnterpriseOrgs().catch(() => {});
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert(
      sw ? 'Umejiunga!' : 'Welcome aboard!',
      data.organization?.name
        ? sw
          ? `Umeunganishwa na ${data.organization.name}.`
          : `You joined ${data.organization.name}.`
        : sw
          ? 'Umeunganishwa na shirika lako.'
          : 'You joined your organization.',
      [{ text: sw ? 'Endelea' : 'Continue', onPress: () => router.replace('/enterprise') }]
    );
  };

  return (
    <PageScaffold title={sw ? 'Msimbo wa Mwaliko' : 'Invite Code'}>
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
            {sw ? 'Ulizo na msimbo wa mwaliko?' : 'Have an invite code?'}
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
            {sw
              ? 'Weka msimbo wa KIL- uliokupatia RillField ili ujiunge na shirika lako la FarmMantle.'
              : 'Enter the KIL- code RillField gave you to join your FarmMantle organization.'}
          </Text>
        </View>

        <TextInput
          value={code}
          onChangeText={(t) => setCode(t.toUpperCase())}
          placeholder={sw ? 'KIL-XXXXXXXX' : 'KIL-XXXXXXXX'}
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
          accessibilityLabel={sw ? 'Kamilisha mwaliko' : 'Redeem invite'}
        >
          {busy ? (
            <ActivityIndicator color={COLORS.bgDark} />
          ) : (
            <Text style={{ fontFamily: 'Inter_700Bold', fontSize: 15, color: COLORS.bgDark }}>
              {sw ? 'Kamilisha Mwaliko' : 'Redeem Invite'}
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.back()}
          style={{ alignItems: 'center', paddingVertical: 8 }}
        >
          <Text style={{ fontFamily: 'Inter_500Medium', fontSize: 13, color: colors.textMute }}>
            {sw ? 'Rudi nyuma' : 'Go back'}
          </Text>
        </TouchableOpacity>
      </View>
    </PageScaffold>
  );
}
