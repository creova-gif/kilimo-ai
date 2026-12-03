// KILIMO AI — RAG chat.
//
// The caller is taken from their JWT only. A `userId` field in the body is
// ignored, including when it is the only identity the client sends. The
// service role is used to read shared knowledge and the caller's own
// farmer_profiles row; it is never pointed at a client-supplied user id.
//
// JWT verification is on (config.toml). Daily spend is claimed via
// claim_ai_call before any OpenAI request.

// @ts-nocheck — Deno runtime.
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import OpenAI from 'https://esm.sh/openai@4.0.0';
import { corsHeadersFor } from '../_shared/cors.ts';
import { AI_DAILY_LIMITS } from '../_shared/aiPolicy.ts';
import { adminClient, userFromRequest } from '../_shared/user.ts';

const MAX_QUERY_CHARS = 2000;
const EMBED_MODEL = 'text-embedding-3-small'; // 1536-dim — must match knowledge_base.embedding's dimension

// Chemical-application questions get an explicit human-confirmation flag —
// this endpoint must never present a specific pesticide/fertilizer rate as
// the final word.
const CHEMICAL_TERMS = /\b(pesticide|herbicide|fungicide|fertili[sz]er|insecticide|spray|dawa|mbolea|kemikali|dozi|dosage|rate)\b/i;

function json(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeadersFor(req), 'Content-Type': 'application/json' },
  });
}

function getOpenAI() {
  const apiKey = Deno.env.get('OPENAI_API_KEY');
  if (!apiKey) return null;
  return new OpenAI({ apiKey });
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeadersFor(req) });
  if (req.method !== 'POST') return json(req, { error: 'method_not_allowed' }, 405);

  try {
    const user = await userFromRequest(req);
    const userId = user?.id;
    if (!userId) return json(req, { error: 'not_authenticated' }, 401);

    const body = await req.json().catch(() => null);
    const openai = getOpenAI();
    if (!openai) return json(req, { error: 'openai_not_configured' }, 503);

    // Maintenance action: embeds any knowledge_base row with a NULL
    // embedding (self-healing for future inserts; run once after a
    // migration that adds/edits rows, since no OpenAI key is available
    // client-side to do this from the app itself).
    if (body?.action === 'reembed_missing') {
      const supabase = adminClient();
      if (!supabase) return json(req, { error: 'budget_unavailable' }, 503);
      const { data: rows, error } = await supabase
        .from('knowledge_base')
        .select('id, content')
        .is('embedding', null)
        .limit(50);
      if (error) return json(req, { error: 'reembed_failed' }, 500);

      let embedded = 0;
      for (const row of rows ?? []) {
        try {
          const res = await openai.embeddings.create({ model: EMBED_MODEL, input: row.content });
          const { error: updateError } = await supabase
            .from('knowledge_base')
            .update({ embedding: res.data[0].embedding })
            .eq('id', row.id);
          if (!updateError) embedded += 1;
        } catch (e) {
          console.warn('[rag-chat] reembed row failed', row.id, e);
        }
      }
      return json(req, { embedded, remaining: Math.max(0, (rows?.length ?? 0) - embedded) });
    }

    const query = typeof body?.query === 'string' ? body.query.trim() : '';
    if (!query) return json(req, { error: 'query_required' }, 400);
    if (query.length > MAX_QUERY_CHARS) return json(req, { error: 'query_too_long' }, 400);

    const supabase = adminClient();
    if (!supabase) return json(req, { error: 'budget_unavailable' }, 503);

    const { data: claimed, error: claimErr } = await supabase.rpc('claim_ai_call', {
      p_user_id: userId,
      p_action: 'rag',
      p_max: AI_DAILY_LIMITS.rag,
    });
    if (claimErr) {
      console.error('[rag-chat] budget', claimErr.message);
      return json(req, { error: 'budget_unavailable' }, 503);
    }
    if (claimed !== true) return json(req, { error: 'budget_exceeded' }, 429);

    const { data: userContext } = await supabase
      .from('farmer_profiles')
      .select('region, farm_size_acres, primary_crops')
      .eq('user_id', userId)
      .maybeSingle();

    let ragKnowledge: any[] = [];
    try {
      const embeddingResponse = await openai.embeddings.create({
        model: EMBED_MODEL,
        input: query,
      });
      const queryEmbedding = embeddingResponse.data[0].embedding;
      const farmerRegion = typeof userContext?.region === 'string' ? userContext.region : null;
      const farmerCrop = Array.isArray(userContext?.primary_crops) && userContext.primary_crops.length
        ? String(userContext.primary_crops[0])
        : null;
      const { data } = await supabase.rpc('match_knowledge', {
        query_embedding: queryEmbedding,
        match_threshold: 0.7,
        match_count: 3,
        match_region: farmerRegion,
        match_crop: farmerCrop,
      });
      ragKnowledge = data ?? [];
    } catch (e) {
      console.warn('Vector retrieval unavailable; using keyword fallback.', e);
    }

    if (!ragKnowledge.length) {
      const keywords = String(query)
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w: string) => w.length > 3)
        .slice(0, 5);
      if (keywords.length) {
        const orFilter = keywords
          .map((k: string) => `content.ilike.%${k}%,title.ilike.%${k}%`)
          .join(',');
        const { data } = await supabase
          .from('knowledge_base')
          .select('title, content, category, region, crop, validation_status')
          .or(orFilter)
          .limit(3);
        ragKnowledge = data ?? [];
      }
    }

    const knowledgeContext =
      ragKnowledge
        .map((k: any) => {
          const tag = k.validation_status === 'validated' ? 'VALIDATED'
            : k.validation_status === 'expert_reviewed' ? 'EXPERT-REVIEWED'
            : 'UNVERIFIED';
          const scope = [k.region, k.crop].filter(Boolean).join(' · ');
          return `[${tag}${scope ? ` · ${scope}` : ''}] ${k.content}`;
        })
        .join('\n\n') || 'No specific local knowledge found.';

    const systemPrompt = `
      You are Sankofa AI, a professional agronomist for East African farmers.
      You MUST base your advice on the provided Local Knowledge. Do not hallucinate treatments.

      User Profile:
      - Location: ${userContext?.region || 'Unknown'}
      - Active Crops: ${userContext?.primary_crops?.join(', ') || 'None'}

      Local Knowledge (tagged by validation status — treat UNVERIFIED as indicative, not confirmed):
      ${knowledgeContext}

      Respond in Swahili or English based on the user's language. Keep it concise, professional, and actionable.
    `;

    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: query },
      ],
      temperature: 0.2,
    });

    return json(req, {
      response: completion.choices[0].message.content,
      // Real provenance: exactly what was retrieved and fed to the model —
      // never model-self-reported citations, which could be fabricated.
      sources: ragKnowledge.map((k: any) => ({
        title: k.title,
        category: k.category,
        region: k.region ?? null,
        crop: k.crop ?? null,
        validationStatus: k.validation_status ?? 'unverified',
      })),
      hasKnowledge: ragKnowledge.length > 0,
      requiresProfessionalConfirmation: CHEMICAL_TERMS.test(query),
    });
  } catch (error) {
    console.error('[rag-chat]', error);
    return json(req, { error: 'internal_error' }, 500);
  }
});
