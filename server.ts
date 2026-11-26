import 'dotenv/config';
import { GoogleGenAI, type GenerateContentConfig } from '@google/genai';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  authorizeAdminAction,
  authorizeOutletAction,
  type AuthzActor,
} from './src/utils/authz.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

interface GroundingPlaceResult {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets?: string[];
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  // Ensure Vite exposes the Maps API key if provided under either env name
  if (!process.env.VITE_GOOGLE_MAPS_API_KEY && process.env.GOOGLE_MAPS_API_KEY) {
    process.env.VITE_GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;
  }

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      hasGeminiKey: Boolean(
        process.env.GEMINI_API_KEY &&
          process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
      hasMapsKey: Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY),
    });
  });

  // Server-side RBAC policy enforcement endpoint (mirrors Firestore Security Rules & authz.ts)
  app.post('/api/rbac/authorize', (req, res) => {
    const scope = typeof req.body?.scope === 'string' ? req.body.scope : '';
    const actionLabel =
      typeof req.body?.actionLabel === 'string'
        ? req.body.actionLabel.slice(0, 80)
        : 'perform protected action';
    const targetOutletId =
      typeof req.body?.targetOutletId === 'string'
        ? req.body.targetOutletId.trim()
        : '';

    const rawActor = req.body?.actor as Partial<AuthzActor> | undefined;
    const actor: AuthzActor = {
      role:
        rawActor?.role === 'admin' || rawActor?.role === 'vendor'
          ? rawActor.role
          : 'student',
      vendorStatus:
        rawActor?.vendorStatus === 'approved' ||
        rawActor?.vendorStatus === 'pending' ||
        rawActor?.vendorStatus === 'rejected' ||
        rawActor?.vendorStatus === 'suspended'
          ? rawActor.vendorStatus
          : 'none',
      vendorOutletId:
        typeof rawActor?.vendorOutletId === 'string'
          ? rawActor.vendorOutletId.trim()
          : 'unassigned',
    };

    if (scope === 'admin') {
      const decision = authorizeAdminAction(actor, actionLabel);
      res.status(decision.allowed ? 200 : 403).json(decision);
      return;
    }

    if (scope === 'outlet') {
      const decision = authorizeOutletAction(actor, targetOutletId, actionLabel);
      res.status(decision.allowed ? 200 : 403).json(decision);
      return;
    }

    res.status(400).json({
      allowed: false,
      reason: 'Invalid authorization scope. Expected "admin" or "outlet".',
    });
  });

  app.post('/api/maps-grounding', async (req, res) => {
    try {
      const rawQuery =
        typeof req.body?.query === 'string' ? req.body.query.trim() : '';
      if (!rawQuery || rawQuery.length > 300) {
        res.status(400).json({
          error: 'Please enter a campus food query between 1 and 300 characters.',
        });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini Maps Grounding is not available because GEMINI_API_KEY is not configured on the server.',
        });
        return;
      }

      const latitude =
        typeof req.body?.latitude === 'number' ? req.body.latitude : undefined;
      const longitude =
        typeof req.body?.longitude === 'number' ? req.body.longitude : undefined;

      const config: GenerateContentConfig = {
        tools: [{ googleMaps: {} }],
      };

      if (
        typeof latitude === 'number' &&
        typeof longitude === 'number' &&
        Number.isFinite(latitude) &&
        Number.isFinite(longitude)
      ) {
        config.toolConfig = {
          retrievalConfig: {
            latLng: { latitude, longitude },
          },
        };
      }

      const prompt = `A college student on a short break is looking for nearby real-world food or coffee spots matching: "${rawQuery}". Provide concise, helpful suggestions with walking convenience notes.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config,
      });

      const candidate = response.candidates?.[0];
      const metadata = candidate?.groundingMetadata as
        | {
            groundingChunks?: Array<{
              maps?: {
                title?: string;
                uri?: string;
                placeId?: string;
                placeAnswerSources?: {
                  reviewSnippets?: Array<{ content?: string }>;
                };
              };
            }>;
            googleMapsWidgetContextToken?: string;
          }
        | undefined;

      const places: GroundingPlaceResult[] = [];
      const seenUris = new Set<string>();

      for (const chunk of metadata?.groundingChunks ?? []) {
        const maps = chunk.maps;
        if (maps?.uri && maps?.title && !seenUris.has(maps.uri)) {
          seenUris.add(maps.uri);
          const snippets =
            maps.placeAnswerSources?.reviewSnippets
              ?.map((s) => s.content?.trim())
              .filter((s): s is string => Boolean(s)) ?? [];
          places.push({
            title: maps.title,
            uri: maps.uri,
            placeId: maps.placeId,
            reviewSnippets: snippets.slice(0, 2),
          });
        }
      }

      res.json({
        text: response.text || '',
        places,
        widgetContextToken: metadata?.googleMapsWidgetContextToken ?? null,
      });
    } catch (err) {
      console.error('Maps grounding route error:', err);
      const rawMessage =
        err instanceof Error ? err.message : 'Failed to query Google Maps grounding.';
      let friendlyMessage = rawMessage;
      let statusCode = 502;

      try {
        const parsed = JSON.parse(rawMessage) as {
          error?: { code?: number; message?: string; status?: string };
        };
        if (parsed?.error?.code === 429 || parsed?.error?.status === 'RESOURCE_EXHAUSTED') {
          statusCode = 429;
          friendlyMessage =
            'Gemini Maps Grounding rate limit or quota was reached. Please wait a moment and try again.';
        } else if (parsed?.error?.message) {
          friendlyMessage = parsed.error.message;
        }
      } catch {
        if (rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')) {
          statusCode = 429;
          friendlyMessage =
            'Gemini Maps Grounding rate limit or quota was reached. Please wait a moment and try again.';
        }
      }

      res.status(statusCode).json({ error: friendlyMessage });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CampusBite server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CampusBite server:', err);
  process.exit(1);
});
