import { GoogleGenAI, Type } from '@google/genai';
import { resolveUrlToLocalPath, saveBufferToStorage } from './storage.ts';
import fs from 'node:fs';

let cachedAi: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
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

export function formatAiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('api key not valid') || lower.includes('gemini_api_key')) {
    return {
      status: 400,
      message: 'Gemini API key is missing or invalid. Configure GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (lower.includes('permission_denied') || lower.includes('403') || lower.includes('billing')) {
    return {
      status: 403,
      message:
        'This AI capability requires a billing-enabled Gemini API key in Settings > Secrets. Credits reserved for this job have been released.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message:
        'API quota or rate limit reached for this model (a billing-enabled Gemini key may be required). Please retry shortly or upgrade your key.',
    };
  }
  return {
    status: 500,
    message: raw || 'AI generation failed unexpectedly.',
  };
}

export async function improveMoviePrompt(prompt: string, genre: string, visualStyle: string): Promise<string> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Enhance this movie idea into a vivid, cinematic production brief (2 short paragraphs, under 180 words) tailored for ${genre} in ${visualStyle} style. Preserve the user's core plot and characters while enriching visual atmosphere, conflict, and pacing.\n\nUser idea:\n${prompt}`,
    config: {
      systemInstruction:
        'You are an experienced film development executive and screenwriter. Write clean prose without markdown headings or bullet lists.',
    },
  });
  return (response.text || prompt).trim();
}

export interface GeneratedConcept {
  title: string;
  tagline: string;
  synopsis: string;
  theme: string;
  conflict: string;
  actsSummary: string;
  posterPrompt: string;
  estimatedDurationSec: number;
}

export async function generateMovieConcept(params: {
  prompt: string;
  genre: string;
  visualStyle: string;
  formatType: string;
  language: string;
}): Promise<GeneratedConcept> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Develop a complete movie concept in ${params.language} for a ${params.formatType.replace('_', ' ')} in the ${params.genre} genre with ${params.visualStyle} visual style.\n\nIdea:\n${params.prompt}`,
    config: {
      systemInstruction:
        'You are a feature film creative producer. Return structured JSON matching the schema. Respect content safety and avoid mimicking living artists or protected studios.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          tagline: { type: Type.STRING },
          synopsis: { type: Type.STRING },
          theme: { type: Type.STRING },
          conflict: { type: Type.STRING },
          actsSummary: { type: Type.STRING },
          posterPrompt: { type: Type.STRING },
          estimatedDurationSec: { type: Type.INTEGER },
        },
        required: [
          'title',
          'tagline',
          'synopsis',
          'theme',
          'conflict',
          'actsSummary',
          'posterPrompt',
          'estimatedDurationSec',
        ],
      },
    },
  });
  const text = (response.text || '{}').trim();
  return JSON.parse(text) as GeneratedConcept;
}

export interface GeneratedScreenplay {
  logline: string;
  synopsis: string;
  actsCount: number;
  screenplayText: string;
}

export async function generateScreenplay(params: {
  title: string;
  synopsis: string;
  genre: string;
  visualStyle: string;
  formatType: string;
  language: string;
}): Promise<GeneratedScreenplay> {
  const ai = getGeminiClient();
  const sceneCountHint = params.formatType === 'short_video' ? '3-4' : params.formatType === 'short_film' ? '5-7' : '6-8';
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Write a structured cinematic screenplay in ${params.language} for "${params.title}" (${params.genre}, ${params.visualStyle}). Include ${sceneCountHint} vivid scenes with standard sluglines (INT./EXT.), concise action lines, camera cues, emotional beats, and speakable character dialogue.\n\nSynopsis:\n${params.synopsis}`,
    config: {
      systemInstruction:
        'You are an award-winning screenwriter. Format screenplayText with clear scene headings (SCENE 1 - EXT. ...), action directions, and CHARACTER: dialogue lines.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          logline: { type: Type.STRING },
          synopsis: { type: Type.STRING },
          actsCount: { type: Type.INTEGER },
          screenplayText: { type: Type.STRING },
        },
        required: ['logline', 'synopsis', 'actsCount', 'screenplayText'],
      },
    },
  });
  return JSON.parse((response.text || '{}').trim()) as GeneratedScreenplay;
}

