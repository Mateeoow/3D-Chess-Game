import type {
  Board,
  Color,
  EngineState,
  Move,
  MoveRecord,
  Piece,
  PieceType,
  PositionStatus,
  PromotionPiece,
  TimelineEntry,
} from "./types";

export type { Board, Color, EngineState, Move, MoveRecord, Piece, PieceType, PositionStatus, PromotionPiece } from "./types";

const files = "abcdefgh";
const promotionPieces: PromotionPiece[] = ["q", "r", "b", "n"];
const knightOffsets = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const kingOffsets = [[1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1]];
const bishopDirs = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
const rookDirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export const opposite = (color: Color): Color => (color === "w" ? "b" : "w");
export const squareName = (square: number) => `${files[square % 8]}${Math.floor(square / 8) + 1}`;
export const squareIndex = (name: string) => (name.charCodeAt(0) - 97) + (Number(name[1]) - 1) * 8;
export const fileOf = (square: number) => square % 8;
export const rankOf = (square: number) => Math.floor(square / 8);

const onBoard = (file: number, rank: number) => file >= 0 && file < 8 && rank >= 0 && rank < 8;
const at = (file: number, rank: number) => rank * 8 + file;

function cloneBoard(board: Board): Board {
  return board.map((piece) => (piece ? { ...piece } : null));
}

export function cloneState(state: EngineState): EngineState {
  return {
    ...state,
    board: cloneBoard(state.board),
    captured: { w: [...state.captured.w], b: [...state.captured.b] },
    repetitions: { ...state.repetitions },
    status: { ...state.status },
    lastMove: state.lastMove ? { ...state.lastMove } : null,
  };
}

export function createInitialState(): EngineState {
  const board: Board = Array(64).fill(null);
  const back: PieceType[] = ["r", "n", "b", "q", "k", "b", "n", "r"];
  for (let file = 0; file < 8; file += 1) {
    board[at(file, 0)] = { color: "w", type: back[file] };
    board[at(file, 1)] = { color: "w", type: "p" };
    board[at(file, 6)] = { color: "b", type: "p" };
    board[at(file, 7)] = { color: "b", type: back[file] };
  }
  return {
    board,
    turn: "w",
    castling: "KQkq",
    enPassant: null,
    halfmoveClock: 0,
    fullmove: 1,
    lastMove: null,
    captured: { w: [], b: [] },
    repetitions: {},
    status: { check: false, gameOver: false },
  };
}

/** Returns whether a square is attacked; this deliberately does not use legal moves so pinned pieces still attack. */
export function isSquareAttacked(board: Board, square: number, byColor: Color): boolean {
  const targetFile = fileOf(square);
  const targetRank = rankOf(square);

  for (let from = 0; from < 64; from += 1) {
    const piece = board[from];
    if (!piece || piece.color !== byColor) continue;
    const file = fileOf(from);
    const rank = rankOf(from);
    const df = targetFile - file;
    const dr = targetRank - rank;

    if (piece.type === "p") {
      const direction = piece.color === "w" ? 1 : -1;
      if (dr === direction && Math.abs(df) === 1) return true;
    } else if (piece.type === "n") {
      if ((Math.abs(df) === 1 && Math.abs(dr) === 2) || (Math.abs(df) === 2 && Math.abs(dr) === 1)) return true;
    } else if (piece.type === "k") {
      if (Math.max(Math.abs(df), Math.abs(dr)) === 1) return true;
    } else {
      const diagonal = Math.abs(df) === Math.abs(dr) && df !== 0;
      const straight = (df === 0) !== (dr === 0);
      const canSlide = (piece.type === "b" && diagonal) || (piece.type === "r" && straight) || (piece.type === "q" && (diagonal || straight));
      if (!canSlide) continue;
      const stepFile = Math.sign(df);
      const stepRank = Math.sign(dr);
      let f = file + stepFile;
      let r = rank + stepRank;
      let blocked = false;
      while (f !== targetFile || r !== targetRank) {
        if (board[at(f, r)]) {
          blocked = true;
          break;
        }
        f += stepFile;
        r += stepRank;
      }
      if (!blocked) return true;
    }
  }
  return false;
}

export function findKing(board: Board, color: Color): number {
  return board.findIndex((piece) => piece?.color === color && piece.type === "k");
}

