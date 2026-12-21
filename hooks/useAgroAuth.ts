/**
 * RillField — RillBadge Auth Hook
 *
 * Handles:
 * - Supabase session check on app boot
 * - Biometric authentication (Face ID / fingerprint)
 * - Sign-in / sign-out flows
 * - RillBadge creation (first-time registration)
 * - State bridge to global Zustand store
 */

import { useEffect, useState, useCallback } from 'react';
import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';
import { useKilimoStore, AgroID } from '../store/useKilimoStore';
import { acceptMockOtp, mockAuthAllowed, mockOtpDebugMessage } from '../lib/auth/mockAuthPolicy';
import {
  cacheAccessToken,
  clearCachedAccessToken,
  getSupabase,
  invokeAuthedFunction,
} from '../lib/supabase';

const SESSION_KEY = 'kilimo_session_token';

// ─── Web-safe SecureStore wrapper (expo-secure-store not supported on web) ──
const SecureStore = {
  getItemAsync: async (key: string): Promise<string | null> => {
    if (Platform.OS === 'web') {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    }
    const ss = require('expo-secure-store');
    return ss.getItemAsync(key);
  },
  setItemAsync: async (key: string, value: string): Promise<void> => {
    if (Platform.OS === 'web') {
      try {
        localStorage.setItem(key, value);
      } catch {
        /* storage unavailable */
      }
      return;
    }
    const ss = require('expo-secure-store');
    return ss.setItemAsync(key, value);
  },
  deleteItemAsync: async (key: string): Promise<void> => {
    if (Platform.OS === 'web') {
      try {
        localStorage.removeItem(key);
      } catch {
        /* storage unavailable */
      }
      return;
    }
    const ss = require('expo-secure-store');
    return ss.deleteItemAsync(key);
  },
};

// Shared client — same singleton used by lib/ai.ts and lib/sms so OTP sessions
// propagate into functions.invoke Authorization headers.
const supabase = getSupabase();

// ─── Auth Hook ───────────────────────────────────────────────────────────────

