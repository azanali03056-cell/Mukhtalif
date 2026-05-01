import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import dotenv from 'dotenv';
import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';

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

  app.use(express.json());

  // API Routes
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', service: 'Mukhtalif AI' });
  });

  // Admin API - Real Stats
  app.get('/api/admin/stats', async (req, res) => {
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
  app.post('/api/transform', async (req, res) => {
    const { input, mode, language } = req.body;
    
    if (!input) {
      return res.status(400).json({ error: 'Input signal is required' });
    }

    try {
      // Import the library dynamically to avoid loading client-side deps in node if any
      const { transformChaos } = await import('./src/lib/gemini.js');
      const response = await transformChaos(input, mode, language);
      res.json(response);
    } catch (error: any) {
      console.error('Transformation API error:', error);
      res.status(500).json({ 
        error: error.message || 'Transformation failed',
        type: error.message === 'QUOTA_EXCEEDED' ? 'QUOTA' : 'GENERIC'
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
    
    // Diagnostic logging for Cloud Run
    console.log(`[Production] Dist path: ${distPath}`);
    if (fs.existsSync(distPath)) {
      console.log(`[Production] Dist contents: ${fs.readdirSync(distPath).join(', ')}`);
    } else {
      console.warn(`[Production] WARNING: Dist folder NOT found at ${distPath}`);
    }

    app.use(express.static(distPath, {
      index: false // We handle index.html manually below to ensure SPA behavior
    }));
    
    app.get('*', (req, res) => {
      const indexPath = path.join(distPath, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build assets not found. Please ensure "npm run build" completed successfully.');
      }
    });
  }

  app.listen(Number(PORT), '0.0.0.0', () => {
    console.log(` Mukhtalif Server ready at http://localhost:${PORT}`);
  });
}

startServer();
