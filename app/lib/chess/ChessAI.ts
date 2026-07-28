import { applyMove, isInCheck, legalMoves } from "./ChessEngine";
import type { Color, EngineState, Move, PieceType } from "./types";

export type Difficulty = "easy" | "medium" | "hard";

export const difficultyLabels: Record<Difficulty, string> = {
  easy: "Easy · depth 2",
  medium: "Balanced · depth 3",
  hard: "Master · depth 4",
};

const values: Record<PieceType, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20_000 };

// Classic piece-square tables add a little positional awareness to the deeper setting.
const tables: Partial<Record<PieceType, number[]>> = {
  p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 27, 27, 10, 5, 5, 0, 0, 0, 24, 24, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -25, -25, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 5, 5, 0, -20, -40, -30, 5, 10, 15, 15, 10, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 10, 15, 15, 10, 0, -30, -40, -20, 0, 0, 0, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 5, 0, 0, 0, 0, 5, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 0, 0, 0, 0, 0, 0, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  r: [0, 0, 0, 5, 5, 0, 0, 0, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 5, 10, 10, 10, 10, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
};

function tableSquare(square: number, color: Color) {
  return color === "w" ? square : (7 - Math.floor(square / 8)) * 8 + (square % 8);
}

function evaluate(state: EngineState, perspective: Color, useTables: boolean) {
  let score = 0;
  state.board.forEach((piece, square) => {
    if (!piece) return;
    const positional = useTables ? (tables[piece.type]?.[tableSquare(square, piece.color)] ?? 0) : 0;
    const value = values[piece.type] + positional;
    score += piece.color === perspective ? value : -value;
  });
  return score;
}

function moveOrder(state: EngineState, moves: Move[]) {
  return [...moves].sort((a, b) => {
    const aCapture = state.board[a.to]?.type ? values[state.board[a.to]!.type] : a.enPassant ? values.p : 0;
    const bCapture = state.board[b.to]?.type ? values[state.board[b.to]!.type] : b.enPassant ? values.p : 0;
    return bCapture + (b.promotion ? values[b.promotion] : 0) - aCapture - (a.promotion ? values[a.promotion] : 0);
  });
}

interface SearchContext {
  deadline: number;
  stopped: boolean;
}

function minimax(state: EngineState, depth: number, alpha: number, beta: number, perspective: Color, useTables: boolean, context: SearchContext): number {
  // Check at every branch so even the deepest setting yields before the UI feels stuck.
  if (Date.now() >= context.deadline) {
    context.stopped = true;
    return evaluate(state, perspective, useTables);
  }
  if (state.halfmoveClock >= 100) return 0;
  const moves = legalMoves(state);
  if (moves.length === 0) return isInCheck(state, state.turn) ? (state.turn === perspective ? -100_000 - depth : 100_000 + depth) : 0;
  if (depth === 0) return evaluate(state, perspective, useTables);

  const maximizing = state.turn === perspective;
  if (maximizing) {
    let best = -Infinity;
    for (const move of moveOrder(state, moves)) {
      best = Math.max(best, minimax(applyMove(state, move).state, depth - 1, alpha, beta, perspective, useTables, context));
      if (context.stopped) break;
      alpha = Math.max(alpha, best);
      if (beta <= alpha) break;
    }
    return best;
  }
  let best = Infinity;
  for (const move of moveOrder(state, moves)) {
    best = Math.min(best, minimax(applyMove(state, move).state, depth - 1, alpha, beta, perspective, useTables, context));
    if (context.stopped) break;
    beta = Math.min(beta, best);
    if (beta <= alpha) break;
  }
  return best;
}

/** Deterministic minimax AI with alpha-beta pruning. It operates only on engine state, never the renderer. */
export function findBestMove(state: EngineState, difficulty: Difficulty, maxMilliseconds = 2750): Move | null {
  const depth = difficulty === "easy" ? 2 : difficulty === "medium" ? 3 : 4;
  const useTables = difficulty === "hard";
  const candidates = moveOrder(state, legalMoves(state));
  const context: SearchContext = { deadline: Date.now() + maxMilliseconds, stopped: false };
  // Always retain a legal fallback, even if the deadline is reached in the first search branch.
  let bestMove: Move | null = candidates[0] ?? null;
  let bestScore = -Infinity;
  let alpha = -Infinity;
  for (const move of candidates) {
    if (Date.now() >= context.deadline) break;
    const score = minimax(applyMove(state, move).state, depth - 1, alpha, Infinity, state.turn, useTables, context);
    if (context.stopped) break;
    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
    alpha = Math.max(alpha, bestScore);
  }
  return bestMove;
}
