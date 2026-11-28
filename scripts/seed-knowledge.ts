import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(__dirname, '../.env') });

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '';
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const openaiKey = process.env.EXPO_PUBLIC_OPENAI_API_KEY || process.env.OPENAI_API_KEY || '';

export const KNOWLEDGE_ITEMS = [
  {
    title: 'Ugonjwa wa Michirizi ya Kahawia (CBSD)',
    content:
      "Ugonjwa wa michirizi ya kahawia kwenye mihogo (Cassava Brown Streak Disease) unasababishwa na virusi vinavyoenezwa na inzi weupe. Dalili zake ni michirizi ya njano kwenye majani, na kuoza kwa mizizi ya muhogo (necrosis). Dawa hakuna, lakini unaweza kuzuia kwa kutumia mbegu safi zinazostahimili na kung'oa mimea iliyoathirika mapema.",
    category: 'disease',
    tags: ['cassava', 'cbsd', 'disease', 'muhogo'],
  },
  {
    title: 'Upandaji wa Mahindi (Maize Planting)',
    content:
      'Panda mahindi mwanzoni mwa msimu wa mvua. Tumia nafasi ya sentimita 75 kati ya mistari na sentimita 30 kati ya mashina. Tumia mbolea ya DAP wakati wa kupanda (kifuniko kimoja cha soda kwa kila shimo) na Urea wiki 3-4 baada ya kuota. Palilia shamba lako mapema ili kuepuka ushindani wa magugu.',
    category: 'farming_guide',
    tags: ['maize', 'mahindi', 'planting', 'guide'],
  },
  {
    title: 'Kudhibiti Viwavi Jeshi (Fall Armyworm)',
    content:
      'Viwavi jeshi ni tishio kubwa kwa mahindi. Dalili ni matundu kwenye majani na kinyesi kwenye moyo wa mmea. Dhibiti mapema kwa kutumia dawa za wadudu zenye Emamectin benzoate au Spinetoram. Nyunyiza dawa wakati wa asubuhi sana au jioni viwavi wanapokuwa nje ya kujificha.',
    category: 'pest',
    tags: ['maize', 'mahindi', 'pest', 'armyworm'],
  },
  {
    title: 'Soko la Mahindi (Maize Market Insights)',
    content:
      'Bei ya mahindi ina mwelekeo wa kupanda kati ya mwezi Novemba hadi Februari kutokana na uhaba wa chakula. Wakulima wanashauriwa kuhifadhi mahindi vizuri baada ya kuvuna kwa kutumia mifuko inayoondoa hewa (hermetic bags) ili kusubiri bei nzuri ya soko.',
    category: 'market',
    tags: ['market', 'maize', 'mahindi', 'price'],
  },
  {
    title: 'Ugonjwa wa Matunda ya Kahawa (Coffee Berry Disease - CBD)',
    content:
      'Ugonjwa wa CBD (Colletotrichum kahawae) hushambulia matunda machanga ya kahawa (green berries) na kusababisha madoa meusi yaliyozama, matunda kukauka na kuanguka. Dhibiti kwa kupogoa miti ili hewa na jua vipenye, na kunyunyiza dawa za kuzuia ukungu (kama Copper hydroxide au azoxystrobin) mwanzoni mwa mvua kabla ya maua kutunga.',
    category: 'coffee_disease',
    tags: ['coffee', 'kahawa', 'cbd', 'disease', 'kenya', 'tanzania'],
  },
  {
    title: 'Aina za Kahawa Afrika Mashariki (SL28, SL34, Ruiru 11, Batian)',
    content:
      'Aina za SL28 na SL34 hutoa kahawa ya kiwango cha juu (premium cup quality) lakini hushambuliwa na CBD na kutu ya majani (leaf rust). Aina ya Ruiru 11 na Batian hustahimili CBD na Leaf Rust, na zinapendekezwa kwa wakulima wanaotaka kupunguza gharama za dawa za ukungu.',
    category: 'coffee_varieties',
    tags: ['coffee', 'varieties', 'sl28', 'sl34', 'ruiru11', 'batian'],
  },
  {
    title: 'Viwango vya Upimaji na Ubora wa Kahawa (Coffee Cherry Grading)',
    content:
      'Wakati wa mavuno kiwandani au wet mill: Matunda mekundu yaliyoiva vizuri hupimwa kama Grade 1 (Ripe Cherry). Matunda yasiyoiva (green), yaliyopitiliza kuiva (overripe) au yaliyokaushwa mtini hutengwa kama Buni au Mbuni ili kulinda ubora wa kahawa ya Grade AA na AB.',
    category: 'coffee_quality',
    tags: ['coffee', 'grading', 'cherry', 'quality', 'intake', 'coop'],
  },
  {
    title: 'Usimamizi wa Umwagiliaji wa Matone (Drip Irrigation Scheduling)',
    content:
      'Umwagiliaji wa matone huokoa hadi 60% ya maji ikilinganishwa na mifereji ya wazi. Kwa mazao ya mboga kama nyanya na vitunguu, mwagilia asubuhi na mapema kabla jua halijawa kali. Pima unyevu wa udongo kwa kina cha sentimita 15 kabla ya kuanzisha pampu ili kuzuia mizizi kuoza kutokana na maji kupita kiasi.',
    category: 'irrigation',
    tags: ['irrigation', 'drip', 'water', 'taha', 'horticulture'],
  },
  {
    title: 'Udhibiti wa Tindikali Kwenye Udongo (Soil pH & Liming)',
    content:
      'Udongo wenye pH chini ya 5.5 huzuia mmea kufyonza virutubisho muhimu kama fosiforasi (P). Ili kupunguza ukali wa tindikali, tumia chokaa ya kilimo (Agricultural Lime au Dolomite) kwa kiwango cha tani 1 hadi 2 kwa hekta, miezi miwili kabla ya msimu wa upandaji.',
    category: 'soil_health',
    tags: ['soil', 'ph', 'lime', 'fertilizer', 'udongo'],
  },
];

