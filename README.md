# E-Circuit 3D Simulator

A 3D circuit simulator built with React and Three.js. Place parts on a workbench, wire them together, and watch the circuit work in 3D. It also has challenges and a lab assistant.

## Run from source

1. Install [Bun](https://bun.sh).
2. Install the dependencies: `bun install`
3. Start the app: `bun run dev`
4. Open http://localhost:3000 in your browser.

The lab assistant needs a Gemini API key. To use it, copy `.env.example` to `.env.local` and set `GEMINI_API_KEY` in that file. Never commit your `.env.local` file.

## Open the offline version

Double-click `offline/e-circuit-offline.html` to open it in your browser. It works without internet.
