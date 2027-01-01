import { GoogleGenAI, Type } from "@google/genai";

export enum TransformationMode {
  FREELANCER = "freelancer",
  STUDENT = "student",
  AUTO = "auto"
}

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
  required: ["title", "summary", "scope", "exclusions", "revisions", "payment_terms", "assumptions", "risks", "action_items", "ambiguities", "confidence_score", "client_message"]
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
  required: ["title", "diagnosis", "required_topics", "task_breakdown", "steps_to_complete", "deadlines", "difficulty_risks", "recovery_roadmap", "confidence_score"]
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

let aiClient: GoogleGenAI | null = null;
let currentApiKey: string | null = null;

function getAiClient(overrideKey?: string | null) {
  // Safe environment variable access
  const envKey = typeof process !== 'undefined' ? process.env?.GEMINI_API_KEY : undefined;
  const key = overrideKey || envKey;
  
  if (!key) {
    throw new Error('API Error: GEMINI_API_KEY is missing. Please configure it in Settings or Platform Secrets.');
  }

  // Re-initialize if the key changed
  if (!aiClient || key !== currentApiKey) {
    aiClient = new GoogleGenAI({ apiKey: key });
    currentApiKey = key;
  }
  
  return aiClient;
}

export async function transformChaos(input: string, mode: TransformationMode, language: 'english' | 'roman_urdu' = 'english', overrideKey?: string | null) {
  // Use our server-side API for secure production-grade processing when no custom key provided
  if (typeof window !== 'undefined') {
    try {
      const response = await fetch('/api/transform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input, mode, language, customKey: overrideKey })
      });
      if (response.ok) {
        return await response.json();
      }
      let errData: any = null;
      try {
        errData = await response.json();
      } catch {
        // Not JSON
      }
      if (errData?.error) {
        throw new Error(errData.error);
      }
    } catch (e: any) {
      if (e.message && !e.message.includes('fetch')) {
        throw e;
      }
      console.warn("Backend API not reachable, attempting direct client fallback", e);
    }
  }

  const ai = getAiClient(overrideKey);
  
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
  Understand messy informal language intelligently. Use "To be confirmed" for missing facts. Use high-quality legal/professional terminology for 'freelancer' mode.
  `;

  // Choose the schema based on mode
  let finalSchema: any = mode === TransformationMode.FREELANCER ? freelancerSchema : studentSchema;
  if (mode === TransformationMode.AUTO) finalSchema = unifiedAutoSchema;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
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
    
    if (mode === TransformationMode.AUTO) {
      return {
        data: output.data,
        detectedMode: output.detectedMode as TransformationMode
      };
    }

    return {
      data: output,
      detectedMode: mode
    };
    } catch (error: any) {
    console.error("Gemini Error:", error);
    const errorString = JSON.stringify(error).toLowerCase();
    if (
      error?.message?.includes('429') || 
      error?.status === 'RESOURCE_EXHAUSTED' || 
      errorString.includes('429') || 
      errorString.includes('quota') ||
      errorString.includes('resource_exhausted')
    ) {
      throw new Error('QUOTA_EXCEEDED');
    }
    throw new Error(error.message || 'Signal lost in transit.');
  }
}

export async function generateInsights(history: any[], overrideKey?: string | null, serverOnly = false) {
  const briefHistory = history.slice(0, 15).map(h => ({
    mode: typeof h?.mode === 'string' ? h.mode : 'freelancer',
    title: typeof h?.structuredOutput?.title === 'string'
      ? h.structuredOutput.title
      : (typeof h?.title === 'string' ? h.title : 'Untitled'),
    inputLength: typeof h?.input === 'string'
      ? h.input.length
      : (typeof h?.inputLength === 'number' ? h.inputLength : 0),
    timestamp: h?.timestamp?.toDate
      ? h.timestamp.toDate().toISOString()
      : (typeof h?.timestamp === 'string' ? h.timestamp : new Date().toISOString())
  }));

  if (typeof window !== 'undefined' && !serverOnly) {
    const response = await fetch('/api/insights', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ history: briefHistory, customKey: overrideKey })
    });

    let payload: any = null;
    try {
      payload = await response.json();
    } catch {
      // Non-JSON response
    }

    if (response.ok && typeof payload?.insights === 'string') {
      return payload.insights;
    }

    if (payload?.type === 'QUOTA_EXCEEDED' || response.status === 429) {
      throw new Error('QUOTA_EXCEEDED');
    }

    throw new Error(payload?.error || `Insights request failed (${response.status}).`);
  }

  const ai = getAiClient(overrideKey);

  try {
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || "gemini-3-flash-preview",
      contents: [{ 
        role: 'user', 
        parts: [{ 
          text: `Analyze this user's transformation history and provide 2 distinct, high-level insights:
one about their usage frequency and mode preference, and one about the complexity/nature of their inputs.
Be professional, clear, and sharp. Maximum 2 sentences total.

HISTORY DATA: ${JSON.stringify(briefHistory)}` 
        }] 
      }],
      config: {
        systemInstruction: "You are Mukhtalif AI's analytical core. Provide concise, accurate usage insights without bullet points or filler.",
      }
    });

    return response.text?.trim() || "Analysis inconclusive. Continue adding briefs to reveal patterns.";
  } catch (error: any) {
    console.error("Insights Error:", error);
    const errorString = `${error?.message ?? ''} ${error?.status ?? ''} ${error?.code ?? ''}`.toLowerCase();
    if (
      errorString.includes('429') || 
      errorString.includes('quota') ||
      errorString.includes('resource_exhausted')
    ) {
      throw new Error('QUOTA_EXCEEDED');
    }
    throw new Error(error?.message || 'Pattern analysis failed.');
  }
}