export function isInCheck(state: Pick<EngineState, "board">, color: Color): boolean {
  const king = findKing(state.board, color);
  return king !== -1 && isSquareAttacked(state.board, king, opposite(color));
}

function addPawnMove(moves: Move[], from: number, to: number, color: Color, extras: Partial<Move> = {}) {
  if (rankOf(to) === (color === "w" ? 7 : 0)) {
    promotionPieces.forEach((promotion) => moves.push({ from, to, promotion, ...extras }));
  } else {
    moves.push({ from, to, ...extras });
  }
}

/** Pseudo moves obey movement rules; king safety is filtered separately by legalMoves. */
export function pseudoMoves(state: EngineState, color: Color = state.turn): Move[] {
  const moves: Move[] = [];
  const { board } = state;
  for (let from = 0; from < 64; from += 1) {
    const piece = board[from];
    if (!piece || piece.color !== color) continue;
    const file = fileOf(from);
    const rank = rankOf(from);

    if (piece.type === "p") {
      const direction = color === "w" ? 1 : -1;
      const startRank = color === "w" ? 1 : 6;
      const nextRank = rank + direction;
      if (onBoard(file, nextRank) && !board[at(file, nextRank)]) {
        addPawnMove(moves, from, at(file, nextRank), color);
        const twoRank = rank + direction * 2;
        if (rank === startRank && !board[at(file, twoRank)]) moves.push({ from, to: at(file, twoRank) });
      }
      for (const fileDelta of [-1, 1]) {
        const targetFile = file + fileDelta;
        if (!onBoard(targetFile, nextRank)) continue;
        const target = at(targetFile, nextRank);
        if (board[target] && board[target]?.color !== color) addPawnMove(moves, from, target, color);
        // The en-passant target is the empty square behind the pawn that just advanced two squares.
        if (state.enPassant === target) addPawnMove(moves, from, target, color, { enPassant: true });
      }
    }

    if (piece.type === "n" || piece.type === "k") {
      const offsets = piece.type === "n" ? knightOffsets : kingOffsets;
      for (const [df, dr] of offsets) {
        const targetFile = file + df;
        const targetRank = rank + dr;
        if (!onBoard(targetFile, targetRank)) continue;
        const target = at(targetFile, targetRank);
        if (!board[target] || board[target]?.color !== color) moves.push({ from, to: target });
      }
    }

    if (piece.type === "b" || piece.type === "r" || piece.type === "q") {
      const directions = piece.type === "b" ? bishopDirs : piece.type === "r" ? rookDirs : [...bishopDirs, ...rookDirs];
      for (const [df, dr] of directions) {
        let targetFile = file + df;
        let targetRank = rank + dr;
        while (onBoard(targetFile, targetRank)) {
          const target = at(targetFile, targetRank);
          if (!board[target]) moves.push({ from, to: target });
          else {
            if (board[target]?.color !== color) moves.push({ from, to: target });
            break;
          }
          targetFile += df;
          targetRank += dr;
        }
      }
    }

    if (piece.type === "k") {
      const homeRank = color === "w" ? 0 : 7;
      const opponent = opposite(color);
      if (from !== at(4, homeRank) || isSquareAttacked(board, from, opponent)) continue;
      const rightKing = color === "w" ? "K" : "k";
      const rightQueen = color === "w" ? "Q" : "q";
      const rookKing = at(7, homeRank);
      const rookQueen = at(0, homeRank);
      // Castling requires empty transit squares and neither the crossing nor landing square may be attacked.
      if (
        state.castling.includes(rightKing) &&
        board[rookKing]?.color === color && board[rookKing]?.type === "r" &&
        !board[at(5, homeRank)] && !board[at(6, homeRank)] &&
        !isSquareAttacked(board, at(5, homeRank), opponent) && !isSquareAttacked(board, at(6, homeRank), opponent)
      ) moves.push({ from, to: at(6, homeRank), castle: rightKing as Move["castle"] });
      if (
        state.castling.includes(rightQueen) &&
        board[rookQueen]?.color === color && board[rookQueen]?.type === "r" &&
        !board[at(1, homeRank)] && !board[at(2, homeRank)] && !board[at(3, homeRank)] &&
        !isSquareAttacked(board, at(3, homeRank), opponent) && !isSquareAttacked(board, at(2, homeRank), opponent)
      ) moves.push({ from, to: at(2, homeRank), castle: rightQueen as Move["castle"] });
    }
  }
  return moves;
}

