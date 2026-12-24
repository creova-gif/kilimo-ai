/**
 * RillField — AI Client
 *
 * All model calls go through the Supabase `openai-proxy` edge function so that
 * the provider API key NEVER ships inside the mobile bundle. The proxy is
 * JWT-verified (see supabase/config.toml), enforces the AgroNudge system
 * prompt server-side, and owns the crop-vision prompt. Clients cannot
 * replace that prompt or select a model outside the server allowlist.
 *
 * Falls back to demo mode (see callers + lib/ai-demo.ts) when no Supabase
 * backend is configured — `aiConfigured()` reflects backend availability,
 * not the presence of any client-side secret.
 *
 * SECURITY: do not reintroduce EXPO_PUBLIC_GEMINI_API_KEY /
 * EXPO_PUBLIC_OPENAI_API_KEY here — EXPO_PUBLIC_* vars are inlined into the
 * shipped JS bundle and are trivially extractable from the APK.
 */

import { FunctionsFetchError, FunctionsRelayError } from '@supabase/supabase-js';
import { getSupabase, invokeAuthedFunction } from './supabase';
import { MEDIA_UPLOAD_TIMEOUT_MS } from './net';

const AI_FN = 'openai-proxy';

export class AIError extends Error {
  constructor(
    message: string,
    public kind: 'not_configured' | 'unauthorized' | 'network' | 'server' | 'validation'
  ) {
    super(message);
  }
}

