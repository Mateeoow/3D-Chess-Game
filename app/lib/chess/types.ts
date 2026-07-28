export type Color = "w" | "b";
export type PieceType = "p" | "n" | "b" | "r" | "q" | "k";

export interface Piece {
  color: Color;
  type: PieceType;
}

export type Board = Array<Piece | null>;
export type PromotionPiece = "q" | "r" | "b" | "n";

export interface Move {
  from: number;
  to: number;
  promotion?: PromotionPiece;
  castle?: "K" | "Q" | "k" | "q";
  enPassant?: boolean;
}

export interface PositionStatus {
  check: boolean;
  gameOver: boolean;
  winner?: Color;
  reason?: "checkmate" | "stalemate" | "threefold" | "fifty-move" | "agreement" | "timeout";
}

export interface EngineState {
  board: Board;
  turn: Color;
  castling: string;
  enPassant: number | null;
  halfmoveClock: number;
  fullmove: number;
  lastMove: Pick<Move, "from" | "to"> | null;
  captured: Record<Color, PieceType[]>;
  repetitions: Record<string, number>;
  status: PositionStatus;
}

export interface MoveRecord {
  move: Move;
  san: string;
  color: Color;
  capture: Piece | null;
  check: boolean;
  gameOver: boolean;
}

export interface TimelineEntry {
  state: EngineState;
  record?: MoveRecord;
}
