import type { VercelRequest, VercelResponse } from '@vercel/node';
import { transformChaos } from '../src/lib/gemini';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const { input, mode, language } = body || {};

  if (!input) {
    return res.status(400).json({ error: 'Input signal is required' });
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: 'GEMINI_API_KEY is missing on Vercel. Please set GEMINI_API_KEY in your Vercel Project Settings > Environment Variables.',
      type: 'CONFIG_MISSING'
    });
  }

  try {
    const response = await transformChaos(input, mode, language, apiKey);
    return res.status(200).json(response);
  } catch (error: any) {
    console.error('Vercel API transform error:', error);
    return res.status(500).json({
      error: error.message || 'Transformation failed',
      type: error.message === 'QUOTA_EXCEEDED' ? 'QUOTA' : 'GENERIC'
    });
  }
}
