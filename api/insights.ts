import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GoogleGenAI } from '@google/genai';

const MAX_HISTORY_ITEMS = 15;

function safeErrorText(error: unknown): string {
  if (!error) return '';
  if (typeof error === 'string') return error.toLowerCase();
  const err = error as { message?: string; status?: string | number; code?: string | number };
  return `${err.message ?? ''} ${err.status ?? ''} ${err.code ?? ''}`.toLowerCase();
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'Invalid JSON payload in request body' });
    }
  }

  const rawHistory = body?.history;
  const customKey = typeof body?.customKey === 'string' && body.customKey.trim() ? body.customKey.trim() : undefined;

  if (!Array.isArray(rawHistory) || rawHistory.length === 0) {
    return res.status(400).json({ error: 'History array is required and must be non-empty.' });
  }

  const sanitizedHistory = rawHistory.slice(0, MAX_HISTORY_ITEMS).map((item: any) => ({
    mode: typeof item?.mode === 'string' ? item.mode.slice(0, 32) : 'freelancer',
    title: typeof item?.title === 'string' ? item.title.slice(0, 160) : 'Untitled',
    inputLength: typeof item?.inputLength === 'number' && Number.isFinite(item.inputLength)
      ? Math.max(0, Math.min(item.inputLength, 100000))
      : 0,
    timestamp: typeof item?.timestamp === 'string' ? item.timestamp.slice(0, 40) : ''
  }));

  const apiKey = customKey || process.env.GEMINI_API_KEY?.trim() || process.env.VITE_GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return res.status(401).json({
      error: 'GEMINI_API_KEY is missing. Please configure it in your environment variables or add a manual key in Settings.',
      type: 'CONFIG_MISSING'
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const targetModel = process.env.GEMINI_MODEL || 'gemini-3-flash-preview';

    const response = await ai.models.generateContent({
      model: targetModel,
      contents: [{
        role: 'user',
        parts: [{
          text: `Analyze this user's transformation history and provide 2 distinct, high-level insights:
one about their usage frequency and mode preference, and one about the complexity/nature of their inputs.
Be professional, clear, and sharp. Maximum 2 sentences total.

HISTORY DATA: ${JSON.stringify(sanitizedHistory)}`
        }]
      }],
      config: {
        systemInstruction: 'You are Mukhtalif AI’s analytical core. Provide concise, accurate usage insights without bullet points or filler.'
      }
    });

    const insights = response.text?.trim() || 'Analysis inconclusive. Continue adding briefs to reveal patterns.';
    return res.status(200).json({ insights });
  } catch (error: any) {
    const msg = error?.message || 'Insights generation failed.';
    const errText = safeErrorText(error);
    console.error('Vercel insights API error:', msg);

    if (
      errText.includes('api key not valid') ||
      errText.includes('permission_denied') ||
      errText.includes('api_key_invalid') ||
      errText.includes('401') ||
      errText.includes('403')
    ) {
      return res.status(401).json({
        error: 'The provided Gemini API key is invalid or lacks necessary permissions.',
        type: 'INVALID_KEY'
      });
    }

    if (
      errText.includes('429') ||
      errText.includes('resource_exhausted') ||
      errText.includes('quota')
    ) {
      return res.status(429).json({
        error: 'Gemini API quota exceeded. Please try again shortly.',
        type: 'QUOTA_EXCEEDED'
      });
    }

    return res.status(500).json({
      error: msg,
      type: 'GENERIC'
    });
  }
}
