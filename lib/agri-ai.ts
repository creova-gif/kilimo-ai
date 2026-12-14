/**
 * KILIMO AI — Agriculture RAG Client
 *
 * Dedicated client for the `rag-chat` edge function: grounded, sourced
 * agriculture advice for the conversational Sankofa AI screens. Kept
 * separate from lib/ai.ts's general chat() so the retrieval strategy and
 * model behind agriculture Q&A can evolve independently, without touching
 * the already-verified openai-proxy paths (vision diagnosis, transcription,
 * general chat) other screens depend on.
 *
 * Falls back to lib/ai-demo.ts's honest demo mode when no backend is
 * configured — never fabricates a "grounded" answer locally.
 */

import { getSupabase, invokeAuthedFunction } from './supabase';
import { AIError, aiConfigured } from './ai';
import { demoChat } from './ai-demo';

const AGRI_FN = 'rag-chat';

export interface AgriSource {
  title: string;
  category: string;
}

export interface AgriAdvice {
  answer: string;
  sources: AgriSource[];
  hasKnowledge: boolean;
  requiresProfessionalConfirmation: boolean;
}

/** Parses the raw rag-chat response into a typed, defensively-normalized AgriAdvice. */
export function parseAgriAdvice(raw: any): AgriAdvice {
  return {
    answer: typeof raw?.response === 'string' ? raw.response : '',
    sources: Array.isArray(raw?.sources)
      ? raw.sources
          .filter((s: any) => s && typeof s.title === 'string')
          .map((s: any) => ({
            title: s.title,
            category: typeof s.category === 'string' ? s.category : '',
          }))
      : [],
    hasKnowledge: raw?.hasKnowledge === true,
    requiresProfessionalConfirmation: raw?.requiresProfessionalConfirmation === true,
  };
}

/** Grounded agriculture Q&A. Throws AIError('not_configured') when the backend isn't set up. */
export async function askAgriExpert(
  query: string,
  opts: { language?: 'sw' | 'en' } = {}
): Promise<AgriAdvice> {
  if (!aiConfigured() || !getSupabase())
    throw new AIError('AI backend not configured', 'not_configured');

  const { data, error } = await invokeAuthedFunction<any>(AGRI_FN, {
    body: { query, language: opts.language },
  });
  if (error) {
    if (error.status === 401 || error.message === 'not_authenticated') {
      throw new AIError(error.message ?? 'Not authenticated', 'unauthorized');
    }
    throw new AIError(error.message ?? 'Agriculture AI error', 'server');
  }
  if (data && (data as any).error) {
    if ((data as any).error === 'not_authenticated') {
      throw new AIError('not_authenticated', 'unauthorized');
    }
    throw new AIError(String((data as any).error), 'server');
  }

  return parseAgriAdvice(data);
}

/**
 * Renders an AgriAdvice into a single chat-bubble string: the answer, a
 * professional-confirmation warning when flagged, a short sources line,
 * then the no-knowledge note when retrieval found nothing. Pure function
 * so it's testable without mocking the network call.
 */
export function formatAgriReply(advice: AgriAdvice, language: 'sw' | 'en' = 'sw'): string {
  const parts: string[] = [];
  if (advice.answer) parts.push(advice.answer);

  if (advice.requiresProfessionalConfirmation) {
    parts.push(
      language === 'sw'
        ? '⚠️ Thibitisha na afisa ugani au mtaalamu wa kilimo kabla ya kutumia kemikali yoyote.'
        : '⚠️ Confirm with a local agronomist or extension officer before applying any chemical.'
    );
  }

  if (advice.sources.length > 0) {
    const titles = advice.sources.map((s) => s.title).join(', ');
    parts.push(language === 'sw' ? `Vyanzo: ${titles}` : `Sources: ${titles}`);
  } else if (!advice.hasKnowledge) {
    parts.push(
      language === 'sw'
        ? 'Kumbuka: hakuna maarifa ya ndani yaliyopatikana kwa swali hili.'
        : 'Note: no local verified knowledge matched this question.'
    );
  }

  return parts.join('\n\n');
}

/**
 * Single entry point for the chat screens: grounded advice when the
 * backend is configured, otherwise lib/ai-demo.ts's honestly-labeled demo
 * reply. Never silently returns a fake "grounded" answer.
 */
export async function askAgriExpertOrDemo(
  query: string,
  opts: { language?: 'sw' | 'en' } = {}
): Promise<string> {
  if (!aiConfigured()) return demoChat(query);
  const advice = await askAgriExpert(query, opts);
  return formatAgriReply(advice, opts.language ?? 'sw');
}
