<div align="center">
  <img src="public/og.png" alt="Noble 3D Chess" width="760" />

  # Noble 3D Chess

  A fully playable browser chess experience with a custom rules engine, deterministic computer opponent, local multiplayer, and an interactive Three.js board.

  ![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)
  ![React](https://img.shields.io/badge/React-19-149ECA?logo=react)
  ![Three.js](https://img.shields.io/badge/Three.js-3D-000000?logo=threedotjs)
  ![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
</div>

## Overview

Noble 3D Chess is a self-contained chess game built to explore game-state modeling, search algorithms, and real-time 3D interaction in a modern web application. The chess engine is independent from the renderer, keeping legal move generation and game rules testable without depending on Three.js.

## Features

- Play against the **Noble Engine** or another player on the same device.
- Choose easy, medium, or hard AI difficulty.
- Deterministic minimax search with alpha-beta pruning.
- Complete move validation, check, checkmate, stalemate, castling, en passant, and promotion.
- Draw handling for agreement, threefold repetition, and the fifty-move rule.
- Configurable player clocks and timeout victories.
- Click or drag pieces, with legal-target and last-move highlighting.
- Orbit controls, white/black/top camera presets, and optional turn-following camera movement.
- Move history navigation, undo, restart, resign, and draw controls.
- Captured-piece panels, sound cues, responsive layouts, and mobile-friendly controls.

## How it is built

```text
app/
├── components/ChessScene.tsx   Three.js scene, board, pieces, camera, and input
├── lib/chess/ChessEngine.ts    Rules, legal moves, history, and game status
├── lib/chess/ChessAI.ts        Evaluation, minimax, and alpha-beta pruning
├── lib/chess/types.ts          Shared engine and renderer types
├── page.tsx                    Game modes, clocks, UI state, and controls
└── globals.css                 Visual system and responsive layout
```

The `ChessEngine` owns the canonical game state. `ChessAI` receives engine state and returns a move without accessing the renderer. `ChessScene` translates the state into a 3D board and reports user interactions back to the page.

## Getting started

### Requirements

- Node.js 22.13 or newer
- npm
- A browser with WebGL support

```bash
git clone https://github.com/Mateeoow/3D-Chess-Game.git
cd 3D-Chess-Game
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Available commands

```bash
npm run dev      # Start the development server
npm run lint     # Run ESLint
npm run build    # Create a production build
npm run start    # Serve the production build
npm test         # Run the production-build check
```

## Deployment

Import the repository into [Vercel](https://vercel.com/) and keep the detected Next.js settings. The game requires no database, API key, or environment variable.

## What I practiced

- Separating domain logic from presentation code
- Modeling chess rules and reversible move history
- Designing a time-bounded minimax opponent
- Synchronizing React state with an imperative Three.js scene
- Making a dense game interface work across desktop and mobile

## License and attribution

This is an educational chess project by [Martin Gayem](https://github.com/Mateeoow). Chess is a public-domain game; the implementation and interface in this repository are original project work.
