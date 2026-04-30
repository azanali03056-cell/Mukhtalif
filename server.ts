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

// Compatible JSON loading
const configPath = path.resolve(__dirname, './firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));

// Initialize Firebase Admin
if (admin.apps.length === 0) {
  admin.initializeApp({
    projectId: firebaseConfig.projectId,
  });
}

const db = getFirestore(admin.app(), firebaseConfig.firestoreDatabaseId);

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

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Production: serve static files from dist
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(` Mukhtalif Server ready at http://localhost:${PORT}`);
  });
}

startServer();