export function aiConfigured(): boolean {
  return !!getSupabase();
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

function isUnauthorizedInvokeError(error: any): boolean {
  if (!error) return false;
  if (error.status === 401) return true;
  if (error.message === 'not_authenticated') return true;
  if (error?.context?.status === 401) return true;
  return false;
}

/** Invoke the AI proxy edge function with an action discriminator. */
async function invokeAI<T = any>(body: Record<string, unknown>, timeoutMs?: number): Promise<T> {
  if (!getSupabase()) throw new AIError('AI backend not configured', 'not_configured');
  // Always attach the caller's JWT. The edge gate uses auth.getUser() and
  // rejects anon-key-only invokes with 401.
  const { data, error } = await invokeAuthedFunction<T>(AI_FN, { body, timeoutMs });
  if (error) {
    if (isUnauthorizedInvokeError(error)) {
      throw new AIError(error.message ?? 'Not authenticated', 'unauthorized');
    }
    // FunctionsClient.invoke() (@supabase/functions-js) never rejects for a
    // connectivity failure — its own internals catch the fetch() rejection,
    // wrap it as FunctionsFetchError, and *return* it here as `error`, same
    // as a relay-level failure (FunctionsRelayError) or a valid non-2xx
    // response (FunctionsHttpError). A try/catch around the invoke() call
    // above cannot distinguish these; only the error's class can. Callers
    // (e.g. scan.tsx) branch on kind === 'network' to offer offline
    // queueing — that branch was previously unreachable because every
    // failure here, including genuine connectivity loss, surfaced as
    // 'server'.
    if (error instanceof FunctionsFetchError || error instanceof FunctionsRelayError) {
      throw new AIError(error.message ?? 'Network error', 'network');
    }
    throw new AIError(error.message ?? 'AI proxy error', 'server');
  }
  if (data && typeof data === 'object' && 'error' in data && data.error) {
    const errMsg = String(data.error);
    if (errMsg === 'not_authenticated') {
      throw new AIError(errMsg, 'unauthorized');
    }
    throw new AIError(errMsg, 'server');
  }
  return data as T;
}

/** T201 — AgroNudge text chat. Routed through the server-side proxy. */
export async function chat(messages: ChatMessage[]): Promise<string> {
  if (!aiConfigured()) throw new AIError('AI backend not configured', 'not_configured');
  // The proxy strips client system messages and enforces the AgroNudge prompt.
  const { content } = await invokeAI<{ content: string }>({ action: 'chat', messages });
  return content ?? '';
}

export type Severity = 'low' | 'medium' | 'high' | 'critical';
export type Confidence = 'low' | 'medium' | 'high';
export type ImgQuality = 'good' | 'poor' | 'unusable';

export interface VisionQualityGate {
  decision: 'allow' | 'escalate' | 'block';
  reasons: string[];
}

export interface AITraceMetadata {
  traceId: string;
  action: string;
  capabilityId: string;
  toolAccess: string;
  createdAt?: string;
  runtimeVersion?: string;
  riskClass?: string;
  model?: string;
  promptVersion?: string;
  policyVersion?: string;
  outputSchemaVersion?: string;
  requiresHumanEscalation?: boolean;
}

export interface VisionDiagnosis {
  crop?: string;
  disease?: string;
  severity?: Severity;
  confidence?: Confidence;
  imageQuality?: ImgQuality;
  consultExpert?: boolean;
  actions?: string[];
  qualityGate?: VisionQualityGate;
  aiTrace?: AITraceMetadata;
  raw: string;
}

interface VisionProxyResponse {
  content?: string;
  diagnosis?: Partial<VisionDiagnosis>;
  qualityGate?: VisionQualityGate;
  aiTrace?: AITraceMetadata;
}

export function normalizeSeverity(input: unknown): Severity | undefined {
  if (typeof input !== 'string') return undefined;
  const v = input.trim().toLowerCase();
  if (!v) return undefined;
  if (/(crit|hatari kubwa|dharura|severe|urgent)/.test(v)) return 'critical';
  if (/(high|kubwa|kali)/.test(v)) return 'high';
  if (/(med|wastani|kadiri|moderate)/.test(v)) return 'medium';
  if (/(low|ndogo|hafifu|mild|minor)/.test(v)) return 'low';
  return undefined;
}

export async function diagnoseCropPhoto(
  imageBase64: string,
  opts: { mimeType?: string; cropHint?: string; regionHint?: string } = {}
): Promise<VisionDiagnosis> {
  if (!aiConfigured()) throw new AIError('AI backend not configured', 'not_configured');

  const mimeType = opts.mimeType ?? 'image/jpeg';

  try {
    const response = await invokeAI<VisionProxyResponse>(
      {
        action: 'vision',
        imageBase64,
        mimeType,
        cropHint: opts.cropHint,
        regionHint: opts.regionHint,
      },
      MEDIA_UPLOAD_TIMEOUT_MS
    );
    const content = response.content ?? '';

    let parsed: Partial<VisionDiagnosis> = response.diagnosis ?? {};
    if (!response.diagnosis) {
      try {
        const cleaned = content.replace(/```json\s*|\s*```/g, '').trim();
        const first = cleaned.indexOf('{');
        const last = cleaned.lastIndexOf('}');
        if (first >= 0 && last > first) parsed = JSON.parse(cleaned.slice(first, last + 1));
      } catch {
        // Legacy response fallback: leave parsed empty; raw is always returned.
      }
    }

    const severity = normalizeSeverity(parsed.severity);
    const rawConf = typeof parsed.confidence === 'string' ? parsed.confidence.toLowerCase() : '';
    const confidence: Confidence | undefined =
      rawConf === 'high'
        ? 'high'
        : rawConf === 'medium'
          ? 'medium'
          : rawConf === 'low'
            ? 'low'
            : undefined;

    const rawQuality =
      typeof parsed.imageQuality === 'string' ? parsed.imageQuality.toLowerCase() : '';
    const imageQuality: ImgQuality | undefined =
      rawQuality === 'good'
        ? 'good'
        : rawQuality === 'poor'
          ? 'poor'
          : rawQuality === 'unusable'
            ? 'unusable'
            : undefined;

    const consultExpert: boolean =
      typeof parsed.consultExpert === 'boolean'
        ? parsed.consultExpert
        : severity === 'critical' || severity === 'high' || confidence === 'low';

    return {
      ...parsed,
      severity,
      confidence,
      imageQuality,
      consultExpert,
      qualityGate: response.qualityGate,
      aiTrace: response.aiTrace,
      raw: content,
    };
  } catch (err: any) {
    // Preserve the original kind (e.g. 'network' from invokeAI) instead of
    // flattening every failure to 'server'.
    if (err instanceof AIError) throw err;
    throw new AIError(err?.message ?? 'Vision Error', 'server');
  }
}

/** Voice transcription, routed server-side through the proxy (Whisper). */
export async function transcribeAudio(
  audioBase64: string,
  opts: { mimeType?: string; language?: string } = {}
): Promise<string> {
  if (!aiConfigured()) throw new AIError('AI backend not configured', 'not_configured');
  const { text } = await invokeAI<{ text: string }>(
    {
      action: 'transcribe',
      audioBase64,
      mimeType: opts.mimeType ?? 'audio/m4a',
      language: opts.language ?? 'sw',
    },
    MEDIA_UPLOAD_TIMEOUT_MS
  );
  return text ?? '';
}
