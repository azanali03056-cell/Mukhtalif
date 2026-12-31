import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GoogleGenAI, Type } from '@google/genai';

const freelancerSchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    summary: { type: Type.STRING },
    scope: { type: Type.ARRAY, items: { type: Type.STRING } },
    exclusions: { type: Type.ARRAY, items: { type: Type.STRING } },
    revisions: { type: Type.STRING },
    payment_terms: { type: Type.STRING },
    assumptions: { type: Type.ARRAY, items: { type: Type.STRING } },
    risks: { type: Type.ARRAY, items: { type: Type.STRING } },
    action_items: { type: Type.ARRAY, items: { type: Type.STRING } },
    ambiguities: { type: Type.ARRAY, items: { type: Type.STRING } },
    confidence_score: { type: Type.STRING },
    client_message: { type: Type.STRING }
  },
  required: [
    "title", "summary", "scope", "exclusions", "revisions",
    "payment_terms", "assumptions", "risks", "action_items",
    "ambiguities", "confidence_score", "client_message"
  ]
};

const studentSchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    diagnosis: { type: Type.STRING },
    required_topics: { type: Type.ARRAY, items: { type: Type.STRING } },
    task_breakdown: { type: Type.ARRAY, items: { type: Type.STRING } },
    steps_to_complete: { type: Type.ARRAY, items: { type: Type.STRING } },
    deadlines: { type: Type.STRING },
    difficulty_risks: { type: Type.ARRAY, items: { type: Type.STRING } },
    confidence_score: { type: Type.STRING },
    recovery_roadmap: { 
      type: Type.ARRAY, 
      items: { 
        type: Type.OBJECT,
        properties: {
          day: { type: Type.NUMBER },
          tasks: { type: Type.ARRAY, items: { type: Type.STRING } }
        },
        required: ["day", "tasks"]
      } 
    }
  },
  required: [
    "title", "diagnosis", "required_topics", "task_breakdown",
    "steps_to_complete", "deadlines", "difficulty_risks",
    "recovery_roadmap", "confidence_score"
  ]
};

const unifiedAutoSchema = {
  type: Type.OBJECT,
  properties: {
    detectedMode: { type: Type.STRING, enum: ["freelancer", "student"] },
    data: { 
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        summary: { type: Type.STRING },
        diagnosis: { type: Type.STRING },
        scope: { type: Type.ARRAY, items: { type: Type.STRING } },
        steps_to_complete: { type: Type.ARRAY, items: { type: Type.STRING } },
        payment_terms: { type: Type.STRING },
        revisions: { type: Type.STRING },
        required_topics: { type: Type.ARRAY, items: { type: Type.STRING } },
        task_breakdown: { type: Type.ARRAY, items: { type: Type.STRING } },
        ambiguities: { type: Type.ARRAY, items: { type: Type.STRING } },
        confidence_score: { type: Type.STRING },
        client_message: { type: Type.STRING }
      }
    }
  },
  required: ["detectedMode", "data"]
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // CORS Configuration
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Parse body defensively
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'Invalid JSON payload in request body' });
    }
  }

  const { input, mode = 'auto', language = 'english', customKey } = body || {};

  if (!input || typeof input !== 'string' || !input.trim()) {
    return res.status(400).json({ error: 'Input signal is required and must be non-empty text' });
  }

  const apiKey = customKey || process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(401).json({
      error: 'GEMINI_API_KEY is missing. Please configure it in your Vercel Project Settings > Environment Variables or provide a manual key in Settings.',
      type: 'CONFIG_MISSING'
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });

    const systemInstruction = `You are Mukhtalif AI, a deterministic system designed to ELIMINATE FREELANCE DISPUTES before they happen.
Your job is to convert messy, unstructured input (including Roman Urdu, mixed English, or WhatsApp fragments) into iron-clad, professional project briefs.

CRITICAL RULES:
1. Output ONLY valid JSON according to the schema.
2. No explanations, no chatbot pleasantries.
3. Output language MUST be ${language === 'roman_urdu' ? 'Roman Urdu (e.g. Yeh project ka scope hai)' : 'English'}.
4. If context is a professional project, freelancer work, or client comms, use 'freelancer' mode.
5. If context is academic, study-related, or learning plans, use 'student' mode.

CORE MISSION (FREELANCER MODE):
- Detect AMBIGUITIES: Identify exactly what is missing or unclear (e.g., "Design style not defined", "Hosting responsibility unclear").
- Calculate CONFIDENCE SCORE: A percentage representing how much info was explicit vs assumed.
- Generate CLIENT MESSAGE: A short, professional follow-up message the freelancer can send to the client (e.g., "Hi, based on our conversation...").

INTERPRETATION:
Understand messy informal language intelligently. Use "To be confirmed" for missing facts. Use high-quality legal/professional terminology for 'freelancer' mode.`;

    let finalSchema: any = mode === 'freelancer' ? freelancerSchema : studentSchema;
    if (mode === 'auto') finalSchema = unifiedAutoSchema;

    const targetModel = process.env.GEMINI_MODEL || "gemini-3-flash-preview";

    const response = await ai.models.generateContent({
      model: targetModel,
      contents: [{ role: 'user', parts: [{ text: `INPUT SIGNAL: ${input}\n\nMODE ENFORCEMENT: ${mode}` }] }],
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: finalSchema,
      }
    });

    const rawText = response.text || "{}";
    const cleanText = rawText.replace(/(^```json\n?)|(\n?```$)/g, '');
    const output = JSON.parse(cleanText);

    if (mode === 'auto') {
      return res.status(200).json({
        data: output.data,
        detectedMode: output.detectedMode
      });
    }

    return res.status(200).json({
      data: output,
      detectedMode: mode
    });
  } catch (error: any) {
    console.error("Vercel Serverless Function error:", error);
    const msg = error.message || '';
    const errString = JSON.stringify(error).toLowerCase();

    if (
      msg.includes('API key not valid') ||
      msg.includes('PERMISSION_DENIED') ||
      msg.includes('API_KEY_INVALID') ||
      errString.includes('permission_denied') ||
      errString.includes('api_key_invalid')
    ) {
      return res.status(401).json({
        error: 'The provided Gemini API key is invalid or lacks necessary permissions.',
        type: 'INVALID_KEY'
      });
    }

    if (
      msg.includes('429') ||
      msg.includes('RESOURCE_EXHAUSTED') ||
      errString.includes('quota') ||
      errString.includes('resource_exhausted')
    ) {
      return res.status(429).json({
        error: 'Gemini API quota exceeded. Please try again shortly.',
        type: 'QUOTA_EXCEEDED'
      });
    }

    return res.status(500).json({
      error: msg || 'Document transformation encountered a server error.',
      type: 'GENERIC'
    });
  }
}
