import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import dotenv from 'dotenv';
import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import helmet from 'helmet';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Compatible JSON loading with safety
const configPath = path.resolve(__dirname, './firebase-applet-config.json');
let firebaseConfig: any = {};
try {
  if (fs.existsSync(configPath)) {
    firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  } else {
    console.warn("WARNING: firebase-applet-config.json not found. Backend features may be disabled.");
  }
} catch (e) {
  console.error("ERROR: Failed to parse firebase-applet-config.json", e);
}

// Initialize Firebase Admin only if config is valid
let db: any = null;
if (firebaseConfig.projectId) {
  try {
    if (admin.apps.length === 0) {
      admin.initializeApp({
        projectId: firebaseConfig.projectId,
      });
    }
    db = getFirestore(admin.app(), firebaseConfig.firestoreDatabaseId);
  } catch (e) {
    console.error("ERROR: Failed to initialize Firebase Admin", e);
  }
} else {
  console.warn("Firebase Admin NOT initialized (missing Project ID)");
}

async function startServer() {
  const app = express();
  const PORT = process.env.PORT || 3000;

  // Security: Trust proxy for Cloud Run/Cloudflare rate limiting
  app.set('trust proxy', 1);

  // Security: Set various HTTP headers
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        "img-src": ["'self'", "data:", "https:", "http:"],
        "script-src": ["'self'", "'unsafe-inline'", "'unsafe-eval'"], // Vite needs this for dev
        "connect-src": ["'self'", "https://*.run.app", "https://*.firebaseio.com", "https://*.googleapis.com"],
      },
    },
  }));

  // Security: Enable CORS with restricted origin if in production
  app.use(cors({
    origin: process.env.NODE_ENV === 'production' 
      ? [/ais-.*\.run\.app$/, /mukhtalif.*\.run\.app$/] 
      : true,
    credentials: true
  }));

  // Security: Rate limiting
  const globalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    limit: 200, // Limit each IP to 200 requests per `window`
    standardHeaders: 'draft-7', 
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later.' }
  });

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 50, // Stricter limit for API calls
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'API quota reached, please wait a while.' }
  });

  app.use(globalLimiter);
  app.use(express.json({ limit: '1mb' })); // Limit body size

  // API Routes
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', service: 'Mukhtalif AI' });
  });

  // Admin API - Real Stats
  app.get('/api/admin/stats', apiLimiter, async (req, res) => {
    if (!db) return res.status(503).json({ error: 'Database service unavailable' });
    try {
      const transSnapshot = await db.collection('transformations').get();
      const usersSnapshot = await db.collection('users').get();

      const stats = {
        totalTransformations: transSnapshot.size,
        activeUsers: usersSnapshot.size || transSnapshot.docs.map(d => d.data().userId).filter((v, i, a) => a.indexOf(v) === i).length,
        modeDistribution: {
          freelancer: 0,
          student: 0
        }
      };

      transSnapshot.docs.forEach(doc => {
        const mode = doc.data().mode;
        if (mode === 'freelancer') stats.modeDistribution.freelancer++;
        else if (mode === 'student') stats.modeDistribution.student++;
      });

      res.json(stats);
    } catch (error) {
      console.error('Stats error:', error);
      res.status(500).json({ error: 'Failed to fetch stats' });
    }
  });

  // Transformation API - Secure Backend Processing
  app.post('/api/transform', apiLimiter, async (req, res) => {
    const { input, mode, language, customKey } = req.body;
    
    if (!input) {
      return res.status(400).json({ error: 'Input signal is required' });
    }

    try {
      // Import the library dynamically. Using the .ts extension is compatible with tsx.
      const { transformChaos } = await import('./src/lib/gemini.ts');
      const response = await transformChaos(input, mode, language, customKey);
      res.json(response);
    } catch (error: any) {
      console.error('Transformation API error:', error);
      
      // Check specifically for missing API key in the error or environment
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ 
          error: 'GEMINI_API_KEY is missing on the server. Please configure it in your Cloud Run Environment Variables.',
          type: 'CONFIG_MISSING'
        });
      }

      res.status(500).json({ 
        error: error.message || 'Transformation failed',
        type: error.message === 'QUOTA_EXCEEDED' ? 'QUOTA' : 'GENERIC'
      });
    }
  });

  // Insights API - Secure Backend Processing
  app.post('/api/insights', apiLimiter, async (req, res) => {
    const { history, customKey } = req.body || {};

    if (!Array.isArray(history) || history.length === 0) {
      return res.status(400).json({ error: 'History array is required and must be non-empty.' });
    }

    try {
      const { generateInsights } = await import('./src/lib/gemini.ts');
      const insights = await generateInsights(history, customKey, true);
      res.json({ insights });
    } catch (error: any) {
      console.error('Insights API error:', error);

      if (!process.env.GEMINI_API_KEY && !customKey) {
        return res.status(401).json({
          error: 'GEMINI_API_KEY is missing on the server. Please configure it in your environment variables.',
          type: 'CONFIG_MISSING'
        });
      }

      const isQuota =
        error?.message === 'QUOTA_EXCEEDED' ||
        error?.message?.includes('429') ||
        error?.message?.toLowerCase().includes('quota');

      res.status(isQuota ? 429 : 500).json({
        error: error?.message || 'Insights generation failed',
        type: isQuota ? 'QUOTA_EXCEEDED' : 'GENERIC'
      });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Production: serve static files from dist
    const distPath = path.resolve(__dirname, 'dist');
    const indexPath = path.join(distPath, 'index.html');
    
    console.log(`[Production] Current Directory: ${process.cwd()}`);
    console.log(`[Production] Dirname: ${__dirname}`);
    console.log(`[Production] Dist path: ${distPath}`);
    
    if (fs.existsSync(distPath)) {
      const contents = fs.readdirSync(distPath);
      console.log(`[Production] Dist contents: ${contents.join(', ')}`);
    } else {
      console.warn(`[Production] WARNING: Dist folder NOT found at ${distPath}`);
    }

    if (fs.existsSync(indexPath)) {
      console.log(`[Production] index.html FOUND at ${indexPath}`);
    } else {
      console.warn(`[Production] index.html NOT FOUND at ${indexPath}`);
    }

    // Serve static assets with matching extensions first
    app.use(express.static(distPath, {
      maxAge: '1d',
      index: false
    }));
    
    // SPA Fallback for any other route
    app.get('*', (req, res) => {
      // If the request looks like a file (has an extension) but wasn't served by static,
      // it's likely a missing asset. Don't serve index.html for these to avoid "Unexpected token <" errors.
      if (path.extname(req.path)) {
        console.warn(`[Production] Asset not found: ${req.path}`);
        return res.status(404).send('Asset not found');
      }

      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(500).send('Production build assets (index.html) missing. Check build logs.');
      }
    });
  }

  app.listen(Number(PORT), '0.0.0.0', () => {
    console.log(` Mukhtalif Server ready at http://localhost:${PORT}`);
  });
}

startServer();