export function useAgroAuth() {
  const { agroId, isAuthenticated, setAgroId, clearAgroId } = useKilimoStore();
  const [loading, setLoading] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);

  // ── Check biometric capability ───────────────────────────────────────────
  useEffect(() => {
    LocalAuthentication.hasHardwareAsync().then((has) => {
      if (has) {
        LocalAuthentication.isEnrolledAsync().then((enrolled) => {
          setBiometricAvailable(enrolled);
        });
      }
    });
  }, []);

  // ── Restore session on boot ──────────────────────────────────────────────
  useEffect(() => {
    async function restoreSession() {
      try {
        if (!supabase || isAuthenticated) return;

        // The persisted session carries a refresh token and survives
        // access-token expiry; the SecureStore copy is a Bearer fallback for
        // function invokes and dies ~1h after OTP verify.
        const {
          data: { session },
        } = await supabase.auth.getSession();
        let user = session?.user ?? null;

        if (!user) {
          // Legacy fallback for sessions cached before persistSession.
          const token = await SecureStore.getItemAsync(SESSION_KEY);
          if (!token) return;
          const { data } = await supabase.auth.getUser(token);
          user = data.user ?? null;
        }
        if (!user) return;

        // Keep the invoke fallback fresh alongside the live session.
        if (session?.access_token) await cacheAccessToken(session.access_token);

        const { data: profile } = await supabase
          .from('agro_profiles')
          .select('*')
          .eq('user_id', user.id)
          .maybeSingle();

        if (profile) {
          setAgroId(profile as AgroID);
        }
      } catch (err) {
        console.warn('[AgroID] Session restore failed:', err);
      }
    }

    restoreSession();
  }, []);

  // ── Biometric unlock ─────────────────────────────────────────────────────
  const authenticateWithBiometric = useCallback(async (): Promise<boolean> => {
    if (!biometricAvailable) return false;

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Confirm your RillBadge identity',
      fallbackLabel: 'Use PIN',
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
    });

    return result.success;
  }, [biometricAvailable]);

  // ── Phone OTP sign-in ────────────────────────────────────────────────────
  const signInWithPhone = useCallback(async (phone: string) => {
    setLoading(true);
    try {
      if (!supabase) {
        if (!mockAuthAllowed(__DEV__)) {
          throw new Error('Authentication is not configured');
        }
        if (__DEV__) console.info('[AgroAuth MOCK] Simulating phone OTP send for:', phone);
        await new Promise((r) => setTimeout(r, 1000));
        await SecureStore.setItemAsync('kilimo_phone', phone);
        const { Alert } = require('react-native');
        Alert.alert('RillField (Mock Auth)', mockOtpDebugMessage('phone'));
        return;
      }
      const { error } = await supabase.auth.signInWithOtp({
        phone,
        options: { channel: 'sms' },
      });
      if (error) throw error;
      await SecureStore.setItemAsync('kilimo_phone', phone);
    } catch (err: any) {
      throw new Error(err.message ?? 'Failed to send OTP', { cause: err });
    } finally {
      setLoading(false);
    }
  }, []);
  const signInWithEmail = useCallback(async (email: string) => {
    if (__DEV__) console.info('[AgroAuth] signInWithEmail starting for:', email);
    setLoading(true);
    try {
      if (!supabase) {
        if (!mockAuthAllowed(__DEV__)) {
          throw new Error('Authentication is not configured');
        }
        if (__DEV__) console.info('[AgroAuth MOCK] Simulating email OTP send for:', email);
        await new Promise((r) => setTimeout(r, 1000));
        await SecureStore.setItemAsync('kilimo_email', email);
        const { Alert } = require('react-native');
        Alert.alert('RillField (Mock Auth)', mockOtpDebugMessage('email'));
        return { success: true };
      }
      if (__DEV__) console.info('[AgroAuth] Calling Supabase signInWithOtp for email...');
      const { error } = await supabase.auth.signInWithOtp({
        email,
      });
      if (error) {
        console.error('[AgroAuth] Supabase signInWithOtp returned error:', error);
        throw error;
      }
      await SecureStore.setItemAsync('kilimo_email', email);
      return { success: true };
    } catch (err: any) {
      console.error('[AgroAuth] signInWithEmail exception caught:', err);
      throw new Error(err.message ?? 'Failed to send OTP to email', { cause: err });
    } finally {
      setLoading(false);
    }
  }, []);

  const verifyOtp = useCallback(
    async (contact: string, token: string) => {
      setLoading(true);
      const normalized = contact.trim().replace(/\s/g, '');
      const isEmail = normalized.includes('@');
      try {
        if (!supabase) {
          if (!mockAuthAllowed(__DEV__)) {
            throw new Error('Authentication is not configured');
          }
          if (__DEV__)
            console.info(
              '[AgroAuth MOCK] Simulating OTP verification for:',
              normalized,
              'token:',
              token
            );
          await new Promise((r) => setTimeout(r, 800));
          if (acceptMockOtp(token, __DEV__)) {
            await cacheAccessToken('mock-access-token');
            const mockUserId = 'mock-user-' + normalized.replace(/[^a-zA-Z0-9]/g, '');
            const currentAgroId = useKilimoStore.getState().agroId;
            if (currentAgroId && currentAgroId.id === mockUserId) {
              return {
                existingUser: true,
                user: { id: mockUserId, email: isEmail ? normalized : normalized + '@mock.com' },
              };
            }
            return {
              existingUser: false,
              user: { id: mockUserId, email: isEmail ? normalized : normalized + '@mock.com' },
            };
          } else {
            throw new Error('Invalid verification code');
          }
        }

        const verifyPayload: any = {
          token,
          type: isEmail ? 'email' : 'sms',
        };
        if (isEmail) {
          verifyPayload.email = normalized;
        } else {
          verifyPayload.phone = normalized;
        }

        const { data, error } = await supabase.auth.verifyOtp(verifyPayload);
        if (error) throw error;

        // Persist session token so invokeAuthedFunction can attach Bearer JWT
        // even if auth storage lags (shared client + SESSION_KEY fallback).
        await cacheAccessToken(data.session?.access_token);

        // Check if profile exists, to hydrate if it's an existing user.
        const { data: profile, error: profileError } = await supabase
          .from('agro_profiles')
          .select('*')
          .eq('user_id', data.user.id)
          .single();

        if (!profileError && profile) {
          setAgroId(profile as AgroID);
          return { existingUser: true, user: data.user };
        }
        return { existingUser: false, user: data.user };
      } catch (err: any) {
        throw new Error(err.message ?? 'Failed to verify OTP', { cause: err });
      } finally {
        setLoading(false);
      }
    },
    [setAgroId]
  );

  // ── Sign out ─────────────────────────────────────────────────────────────
  const signOut = useCallback(async () => {
    setLoading(true);
    try {
      await clearCachedAccessToken();
      if (supabase) await supabase.auth.signOut();
      clearAgroId();
    } catch (err) {
      console.warn('[AgroID] Sign out error:', err);
    } finally {
      setLoading(false);
    }
  }, [clearAgroId]);

  // ── Delete account ─────────────────────────────────────────────────────────
  // Permanently removes the user's auth identity and all their data via the
  // `delete-account` edge function (service role + cascade), then clears the
  // local session. Required by App Store 5.1.1(v) / Google Play data deletion.
  const deleteAccount = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    setLoading(true);
    try {
      if (supabase) {
        const { data, error } = await invokeAuthedFunction<{ error?: string }>('delete-account', {
          body: {},
        });
        if (error) {
          if (error.status === 401 || error.message === 'not_authenticated') {
            return { ok: false, error: 'not_authenticated' };
          }
          return { ok: false, error: error.message ?? 'delete_failed' };
        }
        if (data?.error) return { ok: false, error: String(data.error) };
      }
      // Clear local session regardless (also covers offline/mock mode).
      await clearCachedAccessToken();
      if (supabase) {
        try {
          await supabase.auth.signOut();
        } catch {
          /* session already gone after deletion */
        }
      }
      clearAgroId();
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message ?? 'delete_failed' };
    } finally {
      setLoading(false);
    }
  }, [clearAgroId]);

  return {
    agroId,
    isAuthenticated,
    loading,
    biometricAvailable,
    signInWithPhone,
    signInWithEmail,
    verifyOtp,
    signOut,
    deleteAccount,
    authenticateWithBiometric,
  };
}