export async function regenerateSingleSceneText(params: {
  title: string;
  genre: string;
  sceneTitle: string;
  dialogue: string;
  action: string;
  instruction: string;
}): Promise<{ title: string; dialogue: string; action: string; visualPrompt: string }> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Rewrite this single scene from "${params.title}" (${params.genre}) according to the director's instruction.\nCurrent Scene Title: ${params.sceneTitle}\nCurrent Action: ${params.action}\nCurrent Dialogue: ${params.dialogue}\nDirector Instruction: ${params.instruction || 'Enhance dramatic tension, visual specificity, and pacing.'}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          dialogue: { type: Type.STRING },
          action: { type: Type.STRING },
          visualPrompt: { type: Type.STRING },
        },
        required: ['title', 'dialogue', 'action', 'visualPrompt'],
      },
    },
  });
  return JSON.parse((response.text || '{}').trim());
}

export interface GeneratedCharacterItem {
  name: string;
  role: string;
  ageDescription: string;
  appearance: string;
  hairAndClothing: string;
  personality: string;
  biography: string;
  voiceProfile: string;
  voiceName: 'Kore' | 'Zephyr' | 'Charon' | 'Fenrir' | 'Puck';
  accent: string;
  colorPalette: string;
  identityPrompt: string;
}

export async function generateCharactersFromProject(params: {
  title: string;
  synopsis: string;
  screenplayText: string;
  visualStyle: string;
}): Promise<GeneratedCharacterItem[]> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Extract and design 3 to 5 principal characters (including protagonist, supporting/antagonist, or narrator if applicable) from this screenplay for "${params.title}" in ${params.visualStyle} style. Assign each character a consistent visual identityPrompt and one of these voiceName IDs: Kore, Zephyr, Charon, Fenrir, Puck.\n\nSynopsis:\n${params.synopsis}\n\nScreenplay Excerpt:\n${params.screenplayText.slice(0, 8000)}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            role: { type: Type.STRING },
            ageDescription: { type: Type.STRING },
            appearance: { type: Type.STRING },
            hairAndClothing: { type: Type.STRING },
            personality: { type: Type.STRING },
            biography: { type: Type.STRING },
            voiceProfile: { type: Type.STRING },
            voiceName: { type: Type.STRING },
            accent: { type: Type.STRING },
            colorPalette: { type: Type.STRING },
            identityPrompt: { type: Type.STRING },
          },
          required: [
            'name',
            'role',
            'ageDescription',
            'appearance',
            'hairAndClothing',
            'personality',
            'biography',
            'voiceProfile',
            'voiceName',
            'accent',
            'colorPalette',
            'identityPrompt',
          ],
        },
      },
    },
  });
  const parsed = JSON.parse((response.text || '[]').trim()) as GeneratedCharacterItem[];
  const validVoices = new Set(['Kore', 'Zephyr', 'Charon', 'Fenrir', 'Puck']);
  return parsed.map((c) => ({
    ...c,
    voiceName: validVoices.has(c.voiceName) ? c.voiceName : 'Kore',
  }));
}

export interface GeneratedSceneItem {
  orderIndex: number;
  title: string;
  location: string;
  charactersSummary: string;
  lighting: string;
  mood: string;
  cameraAngle: string;
  cameraMovement: string;
  shotType: string;
  dialogue: string;
  action: string;
  durationSec: number;
  visualPrompt: string;
  audioRequirements: string;
}