function removeRights(rights: string, ...toRemove: string[]) {
  return rights.split("").filter((right) => !toRemove.includes(right)).join("");
}

/** Applies a move without validating it or calculating game status. Kept pure for AI search. */
export function applyMove(state: EngineState, move: Move): { state: EngineState; capture: Piece | null } {
  const next = cloneState(state);
  const moving = next.board[move.from];
  if (!moving) throw new Error("Cannot move an empty square");

  const capturedSquare = move.enPassant ? move.to + (moving.color === "w" ? -8 : 8) : move.to;
  const capture = next.board[capturedSquare];
  next.board[move.from] = null;
  if (capture) {
    next.board[capturedSquare] = null;
    next.captured[capture.color].push(capture.type);
  }

  next.board[move.to] = { ...moving, type: move.promotion ?? moving.type };

  if (move.castle) {
    const rank = moving.color === "w" ? 0 : 7;
    const rookFrom = move.castle.toLowerCase() === "k" ? at(7, rank) : at(0, rank);
    const rookTo = move.castle.toLowerCase() === "k" ? at(5, rank) : at(3, rank);
    next.board[rookTo] = next.board[rookFrom];
    next.board[rookFrom] = null;
  }

  if (moving.type === "k") next.castling = removeRights(next.castling, moving.color === "w" ? "K" : "k", moving.color === "w" ? "Q" : "q");
  if (moving.type === "r") {
    if (move.from === 0) next.castling = removeRights(next.castling, "Q");
    if (move.from === 7) next.castling = removeRights(next.castling, "K");
    if (move.from === 56) next.castling = removeRights(next.castling, "q");
    if (move.from === 63) next.castling = removeRights(next.castling, "k");
  }
  if (capture?.type === "r") {
    if (capturedSquare === 0) next.castling = removeRights(next.castling, "Q");
    if (capturedSquare === 7) next.castling = removeRights(next.castling, "K");
    if (capturedSquare === 56) next.castling = removeRights(next.castling, "q");
    if (capturedSquare === 63) next.castling = removeRights(next.castling, "k");
  }

  next.enPassant = moving.type === "p" && Math.abs(move.to - move.from) === 16
    ? move.from + (moving.color === "w" ? 8 : -8)
    : null;
  next.halfmoveClock = moving.type === "p" || capture ? 0 : next.halfmoveClock + 1;
  next.fullmove = state.fullmove + (moving.color === "b" ? 1 : 0);
  next.turn = opposite(moving.color);
  next.lastMove = { from: move.from, to: move.to };
  next.status = { check: false, gameOver: false };
  return { state: next, capture };
}

export function legalMoves(state: EngineState, color: Color = state.turn): Move[] {
  return pseudoMoves(state, color).filter((move) => {
    const simulated = applyMove({ ...state, turn: color }, move).state;
    return !isInCheck(simulated, color);
  });
}

/** Position identity intentionally includes en passant only when a capture is actually available. */
export function positionKey(state: EngineState): string {
  const pieces = state.board.map((piece) => piece ? (piece.color === "w" ? piece.type.toUpperCase() : piece.type) : ".").join("");
  const enPassantIsRelevant = state.enPassant !== null && legalMoves(state).some((move) => move.enPassant);
  return `${pieces}|${state.turn}|${state.castling || "-"}|${enPassantIsRelevant ? squareName(state.enPassant!) : "-"}`;
}

export function calculateStatus(state: EngineState): PositionStatus {
  const check = isInCheck(state, state.turn);
  const moves = legalMoves(state);
  if (moves.length === 0) {
    if (check) return { check: true, gameOver: true, winner: opposite(state.turn), reason: "checkmate" };
    return { check: false, gameOver: true, reason: "stalemate" };
  }
  if (state.halfmoveClock >= 100) return { check, gameOver: true, reason: "fifty-move" };
  if ((state.repetitions[positionKey(state)] ?? 0) >= 3) return { check, gameOver: true, reason: "threefold" };
  return { check, gameOver: false };
}

