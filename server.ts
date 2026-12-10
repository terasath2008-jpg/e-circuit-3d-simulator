import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

interface ChatMessageInput {
  role: 'user' | 'model';
  text: string;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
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

function extractReadableError(err: unknown): { message: string; status: number } {
  const raw = err instanceof Error ? err.message : 'Unexpected server error';
  if (raw.includes('GEMINI_API_KEY')) {
    return { message: raw, status: 503 };
  }
  try {
    const parsed = JSON.parse(raw) as { error?: { code?: number; message?: string } };
    if (parsed?.error?.message) {
      const code = Number(parsed.error.code) || 500;
      return { message: parsed.error.message, status: code >= 400 && code < 600 ? code : 500 };
    }
  } catch {
    // Not JSON, fall through
  }
  if (raw.includes('403') || raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED')) {
    return { message: raw, status: 403 };
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE')) {
    return { message: 'AI service is temporarily busy. Please try again in a moment.', status: 503 };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return { message: 'AI rate limit reached. Please wait a moment and try again.', status: 429 };
  }
  return { message: raw, status: 500 };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const body = req.body as {
        messages?: ChatMessageInput[];
        circuitSummary?: string;
      };

      const messages = Array.isArray(body?.messages) ? body.messages : [];
      if (messages.length === 0) {
        res.status(400).json({ error: 'At least one message is required.' });
        return;
      }

      const lastMsg = messages[messages.length - 1];
      if (!lastMsg || typeof lastMsg.text !== 'string' || !lastMsg.text.trim()) {
        res.status(400).json({ error: 'Message text cannot be empty.' });
        return;
      }

      const ai = getGeminiClient();
      const rawHistory = messages.slice(0, -1).map((m) => ({
        role: m.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(m.text || '') }],
      }));
      // Gemini chat history must start with a user turn
      const firstUserIdx = rawHistory.findIndex((m) => m.role === 'user');
      const history = firstUserIdx >= 0 ? rawHistory.slice(firstUserIdx) : [];

      const circuitContext = body.circuitSummary
        ? `\n\nLIVE WORKBENCH TELEMETRY:\n${body.circuitSummary}`
        : '';

      const systemInstruction =
        'You are the E-CIRCUIT Chief Lab Engineer, a friendly, concise, master electrical engineer guiding the user inside the E-CIRCUIT 3D Electrical Circuit Simulator.\n' +
        'Your job is to:\n' +
        '1. Help users design, wire, and troubleshoot DC & AC circuits using Ohm\'s Law (V = I * R) and Kirchhoff\'s laws.\n' +
        '2. Explain components clearly (Batteries, SPST/SPDT/DPDT 6-pin reversers, Relays, LEDs + series resistors, Motors, Water Pumps, Transformers, Inverters, Breadboards, Multimeters, Oscilloscopes).\n' +
        '3. Diagnose faults shown in the LIVE WORKBENCH TELEMETRY (such as short circuits, open switches, missing return wires, or over-voltage burned LEDs) with exact pin-by-pin wiring instructions.\n' +
        'Keep responses crisp, practical, and easy to act on in 3D (use bullet points for wiring steps like "Battery (+) -> SPST Pin 1").' +
        circuitContext;

      const sendOnce = async () => {
        const chat = ai.chats.create({
          model: 'gemini-4-hydrogen',
          history,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
        return Promise.race([
          chat.sendMessage({ message: lastMsg.text.trim() }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('AI request timed out. Please try again.')), 18000),
          ),
        ]);
      };

      let response;
      try {
        response = await sendOnce();
      } catch (firstErr: unknown) {
        const msg = firstErr instanceof Error ? firstErr.message : '';
        if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429')) {
          await new Promise((r) => setTimeout(r, 900));
          response = await sendOnce();
        } else {
          throw firstErr;
        }
      }

      const reply = response.text ?? 'I could not generate a response. Please try again.';
      res.json({ reply });
    } catch (err: unknown) {
      const { message, status } = extractReadableError(err);
      console.error('[/api/chat] Error:', message);
      res.status(status).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`E-CIRCUIT server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