export async function generateStoryboardBreakdown(params: {
  title: string;
  visualStyle: string;
  screenplayText: string;
  characters: Array<{ name: string; identityPrompt: string }>;
}): Promise<GeneratedSceneItem[]> {
  const ai = getGeminiClient();
  const charContext = params.characters.map((c) => `${c.name}: ${c.identityPrompt}`).join('\n');
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Break this screenplay for "${params.title}" (${params.visualStyle}) into 4 to 6 concrete visual scenes/shots ready for storyboard image and video generation. Embed character visual details into visualPrompt for continuity. Keep each shot durationSec between 4 and 10 seconds.\n\nCharacters:\n${charContext}\n\nScreenplay:\n${params.screenplayText.slice(0, 10000)}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            orderIndex: { type: Type.INTEGER },
            title: { type: Type.STRING },
            location: { type: Type.STRING },
            charactersSummary: { type: Type.STRING },
            lighting: { type: Type.STRING },
            mood: { type: Type.STRING },
            cameraAngle: { type: Type.STRING },
            cameraMovement: { type: Type.STRING },
            shotType: { type: Type.STRING },
            dialogue: { type: Type.STRING },
            action: { type: Type.STRING },
            durationSec: { type: Type.INTEGER },
            visualPrompt: { type: Type.STRING },
            audioRequirements: { type: Type.STRING },
          },
          required: [
            'orderIndex',
            'title',
            'location',
            'charactersSummary',
            'lighting',
            'mood',
            'cameraAngle',
            'cameraMovement',
            'shotType',
            'dialogue',
            'action',
            'durationSec',
            'visualPrompt',
            'audioRequirements',
          ],
        },
      },
    },
  });
  const items = JSON.parse((response.text || '[]').trim()) as GeneratedSceneItem[];
  return items.map((s, idx) => ({
    ...s,
    orderIndex: idx,
    durationSec: Math.max(3, Math.min(15, Number(s.durationSec) || 6)),
  }));
}

export async function generateImageWithGemini(params: {
  prompt: string;
  aspectRatio?: '1:1' | '3:4' | '4:3' | '9:16' | '16:9';
  quality?: 'standard' | 'high';
  referenceImageUrl?: string;
}): Promise<{ url: string; sizeBytes: number; mimeType: string; model: string }> {
  const ai = getGeminiClient();
  const model = params.quality === 'high' ? 'gemini-nano-banana-2.1' : 'gemini-3.1-flash-lite-image';
  const parts: Array<{ text?: string; inlineData?: { data: string; mimeType: string } }> = [];

  if (params.referenceImageUrl) {
    const localPath = resolveUrlToLocalPath(params.referenceImageUrl);
    if (localPath) {
      const buf = fs.readFileSync(localPath);
      const ext = localPath.endsWith('.png') ? 'image/png' : 'image/jpeg';
      parts.push({
        inlineData: {
          data: buf.toString('base64'),
          mimeType: ext,
        },
      });
    }
  }

  parts.push({ text: params.prompt });

  const response = await ai.models.generateContent({
    model,
    contents: { parts },
    config: {
      imageConfig: {
        aspectRatio: params.aspectRatio || '16:9',
        ...(model === 'gemini-nano-banana-2.1' ? { imageSize: '1K' } : {}),
      },
    },
  });

  for (const part of response.candidates?.[0]?.content?.parts ?? []) {
    if (part.inlineData?.data) {
      const mimeType = part.inlineData.mimeType || 'image/png';
      const ext = mimeType.includes('jpeg') || mimeType.includes('jpg') ? 'jpg' : 'png';
      const buf = Buffer.from(part.inlineData.data, 'base64');
      const saved = saveBufferToStorage('images', ext, buf);
      return {
        url: saved.url,
        sizeBytes: saved.sizeBytes,
        mimeType,
        model,
      };
    }
  }

  throw new Error('The image model did not return an image asset.');
}