function moveNotation(state: EngineState, move: Move, allLegal: Move[]): string {
  const piece = state.board[move.from]!;
  if (move.castle) return move.castle.toLowerCase() === "k" ? "O-O" : "O-O-O";
  const capture = Boolean(state.board[move.to] || move.enPassant);
  const sameTarget = allLegal.filter((candidate) => candidate.from !== move.from && candidate.to === move.to && state.board[candidate.from]?.type === piece.type);
  let disambiguation = "";
  if (piece.type !== "p" && sameTarget.length) {
    const sameFile = sameTarget.some((candidate) => fileOf(candidate.from) === fileOf(move.from));
    const sameRank = sameTarget.some((candidate) => rankOf(candidate.from) === rankOf(move.from));
    disambiguation = !sameFile ? files[fileOf(move.from)] : !sameRank ? String(rankOf(move.from) + 1) : squareName(move.from);
  }
  const prefix = piece.type === "p" ? (capture ? files[fileOf(move.from)] : "") : piece.type.toUpperCase() + disambiguation;
  let notation = `${prefix}${capture ? "x" : ""}${squareName(move.to)}`;
  if (move.promotion) notation += `=${move.promotion.toUpperCase()}`;
  const future = applyMove(state, move).state;
  if (isInCheck(future, future.turn)) notation += legalMoves(future).length === 0 ? "#" : "+";
  return notation;
}

export class ChessEngine {
  private timeline: TimelineEntry[];
  private records: MoveRecord[] = [];

  constructor() {
    const state = createInitialState();
    state.repetitions[positionKey(state)] = 1;
    state.status = calculateStatus(state);
    this.timeline = [{ state }];
  }

  get state(): EngineState {
    return cloneState(this.timeline[this.timeline.length - 1].state);
  }

  get history(): MoveRecord[] {
    return this.records.map((record) => ({ ...record, move: { ...record.move }, capture: record.capture ? { ...record.capture } : null }));
  }

  get ply(): number { return this.records.length; }

  snapshotAt(ply: number): EngineState {
    return cloneState(this.timeline[Math.max(0, Math.min(ply, this.timeline.length - 1))].state);
  }

  movesFrom(square: number): Move[] {
    const state = this.timeline[this.timeline.length - 1].state;
    return legalMoves(state).filter((move) => move.from === square);
  }

  move(input: Move): MoveRecord | null {
    const current = this.timeline[this.timeline.length - 1].state;
    if (current.status.gameOver) return null;
    const requestedPromotion = input.promotion ?? "q";
    const move = legalMoves(current).find((candidate) =>
      candidate.from === input.from && candidate.to === input.to && (candidate.promotion ?? "q") === requestedPromotion,
    );
    if (!move) return null;
    const san = moveNotation(current, move, legalMoves(current));
    const result = applyMove(current, move);
    const next = result.state;
    const key = positionKey(next);
    next.repetitions[key] = (next.repetitions[key] ?? 0) + 1;
    next.status = calculateStatus(next);
    const record: MoveRecord = { move: { ...move }, san, color: current.turn, capture: result.capture, check: next.status.check, gameOver: next.status.gameOver };
    this.records.push(record);
    this.timeline.push({ state: next, record });
    return { ...record, move: { ...record.move }, capture: record.capture ? { ...record.capture } : null };
  }

  undo(): boolean {
    if (this.timeline.length <= 1) return false;
    this.timeline.pop();
    this.records.pop();
    return true;
  }

  /** Ends the current game as an agreed draw without altering the board or move history. */
  agreeDraw(): boolean {
    const current = this.timeline[this.timeline.length - 1].state;
    if (current.status.gameOver) return false;
    current.status = { check: isInCheck(current, current.turn), gameOver: true, reason: "agreement" };
    return true;
  }

  /** Ends the game when a player's configured clock reaches zero. */
  loseOnTime(loser: Color): boolean {
    const current = this.timeline[this.timeline.length - 1].state;
    if (current.status.gameOver) return false;
    current.status = {
      check: isInCheck(current, current.turn),
      gameOver: true,
      winner: opposite(loser),
      reason: "timeout",
    };
    return true;
  }

  restart() {
    const fresh = createInitialState();
    fresh.repetitions[positionKey(fresh)] = 1;
    fresh.status = calculateStatus(fresh);
    this.timeline = [{ state: fresh }];
    this.records = [];
  }
}