export async function generateEmbedding(text: string, key = openaiKey): Promise<number[]> {
  if (!key) {
    throw new Error('OPENAI_API_KEY is not configured');
  }

  const res = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      input: text,
      model: 'text-embedding-3-small',
    }),
  });
  if (!res.ok) throw new Error(`OpenAI error: ${await res.text()}`);
  const data = await res.json();
  return data.data[0].embedding;
}

export async function seed(dryRun = false) {
  console.log(`Starting knowledge base seeding (dryRun: ${dryRun})...`);

  if (dryRun) {
    for (const item of KNOWLEDGE_ITEMS) {
      console.log(`[DRY-RUN] Validated item: ${item.title} (${item.category})`);
    }
    return { seededCount: KNOWLEDGE_ITEMS.length, totalItems: KNOWLEDGE_ITEMS.length, dryRun: true };
  }

  if (!supabaseUrl || !supabaseKey) {
    console.warn('⚠️ Supabase credentials missing; running in validation dry-run mode.');
    return { seededCount: 0, totalItems: KNOWLEDGE_ITEMS.length, dryRun: true };
  }

  const supabase = createClient(supabaseUrl, supabaseKey);
  let seededCount = 0;

  for (const item of KNOWLEDGE_ITEMS) {
    try {
      if (dryRun || !openaiKey) {
        console.log(`[DRY-RUN] Validated item: ${item.title} (${item.category})`);
        seededCount++;
        continue;
      }

      const embedding = await generateEmbedding(item.title + '\n' + item.content, openaiKey);

      const { error } = await supabase.from('knowledge_base').insert({
        title: item.title,
        content: item.content,
        embedding: embedding,
        metadata: {
          category: item.category,
          tags: item.tags,
          source: 'Kilimo AI Agronomic Manual',
        },
      });

      if (error) {
        console.error(`Error inserting ${item.title}:`, error);
      } else {
        console.log(`✅ Seeded: ${item.title}`);
        seededCount++;
      }
    } catch (err: any) {
      console.error(`Failed to process ${item.title}:`, err?.message || err);
    }
  }

  console.log(`Finished seeding! (${seededCount}/${KNOWLEDGE_ITEMS.length} processed)`);
  return { seededCount, totalItems: KNOWLEDGE_ITEMS.length, dryRun };
}

if (require.main === module) {
  seed();
}