export async function generateVoiceWithGemini(params: {
  text: string;
  voiceName: string;
  style?: string;
  multiSpeaker?: boolean;
  secondaryVoiceName?: string;
  secondarySpeakerName?: string;
}): Promise<{ url: string; sizeBytes: number; mimeType: string; model: string }> {
  const ai = getGeminiClient();
  const safeVoice = ['Kore', 'Zephyr', 'Charon', 'Fenrir', 'Puck'].includes(params.voiceName)
    ? params.voiceName
    : 'Kore';

  if (params.multiSpeaker && params.secondaryVoiceName) {
    const safeSecond = ['Kore', 'Zephyr', 'Charon', 'Fenrir', 'Puck'].includes(params.secondaryVoiceName)
      ? params.secondaryVoiceName
      : 'Charon';
    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: params.text,
              speechMetadata: {
                style: params.style || 'Cinematic dramatic delivery',
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          multiSpeakerVoiceConfig: {
            speakerVoiceConfigs: [
              {
                speaker: 'Speaker 1',
                voiceConfig: { prebuiltVoiceConfig: { voiceName: safeVoice } },
              },
              {
                speaker: params.secondarySpeakerName || 'Speaker 2',
                voiceConfig: { prebuiltVoiceConfig: { voiceName: safeSecond } },
              },
            ],
          },
        },
      },
    });
    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      throw new Error('Speech synthesis returned empty audio.');
    }
    const wavBuffer = Buffer.from(base64Audio, 'base64');
    const saved = saveBufferToStorage('audio', 'wav', wavBuffer);
    return { url: saved.url, sizeBytes: saved.sizeBytes, mimeType: 'audio/wav', model: 'gemini-3.8-flash-tts' };
  }

  const response = await ai.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: params.text,
            speechMetadata: {
              style: params.style || 'Cinematic film voiceover and dialogue delivery',
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: safeVoice },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('Speech synthesis returned empty audio.');
  }
  const wavBuffer = Buffer.from(base64Audio, 'base64');
  const saved = saveBufferToStorage('audio', 'wav', wavBuffer);
  return { url: saved.url, sizeBytes: saved.sizeBytes, mimeType: 'audio/wav', model: 'gemini-3.8-flash-lite-tts' };
}

export async function generateMusicWithLyria(params: {
  prompt: string;
  mode?: 'clip' | 'pro';
}): Promise<{ url: string; lyrics: string; sizeBytes: number; mimeType: string; model: string }> {
  const ai = getGeminiClient();
  const model = params.mode === 'pro' ? 'lyria-3-pro-preview' : 'lyria-3-clip-preview';
  const response = await ai.models.generateContentStream({
    model,
    contents: params.prompt,
  });

  const audioChunks: Buffer[] = [];
  let lyrics = '';
  let mimeType = 'audio/mpeg';

  for await (const chunk of response) {
    const parts = chunk.candidates?.[0]?.content?.parts;
    if (!parts) continue;
    for (const part of parts) {
      if (part.inlineData?.data) {
        if (audioChunks.length === 0 && part.inlineData.mimeType) {
          mimeType = part.inlineData.mimeType;
        }
        audioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
      }
      if (part.text) {
        lyrics += part.text;
      }
    }
  }

  if (audioChunks.length === 0) {
    throw new Error('Music generation returned no audio stream.');
  }

  const ext = mimeType.includes('wav') ? 'wav' : 'mp3';
  const saved = saveBufferToStorage('audio', ext, Buffer.concat(audioChunks));
  return {
    url: saved.url,
    lyrics: lyrics.trim(),
    sizeBytes: saved.sizeBytes,
    mimeType,
    model,
  };
}

