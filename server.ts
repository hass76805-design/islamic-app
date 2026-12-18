import 'dotenv/config';
import express, {type Request, type Response} from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI, ThinkingLevel} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/wav',
  'audio/aac',
]);

function normalizeMimeType(rawMime: unknown): string | null {
  if (typeof rawMime !== 'string') return null;
  const base = rawMime.split(';')[0].trim().toLowerCase();
  if (ALLOWED_AUDIO_MIME_TYPES.has(base)) {
    return base;
  }
  return null;
}

let cachedAi: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAi;
}

let cachedTtsAi: GoogleGenAI | null = null;
function getTtsGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!cachedTtsAi) {
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedTtsAi;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isDev = process.env.NODE_ENV === 'development';

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  app.use(express.json({limit: '15mb'}));

  app.post('/api/transcribe-quran', async (req: Request, res: Response) => {
    try {
      const body = req.body as {audioBase64?: unknown; mimeType?: unknown} | null;
      const audioBase64 = body?.audioBase64;
      const mimeType = normalizeMimeType(body?.mimeType);

      if (
        typeof audioBase64 !== 'string' ||
        audioBase64.length < 32 ||
        audioBase64.length > 12 * 1024 * 1024 ||
        !mimeType
      ) {
        res.status(400).json({
          ok: false,
          reason: 'invalid_audio_payload',
          text: '',
        });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.json({
          ok: false,
          reason: 'no_api_key',
          text: '',
        });
        return;
      }

      const audioPart = {
        inlineData: {
          mimeType,
          data: audioBase64,
        },
      };

      const transcribeSystemInstruction =
        'أنت محرك نسخ صوتي فوري (Speech-to-Text) مخصص لتلاوة القرآن الكريم باللغة العربية الفصحى فقط.\n' +
        'مهمتك الوحيدة: اكتب حرفياً الكلمات العربية التي سُمعت فعلياً في هذا المقطع الصوتي القصير فقط.\n' +
        'قواعد صارمة جداً:\n' +
        '1) اكتب بالعربية فقط بدون تشكيل وبدون أرقام وبدون أي رموز أو علامات ترقيم أو شرح.\n' +
        '2) حافظ على كتابة الهمزات والحروف والمدود بدقة تامة كما نُطقت فعلياً (أ، إ، آ، ء، ؤ، ئ، ا، س/ص، ت/ط، د/ض، ذ/ظ، ث/س، ق/ك، ح/ه، أو حذف حرف مد) ولا تصحح خطأ القارئ في الهمزة أو التجويد أبداً.\n' +
        '3) ممنوع منعاً باتاً إكمال الآية أو تخمين كلمات لم تُنطق في هذا المقطع (مثلاً إذا قال القارئ «الحمد لله» وسكت، اكتب «الحمد لله» فقط ولا تكتب «رب العالمين»).\n' +
        '4) إذا كان المقطع صمتاً أو تنفساً أو ضوضاء بدون كلام عربي واضح، أرجع نصاً فارغاً تماماً.';

      const withTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T> =>
        new Promise<T>((resolve, reject) => {
          const timer = setTimeout(
            () => reject(new Error('Transcription model timeout')),
            ms,
          );
          promise.then(
            (val) => {
              clearTimeout(timer);
              resolve(val);
            },
            (err) => {
              clearTimeout(timer);
              reject(err);
            },
          );
        });

      const client = ai;
      const candidateConfigs: Array<() => ReturnType<typeof client.models.generateContent>> = [
        () =>
          client.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: {
              parts: [
                audioPart,
                {
                  text: 'انسخ الكلمات العربية المنطوقة فعلياً في هذا المقطع فقط مع مراعاة الهمزات كما سُمعت دون إكمال الآية، أو اترك الرد فارغاً للصمت.',
                },
              ],
            },
            config: {
              systemInstruction: transcribeSystemInstruction,
              temperature: 0,
            },
          }),
        () =>
          client.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: {
              parts: [
                audioPart,
                {
                  text: 'انسخ الكلمات العربية المنطوقة فعلياً في هذا المقطع فقط مع مراعاة الهمزات كما سُمعت دون إكمال الآية، أو اترك الرد فارغاً للصمت.',
                },
              ],
            },
            config: {
              systemInstruction: transcribeSystemInstruction,
              thinkingConfig: {thinkingLevel: ThinkingLevel.LOW},
              temperature: 0,
            },
          }),
        () =>
          client.models.generateContent({
            model: 'gemini-3.5-transcribe',
            contents: {
              parts: [
                audioPart,
                {
                  text: 'هذا تسجيل لتلاوة القرآن الكريم باللغة العربية الفصحى فقط. انسخ الكلمات العربية المنطوقة فعلياً بالحروف العربية مع الهمزات كما سُمعت بالضبط دون إكمال بقية الآية ودون تشكيل، أو أرجع نصاً فارغاً إذا كان صمتاً.',
                },
              ],
            },
            config: {
              temperature: 0,
            },
          }),
      ];

      let responseText: string | undefined;
      let lastErr: unknown = null;
      for (const invoke of candidateConfigs) {
        try {
          const resp = await withTimeout(invoke(), 3800);
          responseText = resp.text ?? '';
          break;
        } catch (err) {
          lastErr = err;
        }
      }

      if (responseText === undefined) {
        throw lastErr instanceof Error ? lastErr : new Error('All transcription models unavailable');
      }

      const rawText = responseText.trim();
      // Strip Arabic diacritics/tashkeel/dagger-alif BEFORE stripping non-letters so words never split on harakat
      const noTashkeel = rawText
        .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
        .replace(/ٱ/g, 'ا');
      const cleanedText = noTashkeel
        .replace(/[^\u0621-\u064A\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const filteredText =
        /^(صمت|لا يوجد|غير واضح|فارغ|لم افهم|لم أفهم|ضوضاء|تنفس|لا شيء|لا كلام)/.test(
          cleanedText,
        )
          ? ''
          : cleanedText;

      res.json({
        ok: true,
        text: filteredText,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Transcription request failed';
      res.status(502).json({
        ok: false,
        reason: 'upstream_error',
        error: message,
        text: '',
      });
    }
  });

  app.post('/api/rafiqi-tts', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        text?: unknown;
        sheikhId?: unknown;
        sheikhName?: unknown;
      } | null;
      const rawText = typeof body?.text === 'string' ? body.text.trim() : '';
      const sheikhId = typeof body?.sheikhId === 'string' ? body.sheikhId.trim() : '';
      const sheikhName = typeof body?.sheikhName === 'string' ? body.sheikhName.trim() : '';

      if (!rawText || rawText.length > 2400) {
        res.status(400).json({
          ok: false,
          reason: 'invalid_text',
        });
        return;
      }

      const ai = getTtsGeminiClient();
      if (!ai) {
        res.status(503).json({
          ok: false,
          reason: 'no_api_key',
        });
        return;
      }

      const voiceMap: Record<string, {voiceName: string; accentHint: string}> = {
        sudais: {
          voiceName: 'Orus',
          accentHint: 'Grand Mosque of Makkah solemn, resonant, reverent Harami Imam tone',
        },
        shuraim: {
          voiceName: 'Fenrir',
          accentHint: 'Calm, authoritative, crisp Makkan Harami Imam tone',
        },
        muaiqly: {
          voiceName: 'Charon',
          accentHint: 'Gentle, deeply humble, measured Harami Imam tone',
        },
        dosari: {
          voiceName: 'Orus',
          accentHint: 'Deep emotional, resonant Saudi mosque Imam tone',
        },
        alafasy: {
          voiceName: 'Charon',
          accentHint: 'Clear, melodic, warm Kuwaiti Imam tone with crisp tajweed articulation',
        },
        ghamdi: {
          voiceName: 'Charon',
          accentHint: 'Soft, serene, tranquil Saudi Imam tone',
        },
        abdulbasit: {
          voiceName: 'Fenrir',
          accentHint: 'Classical, dignified resonant Egyptian Qari/Imam tone',
        },
        minshawi: {
          voiceName: 'Charon',
          accentHint: 'Deeply emotional, humble Egyptian classic Imam tone',
        },
        husary: {
          voiceName: 'Orus',
          accentHint: 'Measured, precise classical Egyptian scholarly Imam tone',
        },
        hudhaify: {
          voiceName: 'Orus',
          accentHint: 'Dignified, deliberate Madani Prophet Mosque Imam tone',
        },
      };

      const selectedVoice = voiceMap[sheikhId];
      const sheikhStyle = selectedVoice
        ? `${selectedVoice.accentHint} (${sheikhName || sheikhId}). Speaking dignified classical Arabic prayer takbirat, dhikr, or adhkar calmly and clearly with human warmth and reverence — never robotic.`
        : 'Warm, calm, compassionate, dignified mature male Egyptian/Arabic Islamic Sheikh mentor speaking gently and naturally from the heart to comfort a friend, with authentic human breathing, clear Arabic articulation, and soothing warmth — never robotic.';

      const ttsModels = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];
      const voiceCandidates = selectedVoice
        ? Array.from(new Set([selectedVoice.voiceName, 'Charon']))
        : ['Charon'];
      let audioBase64: string | undefined;

      outer: for (const model of ttsModels) {
        for (const voiceName of voiceCandidates) {
          try {
            const response = await ai.models.generateContent({
              model,
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: rawText,
                      speechMetadata: {
                        style: sheikhStyle,
                      },
                    },
                  ],
                },
              ],
              config: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: {voiceName},
                  },
                },
              },
            });

            const candidateData =
              response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
            if (candidateData && candidateData.length > 64) {
              audioBase64 = candidateData;
              break outer;
            }
          } catch {
            // Try next voice/model
          }
        }
      }

      if (!audioBase64) {
        res.status(502).json({
          ok: false,
          reason: 'tts_generation_failed',
        });
        return;
      }

      res.json({
        ok: true,
        audioBase64,
        mimeType: 'audio/wav',
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Sheikh TTS request failed';
      res.status(502).json({
        ok: false,
        reason: 'upstream_error',
        error: message,
      });
    }
  });

  app.get('/api/khutbah-search', async (req: Request, res: Response) => {
    try {
      const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (!rawQuery || rawQuery.length > 120) {
        res.status(400).json({ok: false, reason: 'invalid_query'});
        return;
      }

      const curatedMap: Array<{keywords: string[]; identifier: string; label: string}> = [
        {
          keywords: ['سديس', 'السديس', 'sudais'],
          identifier: '3-1445',
          label: 'خطبة الجمعة من المسجد الحرام — الشيخ عبد الرحمن السديس',
        },
        {
          keywords: ['معيقلي', 'المعيقلي', 'muaiqly'],
          identifier: '29-1445-.',
          label: 'خطبة الجمعة من المسجد الحرام — الشيخ ماهر المعيقلي',
        },
        {
          keywords: ['شريم', 'الشريم', 'shuraim'],
          identifier: '04-1444',
          label: 'خطبة الجمعة من المسجد الحرام — الشيخ سعود الشريم',
        },
        {
          keywords: ['دوسري', 'الدوسري', 'dosari'],
          identifier: '1-1445_20240614',
          label: 'خطبة الجمعة من المسجد الحرام — الشيخ ياسر الدوسري',
        },
        {
          keywords: ['حذيفي', 'الحذيفي', 'hudhaify'],
          identifier: 'khutbmadinah27_8_1437',
          label: 'خطبة الجمعة من المسجد النبوي — الشيخ علي الحذيفي',
        },
        {
          keywords: ['حسان', 'محمد حسان', 'hassan'],
          identifier: '7san4',
          label: 'خطبة الجمعة — فضيلة الشيخ محمد حسان',
        },
        {
          keywords: ['غامدي', 'الغامدي', 'ghamdi'],
          identifier: '111438_201612',
          label: 'خطبة الجمعة من المسجد الحرام — الشيخ الغامدي',
        },
      ];

      const fetchArchiveItemFiles = async (identifier: string, defaultTitle: string) => {
        const metaResp = await fetch(
          `https://archive.org/metadata/${encodeURIComponent(identifier)}/files`,
          {signal: AbortSignal.timeout(6000)},
        );
        if (!metaResp.ok) return null;
        const metaJson = (await metaResp.json()) as {
          result?: Array<{name?: string; size?: string; length?: string}>;
        };
        const mp3s = (metaJson.result || [])
          .filter(
            (f) =>
              typeof f.name === 'string' &&
              f.name.toLowerCase().endsWith('.mp3') &&
              Number(f.size || 0) > 400000,
          )
          .sort((a, b) => Number(b.size || 0) - Number(a.size || 0));

        if (mp3s.length === 0) return null;
        const primary = mp3s[0];
        const durationSec = Number(primary.length || 0);
        const toUrl = (name: string) =>
          `https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURIComponent(name)}`;

        return {
          title: defaultTitle,
          part1Url: toUrl(primary.name!),
          part2Url: mp3s.length >= 2 && Number(mp3s[1].size || 0) > 400000 ? toUrl(mp3s[1].name!) : null,
          durationSec: Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 900,
        };
      };

      // 1. Dynamic Archive.org quoted title search for any Sheikh / Khateeb name
      const cleanSheikh = rawQuery
        .replace(/الشيخ/g, '')
        .replace(/خطبة/g, '')
        .replace(/الجمعة/g, '')
        .trim();

      if (cleanSheikh) {
        const archiveQuery = `title:("${cleanSheikh}") AND title:("خطبة") AND mediatype:(audio)`;
        try {
          const searchResp = await fetch(
            `https://archive.org/advancedsearch.php?q=${encodeURIComponent(archiveQuery)}&fl[]=identifier,title&rows=5&page=1&output=json`,
            {signal: AbortSignal.timeout(6000)},
          );
          if (searchResp.ok) {
            const searchJson = (await searchResp.json()) as {
              response?: {docs?: Array<{identifier?: string; title?: string}>};
            };
            const docs = searchJson.response?.docs || [];
            for (const doc of docs) {
              if (!doc.identifier) continue;
              const resolved = await fetchArchiveItemFiles(
                doc.identifier,
                doc.title || `خطبة الجمعة — ${rawQuery}`,
              );
              if (resolved) {
                res.json({ok: true, ...resolved});
                return;
              }
            }
          }
        } catch {
          // fall through to curated match
        }
      }

      // 2. Curated verified Archive.org Khutbah fallback for requested Sheikh or default Haram Khutbah
      const matchedCurated =
        curatedMap.find((c) => c.keywords.some((kw) => rawQuery.includes(kw))) ||
        curatedMap[0];

      const fallbackResolved = await fetchArchiveItemFiles(
        matchedCurated.identifier,
        matchedCurated.label,
      );

      if (fallbackResolved) {
        res.json({ok: true, ...fallbackResolved});
        return;
      }

      res.status(404).json({ok: false, reason: 'khutbah_not_found'});
    } catch {
      res.status(502).json({ok: false, reason: 'khutbah_search_failed'});
    }
  });

  app.post('/api/rafiqi-sheikh-reply', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        userMessage?: unknown;
        matchedWordAr?: unknown;
        matchedSurahNameAr?: unknown;
        matchedAyahNumber?: unknown;
        matchedAyahTextAr?: unknown;
        fallbackReplyAr?: unknown;
      } | null;

      const userMessage =
        typeof body?.userMessage === 'string' ? body.userMessage.trim() : '';
      const fallbackReplyAr =
        typeof body?.fallbackReplyAr === 'string'
          ? body.fallbackReplyAr.trim()
          : '';
      const matchedSurahNameAr =
        typeof body?.matchedSurahNameAr === 'string'
          ? body.matchedSurahNameAr
          : '';
      const matchedAyahTextAr =
        typeof body?.matchedAyahTextAr === 'string'
          ? body.matchedAyahTextAr
          : '';

      if (!userMessage || userMessage.length > 1000) {
        res.status(400).json({ok: false, replyText: fallbackReplyAr});
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.json({ok: false, reason: 'no_api_key', replyText: fallbackReplyAr});
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `المستخدم يقول: "${userMessage}".\nتمت تلاوة هذه الآية الكريمة له الآن وانتهت للتو: (${matchedSurahNameAr}: "${matchedAyahTextAr}").\nاكتب كلام الشيخ البشري الحنون الذي سيقوله بصوته بعد انتهاء الآية مباشرة، بحيث يتكلم **على حسب هذه الآية الكريمة ومعناها** ويربطها بحال السائل ويطمئن قلبه بها في جملتين إلى ثلاث جمل قصيرة دافئة بالعربية الواضحة (بحد أقصى 45 كلمة)، بدون مقدمات طويلة أو رموز أو تشكيل معقد.`,
        config: {
          systemInstruction:
            'أنت شيخ إسلامي مصري وقور رحيم ورفيق إيماني قريب من القلب، تتحدث بصوتك الحنون فور انتهاء تلاوة الآية القرآنية لتشرح وتطمن قلب السائل على حسب الآية نفسها ومعناها ومناسبتها لحاله.',
          thinkingConfig: {thinkingLevel: ThinkingLevel.LOW},
        },
      });

      const replyText = (response.text ?? '').trim();
      res.json({
        ok: true,
        replyText: replyText || fallbackReplyAr,
      });
    } catch {
      res.json({ok: false, replyText: ''});
    }
  });

  app.post('/api/rafiqi-search', async (req: Request, res: Response) => {
    try {
      const body = req.body as {query?: unknown; category?: unknown} | null;
      const query = typeof body?.query === 'string' ? body.query.trim() : '';
      const category =
        typeof body?.category === 'string' ? body.category.trim() : 'all';

      if (!query || query.length > 400) {
        res.status(400).json({ok: false, reason: 'invalid_query'});
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({ok: false, reason: 'no_api_key'});
        return;
      }

      const videoRequested =
        /(?:فيديو|فديو|مقطع|يوتيوب|شاهد|مشاهدة|مرئي|فيديوهات|فديوهات)/i.test(
          query,
        ) || category === 'video';

      const prompt =
        `طلب المستخدم في قسم رفيقي: "${query}"\n` +
        `هل طلب المستخدم فيديو تحديداً؟ ${videoRequested ? 'نعم' : 'لا'}.\n\n` +
        `التعليمات الصارمة:\n` +
        `1) هذا القسم مخصص للدين الإسلامي فقط (القرآن الكريم وتفسيره، الحديث النبوي وتخريجه، الفقه والفتاوى الشرعية، العقيدة، السيرة النبوية، قصص الأنبياء والصحابة، الأذكار والأدعية، العلماء والدروس الإسلامية).\n` +
        `2) إذا كان الطلب خارج الدين تماماً (مثل: رياضة، كورة، أفلام، أغاني، طبخ، برمجة، أخبار عامة، تسوق، ألغاز غير دينية، دردشة دنيوية): أرجع "isReligious": false، ولا تجب عن الموضوع الدنيوي، واكتب في answerAr اعتذاراً مهذباً يوضح أن رفيقي للبحث في الدين فقط، واجعل sourceLinks و youtubeSearchQuery فارغة.\n` +
        `3) إذا كان الطلب دينياً: أرجع "isReligious": true مع إجابة دقيقة وموثقة، واكتب spokenSummaryAr كخلاصة عربية فصحى واضحة وهادئة (٣٠ إلى ٧٥ كلمة) لينطقها الشيخ بصوته مباشرة بدون رموز.\n` +
        `4) بالنسبة للفيديو: إذا طلب المستخدم فيديو تحديداً فأرجع في youtubeSearchQuery عبارة بحث عربية دقيقة جداً مطابقة تماماً لموضوعه واسم الشيخ إن ذكره؛ وإذا لم يطلب فيديو فاترك youtubeSearchQuery فارغاً.\n\n` +
        `أجب بصيغة JSON فقط بهذا الهيكل الدقيق دون أي نص خارج JSON:\n` +
        `{\n` +
        `  "isReligious": true,\n` +
        `  "titleAr": "عنوان واضح مختصر",\n` +
        `  "categoryAr": "تصنيف مثل: حديث شريف / فتوى شرعية / تفسير آية / فقه وعقيدة / سيرة ووعظ",\n` +
        `  "answerAr": "الإجابة الشرعية المفصلة بالعربية السليمة",\n` +
        `  "referenceTextAr": "نص الآية أو الحديث إن وجد",\n` +
        `  "referenceSourceAr": "المصدر والتخريج الموثوق إن وجد",\n` +
        `  "spokenSummaryAr": "النص المسموع الذي سيقرؤه الشيخ بصوته بوضوح بدون رموز أو روابط",\n` +
        `  "youtubeSearchQuery": "${videoRequested ? 'عبارة بحث عربية دقيقة للفيديو المطلوب' : ''}"\n` +
        `}`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'أنت باحث شرعي وموسوعة إسلامية موثوقة في تطبيق ديني. لا تجيب إلا في الأمور الدينية الإسلامية فقط (قرآن، حديث، فقه، فتوى، عقيدة، سيرة، أدعية، دروس علمية). إذا سُئلت عن أي موضوع غير ديني فاضبط isReligious على false واعتذر بلطف أن البحث للدين فقط. اعتمد على المصادر السنية الموثوقة فقط ولا تفتِ بغير علم.',
          tools: [{googleSearch: {}}],
          thinkingConfig: {thinkingLevel: ThinkingLevel.LOW},
        },
      });

      const rawText = (response.text ?? '').trim();
      let parsed: Record<string, unknown> = {};
      try {
        const jsonMatch =
          rawText.match(/```json\s*([\s\S]*?)```/i) ||
          rawText.match(/(\{[\s\S]*\})/);
        const candidateJson = (jsonMatch ? jsonMatch[1] : rawText).trim();
        parsed = JSON.parse(candidateJson) as Record<string, unknown>;
      } catch {
        parsed = {
          isReligious: true,
          titleAr: query,
          categoryAr: 'بحث ديني',
          answerAr: rawText.replace(/```[\s\S]*?```/g, '').trim(),
          referenceTextAr: '',
          referenceSourceAr: 'بحث من المصادر الإسلامية',
          spokenSummaryAr: rawText.slice(0, 420),
          youtubeSearchQuery: videoRequested ? query : '',
        };
      }

      const isReligious = parsed.isReligious !== false;

      if (!isReligious) {
        const refusalText =
          typeof parsed.answerAr === 'string' && parsed.answerAr.trim()
            ? parsed.answerAr.trim()
            : 'عذرًا، قسم رفيقي مخصص للبحث في الدين الإسلامي فقط (القرآن الكريم، الحديث النبوي، الفقه، الفتاوى، السيرة، والأدعية).';
        const refusalSpeech =
          typeof parsed.spokenSummaryAr === 'string' &&
          parsed.spokenSummaryAr.trim()
            ? parsed.spokenSummaryAr.trim()
            : 'عذرًا، قسم رفيقي مخصص للبحث في الدين الإسلامي فقط.';
        res.json({
          ok: true,
          result: {
            query,
            isReligious: false,
            titleAr: 'رفيقي مخصص للبحث في الدين فقط',
            categoryAr: 'خارج النطاق الديني',
            answerAr: refusalText,
            referenceTextAr: '',
            referenceSourceAr: '',
            spokenSummaryAr: refusalSpeech,
            sourceLinks: [],
            videoLinks: [],
          },
        });
        return;
      }

      const chunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const seenUrls = new Set<string>();
      const sourceLinks: Array<{title: string; url: string}> = [];
      const videoLinks: Array<{title: string; url: string}> = [];

      for (const chunk of chunks) {
        const uri = chunk.web?.uri;
        const title = chunk.web?.title || uri || 'مصدر موثوق';
        if (!uri || seenUrls.has(uri)) continue;
        seenUrls.add(uri);
        if (/youtube\.com|youtu\.be/i.test(uri)) {
          if (videoRequested) {
            videoLinks.push({title, url: uri});
          }
        } else {
          sourceLinks.push({title, url: uri});
        }
      }

      if (videoRequested) {
        const rawYt =
          typeof parsed.youtubeSearchQuery === 'string'
            ? parsed.youtubeSearchQuery.trim()
            : '';
        const ytQuery = rawYt || query;
        if (videoLinks.length === 0 && ytQuery) {
          videoLinks.push({
            title: `فيديو: ${ytQuery}`,
            url: `https://www.youtube.com/results?search_query=${encodeURIComponent(ytQuery)}`,
          });
        }
      }

      const answerAr = (
        typeof parsed.answerAr === 'string' ? parsed.answerAr : rawText
      ).trim();
      const titleAr = (
        typeof parsed.titleAr === 'string' && parsed.titleAr.trim()
          ? parsed.titleAr
          : query
      ).trim();
      const categoryAr = (
        typeof parsed.categoryAr === 'string' && parsed.categoryAr.trim()
          ? parsed.categoryAr
          : 'بحث ديني'
      ).trim();
      const referenceTextAr = (
        typeof parsed.referenceTextAr === 'string' ? parsed.referenceTextAr : ''
      ).trim();
      const referenceSourceAr = (
        typeof parsed.referenceSourceAr === 'string'
          ? parsed.referenceSourceAr
          : ''
      ).trim();

      const spokenSummaryAr = (
        typeof parsed.spokenSummaryAr === 'string' &&
        parsed.spokenSummaryAr.trim()
          ? parsed.spokenSummaryAr
          : `${titleAr}. ${answerAr}`
      )
        .replace(/[*#_`~]/g, ' ')
        .replace(/https?:\/\/\S+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 1200);

      res.json({
        ok: true,
        result: {
          query,
          isReligious: true,
          titleAr,
          categoryAr,
          answerAr,
          referenceTextAr,
          referenceSourceAr,
          spokenSummaryAr,
          sourceLinks: sourceLinks.slice(0, 6),
          videoLinks: videoRequested ? videoLinks.slice(0, 4) : [],
        },
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Islamic search failed';
      res.status(502).json({
        ok: false,
        reason: 'search_failed',
        error: message,
      });
    }
  });

  if (isDev) {
    const {createServer} = await import('vite');
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.get(['/', '/index.html'], async (req, res, next) => {
      try {
        const templatePath = path.resolve(__dirname, 'index.vite.html');
        const rawHtml = fs.readFileSync(templatePath, 'utf-8');
        const transformedHtml = await vite.transformIndexHtml(
          req.originalUrl,
          rawHtml,
        );
        res.status(200).set({'Content-Type': 'text/html'}).end(transformedHtml);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
    app.use('/api', (_req, res) => {
      res.status(404).json({ok: false, reason: 'api_not_found'});
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    if (fs.existsSync(distDir)) {
      app.use(
        express.static(distDir, {
          setHeaders(res, filePath) {
            if (
              filePath.endsWith('sw.js') ||
              filePath.endsWith('adhan-sw.js') ||
              filePath.endsWith('adhan-sw-ext.js') ||
              filePath.endsWith('manifest.webmanifest') ||
              filePath.endsWith('index.html') ||
              path.basename(filePath).startsWith('workbox-')
            ) {
              res.setHeader(
                'Cache-Control',
                'no-store, no-cache, must-revalidate',
              );
            }
          },
        }),
      );
      app.get('*', (req, res) => {
        const reqPath = req.path || '/';
        if (
          reqPath.startsWith('/api/') ||
          reqPath.startsWith('/assets/') ||
          reqPath.startsWith('/audio/') ||
          reqPath.startsWith('/adhan-sounds/') ||
          reqPath.startsWith('/data/') ||
          reqPath.startsWith('/fonts/') ||
          /\.(?:js|mjs|css|map|json|png|jpe?g|svg|webp|ico|woff2?|ttf|otf|mp3|wav|ogg|webmanifest)$/i.test(
            reqPath,
          )
        ) {
          res.status(404).send('Not found');
          return;
        }
        if (fs.existsSync(indexHtml)) {
          res.setHeader(
            'Cache-Control',
            'no-store, no-cache, must-revalidate',
          );
          res.sendFile(indexHtml);
        } else {
          res.status(404).send('Not built');
        }
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