export async function generateSubtitlesAndTranslation(params: {
  scenes: Array<{ title: string; dialogue: string; durationSec: number }>;
  targetLanguage: string;
}): Promise<Array<{ id: string; startSec: number; endSec: number; text: string; translatedText: string; language: string }>> {
  const ai = getGeminiClient();
  const sceneLines = params.scenes.map((s, idx) => ({
    index: idx,
    durationSec: s.durationSec || 6,
    dialogue: s.dialogue || s.title,
  }));

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Create timed movie subtitle cues from these sequential scenes and translate each cue cleanly into ${params.targetLanguage}. Maintain accurate cumulative startSec and endSec timings.\n\nScenes:\n${JSON.stringify(sceneLines)}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            startSec: { type: Type.NUMBER },
            endSec: { type: Type.NUMBER },
            text: { type: Type.STRING },
            translatedText: { type: Type.STRING },
          },
          required: ['startSec', 'endSec', 'text', 'translatedText'],
        },
      },
    },
  });

  const rows = JSON.parse((response.text || '[]').trim()) as Array<{
    startSec: number;
    endSec: number;
    text: string;
    translatedText: string;
  }>;

  return rows.map((r, i) => ({
    id: `sub-${Date.now()}-${i}`,
    startSec: Math.max(0, Number(r.startSec) || 0),
    endSec: Math.max(Number(r.startSec) + 1, Number(r.endSec) || 3),
    text: r.text,
    translatedText: r.translatedText,
    language: params.targetLanguage,
  }));
}

export async function transcribeAudioWithGemini(base64Audio: string, mimeType: string): Promise<string> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: {
      parts: [
        { inlineData: { mimeType, data: base64Audio } },
        { text: 'Transcribe this audio accurately with speaker breaks if audible.' },
      ],
    },
  });
  return (response.text || '').trim();
}

export async function generateTrailerPlan(params: {
  title: string;
  targetDurationSec: number;
  platform: string;
  scenes: Array<{ id: string; title: string; visualPrompt: string; dialogue: string; durationSec: number }>;
}): Promise<{
  hookTitleCard: string;
  endTitleCard: string;
  musicCuePrompt: string;
  selectedClips: Array<{ sceneId: string; title: string; clipDurationSec: number; captionOverlay: string }>;
}> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Create a high-impact ${params.targetDurationSec}-second trailer cut plan for "${params.title}" formatted for ${params.platform}. Pick and sequence clips from these scenes:\n${JSON.stringify(params.scenes)}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          hookTitleCard: { type: Type.STRING },
          endTitleCard: { type: Type.STRING },
          musicCuePrompt: { type: Type.STRING },
          selectedClips: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                sceneId: { type: Type.STRING },
                title: { type: Type.STRING },
                clipDurationSec: { type: Type.INTEGER },
                captionOverlay: { type: Type.STRING },
              },
              required: ['sceneId', 'title', 'clipDurationSec', 'captionOverlay'],
            },
          },
        },
        required: ['hookTitleCard', 'endTitleCard', 'musicCuePrompt', 'selectedClips'],
      },
    },
  });
  return JSON.parse((response.text || '{}').trim());
}

export async function runDirectorAssistant(params: {
  projectContext: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  userMessage: string;
}): Promise<{ reply: string; suggestedSceneUpdate?: string }> {
  const ai = getGeminiClient();
  const transcript = params.history
    .slice(-8)
    .map((m) => `${m.role.toUpperCase()}: ${m.text}`)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Project Context:\n${params.projectContext.slice(0, 6000)}\n\nConversation:\n${transcript}\nUSER: ${params.userMessage}`,
    config: {
      systemInstruction:
        'You are the CineGen AI Production Director Assistant. Help filmmakers improve prompts, fix continuity gaps, sharpen dialogue, suggest camera angles, pacing, and music. Keep replies actionable and concise. Never modify project data without the user explicitly applying your suggestion.',
    },
  });

  return { reply: (response.text || 'I could not generate a response.').trim() };
}

export async function runSupportAssistant(question: string): Promise<string> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: question,
    config: {
      systemInstruction:
        'You are the CineGen AI Help Center assistant. Answer questions about movie creation steps, credits, FFmpeg exports, video/image generation requirements (including billing-enabled Gemini API keys for Omni Flash video, Lyria music, and Nano Banana image models), and direct users to submit a support ticket if they need human review.',
    },
  });
  return (response.text || '').trim();
}
