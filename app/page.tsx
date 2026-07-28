"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChessScene } from "./components/ChessScene";
import { difficultyLabels, findBestMove, type Difficulty } from "./lib/chess/ChessAI";
import { ChessEngine, type Color, type Move, type PieceType, type PositionStatus } from "./lib/chess/ChessEngine";

type Mode = "ai" | "local";
type CameraPreset = "white" | "black" | "top";
const clockOptions = [
  { seconds: 0, label: "No timer" },
  { seconds: 60, label: "1 minute each" },
  { seconds: 180, label: "3 minutes each" },
  { seconds: 300, label: "5 minutes each" },
  { seconds: 600, label: "10 minutes each" },
  { seconds: 900, label: "15 minutes each" },
] as const;

const glyphs: Record<Color, Record<PieceType, string>> = {
  w: { k: "♔", q: "♕", r: "♖", b: "♗", n: "♘", p: "♙" },
  b: { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" },
};

const pieceNames: Record<PieceType, string> = { q: "Queen", r: "Rook", b: "Bishop", n: "Knight", p: "Pawn", k: "King" };

export default function Home() {
  const engine = useRef(new ChessEngine());
  const [state, setState] = useState(() => engine.current.state);
  const [selected, setSelected] = useState<number | null>(null);
  const [viewPly, setViewPly] = useState(0);
  const [mode, setMode] = useState<Mode>("ai");
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [camera, setCamera] = useState<CameraPreset>("white");
  const [sound, setSound] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [promotion, setPromotion] = useState<{ from: number; to: number } | null>(null);
  const [modalClosed, setModalClosed] = useState(false);
  const [gameResult, setGameResult] = useState<PositionStatus | null>(null);
  const [drawOffer, setDrawOffer] = useState<Color | null>(null);
  const [autoCamera, setAutoCamera] = useState(true);
  const [clockLimit, setClockLimit] = useState(0);
  const [clocks, setClocks] = useState<Record<Color, number>>({ w: 0, b: 0 });
  const clockTick = useRef(Date.now());

  const displayState = viewPly === engine.current.ply ? state : engine.current.snapshotAt(viewPly);
  const canPlay = viewPly === engine.current.ply && !state.status.gameOver && !thinking && (mode === "local" || state.turn === "w");
  const canOfferDraw = viewPly === engine.current.ply && !state.status.gameOver && !thinking;
  const legalTargets = useMemo(() => selected === null ? [] : engine.current.movesFrom(selected).map((move) => move.to), [selected, state]);

  const playTone = useCallback((kind: "move" | "capture" | "check" | "end") => {
    if (!sound || typeof window === "undefined") return;
    const AudioContextCtor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return;
    const context = new AudioContextCtor();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const settings = {
      move: [430, 0.05, "sine"],
      capture: [170, 0.1, "triangle"],
      check: [720, 0.13, "square"],
      end: [260, 0.35, "sine"],
    } as const;
    const [frequency, duration, wave] = settings[kind];
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(frequency, context.currentTime);
    if (kind === "check") oscillator.frequency.exponentialRampToValueAtTime(980, context.currentTime + duration);
    if (kind === "end") oscillator.frequency.exponentialRampToValueAtTime(150, context.currentTime + duration);
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.06, context.currentTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + duration + 0.04);
  }, [sound]);

  const syncFromEngine = useCallback((record?: ReturnType<ChessEngine["move"]>) => {
    const next = engine.current.state;
    setState(next);
    setViewPly(engine.current.ply);
    setSelected(null);
    setModalClosed(false);
    setGameResult(next.status.gameOver ? next.status : null);
    if (record) {
      setDrawOffer(null);
      playTone(record.capture ? "capture" : record.check ? "check" : "move");
      if (record.gameOver) window.setTimeout(() => playTone("end"), 170);
    }
  }, [playTone]);

  const commitMove = useCallback((move: Move) => {
    const record = engine.current.move(move);
    if (record) syncFromEngine(record);
  }, [syncFromEngine]);

  const requestMove = useCallback((from: number, to: number) => {
    if (!canPlay) return;
    const legal = engine.current.movesFrom(from).filter((move) => move.to === to);
    if (!legal.length) return;
    if (legal.some((move) => move.promotion)) {
      setPromotion({ from, to });
      return;
    }
    commitMove(legal[0]);
  }, [canPlay, commitMove]);

  const onSquareClick = useCallback((square: number) => {
    if (!canPlay) return;
    const piece = state.board[square];
    if (selected === null) {
      if (piece?.color === state.turn) setSelected(square);
      return;
    }
    if (square === selected) {
      setSelected(null);
      return;
    }
    const canMoveThere = engine.current.movesFrom(selected).some((move) => move.to === square);
    if (canMoveThere) requestMove(selected, square);
    else if (piece?.color === state.turn) setSelected(square);
    else setSelected(null);
  }, [canPlay, requestMove, selected, state.board, state.turn]);

  const onDragMove = useCallback((from: number, to: number) => {
    if (state.board[from]?.color !== state.turn) return;
    requestMove(from, to);
  }, [requestMove, state.board, state.turn]);

  useEffect(() => {
    if (!autoCamera || !state.lastMove) return;
    const nextView: CameraPreset = state.turn === "w" ? "white" : "black";
    if (camera === nextView) return;
    // Let the piece land before the viewpoint begins its gentler handoff.
    const handoff = window.setTimeout(() => setCamera(nextView), 170);
    return () => window.clearTimeout(handoff);
  }, [autoCamera, camera, state.lastMove, state.turn]);

  useEffect(() => {
    if (!clockLimit || state.status.gameOver) {
      clockTick.current = Date.now();
      return;
    }
    clockTick.current = Date.now();
    const interval = window.setInterval(() => {
      const now = Date.now();
      const elapsed = Math.max(0, (now - clockTick.current) / 1000);
      clockTick.current = now;
      if (!elapsed) return;
      setClocks((current) => ({ ...current, [state.turn]: Math.max(0, current[state.turn] - elapsed) }));
    }, 200);
    return () => window.clearInterval(interval);
  }, [clockLimit, state.status.gameOver, state.turn]);

  useEffect(() => {
    if (!clockLimit || state.status.gameOver || clocks[state.turn] > 0) return;
    if (engine.current.loseOnTime(state.turn)) {
      syncFromEngine();
      playTone("end");
    }
  }, [clockLimit, clocks, playTone, state.status.gameOver, state.turn, syncFromEngine]);

  useEffect(() => {
    if (mode !== "ai" || state.turn !== "b" || state.status.gameOver || viewPly !== engine.current.ply || thinking) return;
    setThinking(true);
    const started = Date.now();
    const move = findBestMove(engine.current.state, difficulty, 2750);
    const thinkingTime = (Date.now() - started) / 1000;
    if (clockLimit && clocks.b - thinkingTime <= 0) {
      setClocks((current) => ({ ...current, b: 0 }));
      engine.current.loseOnTime("b");
      syncFromEngine();
      playTone("end");
      setThinking(false);
      return;
    }
    if (clockLimit) setClocks((current) => ({ ...current, b: Math.max(0, current.b - thinkingTime) }));
    const record = move ? engine.current.move(move) : null;
    if (record) syncFromEngine(record);
    setThinking(false);
  }, [clockLimit, clocks.b, difficulty, mode, playTone, state, syncFromEngine, thinking, viewPly]);

  const restart = () => {
    engine.current.restart();
    setState(engine.current.state);
    setSelected(null);
    setViewPly(0);
    setPromotion(null);
    setThinking(false);
    setModalClosed(false);
    setGameResult(null);
    setDrawOffer(null);
    clockTick.current = Date.now();
    setClocks({ w: clockLimit, b: clockLimit });
  };

  const changeClockLimit = (seconds: number) => {
    setClockLimit(seconds);
    clockTick.current = Date.now();
    setClocks({ w: seconds, b: seconds });
  };

  const undo = () => {
    if (!engine.current.undo()) return;
    // In computer mode, roll back the completed response too so the player regains a meaningful choice.
    if (mode === "ai" && engine.current.state.turn === "b") engine.current.undo();
    setState(engine.current.state);
    setViewPly(engine.current.ply);
    setSelected(null);
    setThinking(false);
    setModalClosed(false);
    setGameResult(null);
    setDrawOffer(null);
  };

  const finishAgreedDraw = useCallback(() => {
    if (!engine.current.agreeDraw()) return;
    setDrawOffer(null);
    syncFromEngine();
    playTone("end");
  }, [playTone, syncFromEngine]);

  const offerDraw = () => {
    if (!canOfferDraw) return;
    if (mode === "ai" || (drawOffer && drawOffer !== state.turn)) {
      finishAgreedDraw();
      return;
    }
    setDrawOffer(state.turn);
  };

  const history = engine.current.history;
  const moveRows = Array.from({ length: Math.ceil(history.length / 2) }, (_, index) => ({
    number: index + 1,
    white: history[index * 2],
    black: history[index * 2 + 1],
    whitePly: index * 2 + 1,
    blackPly: index * 2 + 2,
  }));
  const statusCopy = state.status.gameOver
    ? state.status.reason === "checkmate" ? `${state.status.winner === "w" ? "Ivory" : "Ebony"} wins by checkmate` : state.status.reason === "timeout" ? `${state.status.winner === "w" ? "Ivory" : "Ebony"} wins on time` : state.status.reason === "agreement" ? "Draw agreed" : state.status.reason === "stalemate" ? "Draw by stalemate" : state.status.reason === "threefold" ? "Draw by threefold repetition" : "Draw by fifty-move rule"
    : thinking ? "Ebony is considering the position" : `${state.turn === "w" ? "Ivory" : "Ebony"} to move`;
  const playerName = (color: Color) => color === "w"
    ? mode === "ai" ? "You (Ivory)" : "Player One (Ivory)"
    : mode === "ai" ? "Noble Engine (Ebony)" : "Player Two (Ebony)";
  const winnerName = gameResult?.winner ? playerName(gameResult.winner) : null;
  const loserName = gameResult?.winner ? playerName(gameResult.winner === "w" ? "b" : "w") : null;
  const acceptingDraw = mode === "local" && drawOffer !== null && drawOffer !== state.turn;

  return (
    <main className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <header className="topbar">
        <div className="brand"><span className="brand-mark">♛</span><span><strong>NOBLE</strong><small>THREE DIMENSIONAL CHESS</small></span></div>
        <div className="top-actions">
          <button className="quiet-button" onClick={undo} disabled={history.length === 0} aria-label="Undo move">↶ <span>Undo</span></button>
          <button className="quiet-button" onClick={restart} aria-label="Restart game">↻ <span>Restart</span></button>
          <button className="quiet-button" onClick={offerDraw} disabled={!canOfferDraw} aria-label={acceptingDraw ? "Accept draw" : "Offer draw"}>½ <span>{acceptingDraw ? "Accept draw" : "Offer draw"}</span></button>
          <div className="settings-wrap">
            <button className="icon-button" onClick={() => setSettingsOpen((value) => !value)} aria-label="Open settings" aria-expanded={settingsOpen}>⚙</button>
            {settingsOpen && <section className="settings-panel">
              <p className="eyebrow">GAME SETTINGS</p>
              <label className="switch-row"><span>Sound</span><button className={`switch ${sound ? "on" : ""}`} onClick={() => setSound((value) => !value)} aria-label="Toggle sound"><i /></button></label>
              <label className="settings-label">Camera</label>
              <div className="segmented compact">
                {(["white", "black", "top"] as CameraPreset[]).map((angle) => <button key={angle} className={camera === angle ? "active" : ""} onClick={() => { setCamera(angle); setAutoCamera(false); }}>{angle === "top" ? "Top" : `${angle[0].toUpperCase()}${angle.slice(1)}`}</button>)}
              </div>
              <label className="switch-row camera-follow"><span>Follow turns</span><button className={`switch ${autoCamera ? "on" : ""}`} onClick={() => setAutoCamera((value) => !value)} aria-label="Toggle automatic turn camera"><i /></button></label>
              <label className="settings-label">Time per player</label>
              <select value={clockLimit} onChange={(event) => changeClockLimit(Number(event.target.value))}>
                {clockOptions.map(({ seconds, label }) => <option key={seconds} value={seconds}>{label}</option>)}
              </select>
              <label className="settings-label">Computer strength</label>
              <select value={difficulty} onChange={(event) => setDifficulty(event.target.value as Difficulty)}>
                {Object.entries(difficultyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </section>}
          </div>
        </div>
      </header>

      <section className="game-layout">
        <aside className="left-rail">
          <div className="mode-card panel">
            <p className="eyebrow">PLAY MODE</p>
            <div className="segmented">
              <button className={mode === "ai" ? "active" : ""} onClick={() => { setMode("ai"); restart(); }}>vs Computer</button>
              <button className={mode === "local" ? "active" : ""} onClick={() => { setMode("local"); restart(); }}>Two Players</button>
            </div>
            {mode === "ai" && <div className="difficulty-row"><span>Difficulty</span><select value={difficulty} onChange={(event) => setDifficulty(event.target.value as Difficulty)}>{Object.entries(difficultyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>}
          </div>
          <div className="player-card panel dark-player">
            <div className="player-name"><span className="piece-avatar ebony">♚</span><span><strong>{mode === "ai" ? "Noble Engine" : "Player Two"}</strong><small>{thinking ? "Thinking…" : "Ebony pieces"}</small></span>{state.turn === "b" && !state.status.gameOver && <i className="turn-dot" />}</div>
            {clockLimit > 0 && <Clock color="b" seconds={clocks.b} active={state.turn === "b" && !state.status.gameOver} />}
            <Captured color="b" pieces={displayState.captured.b} />
          </div>
          <div className="scene-note"><span>⌘</span> Drag pieces or tap squares to move</div>
        </aside>

        <section className="board-column">
          <div className="board-status">
            <span className={`status-orb ${state.status.check ? "danger" : thinking ? "thinking" : ""}`} />
            <div><strong>{statusCopy}</strong><small>{viewPly === engine.current.ply ? state.status.check && !state.status.gameOver ? "King is in check" : "Live board" : `Reviewing move ${viewPly}`}</small></div>
            {viewPly !== engine.current.ply && <button className="return-live" onClick={() => setViewPly(engine.current.ply)}>Return to live</button>}
            {gameResult && modalClosed && <button className="return-live" onClick={() => setModalClosed(false)}>Show result</button>}
          </div>
          {drawOffer && !gameResult && mode === "local" && <div className="draw-offer"><span>{playerName(drawOffer)} offered a draw.</span>{acceptingDraw ? <><button onClick={finishAgreedDraw}>Accept draw</button><button className="draw-decline" onClick={() => setDrawOffer(null)}>Decline</button></> : <small>Waiting for the other player.</small>}</div>}
          <div className="board-frame">
            <ChessScene state={displayState} selected={viewPly === engine.current.ply ? selected : null} legalTargets={viewPly === engine.current.ply ? legalTargets : []} cameraPreset={camera} animate={viewPly === engine.current.ply} onSquareClick={onSquareClick} onDragMove={onDragMove} onCameraInteraction={() => setAutoCamera(false)} />
            <div className="rank-labels"><span>8</span><span>7</span><span>6</span><span>5</span><span>4</span><span>3</span><span>2</span><span>1</span></div>
            <div className="file-labels"><span>a</span><span>b</span><span>c</span><span>d</span><span>e</span><span>f</span><span>g</span><span>h</span></div>
          </div>
          {clockLimit > 0 && <div className="mobile-clocks"><Clock color="b" seconds={clocks.b} active={state.turn === "b" && !state.status.gameOver} /><Clock color="w" seconds={clocks.w} active={state.turn === "w" && !state.status.gameOver} /></div>}
          <div className="mobile-capture"><Captured color="w" pieces={displayState.captured.w} /><Captured color="b" pieces={displayState.captured.b} /></div>
        </section>

        <aside className="right-rail">
          <div className="history-card panel">
            <div className="panel-heading"><span><p className="eyebrow">GAME LOG</p><strong>Move history</strong></span><span className="move-count">{history.length} PLY</span></div>
            <div className="history-list">
              {!moveRows.length && <p className="empty-history">Your game notation will appear here.</p>}
              {moveRows.map((row) => <div className="move-row" key={row.number}>
                <span className="move-number">{row.number}</span>
                <button className={viewPly === row.whitePly ? "viewed" : ""} onClick={() => { setViewPly(row.whitePly); setSelected(null); }}>{row.white?.san}</button>
                <button className={viewPly === row.blackPly ? "viewed" : ""} onClick={() => { if (row.black) { setViewPly(row.blackPly); setSelected(null); } }} disabled={!row.black}>{row.black?.san ?? ""}</button>
              </div>)}
            </div>
          </div>
          <div className="player-card panel ivory-player">
            <div className="player-name"><span className="piece-avatar ivory">♔</span><span><strong>{mode === "ai" ? "You" : "Player One"}</strong><small>Ivory pieces</small></span>{state.turn === "w" && !state.status.gameOver && <i className="turn-dot" />}</div>
            {clockLimit > 0 && <Clock color="w" seconds={clocks.w} active={state.turn === "w" && !state.status.gameOver} />}
            <Captured color="w" pieces={displayState.captured.w} />
          </div>
          <div className="help-card"><strong>Board controls</strong><span>Orbit · scroll to zoom · drag any piece to move</span></div>
        </aside>
      </section>

      {promotion && <div className="overlay"><section className="promotion-dialog" role="dialog" aria-modal="true" aria-label="Choose promotion piece"><p className="eyebrow">PROMOTION</p><h2>Choose your new piece</h2><p>Your pawn has reached the final rank.</p><div className="promotion-choices">{(["q", "r", "b", "n"] as PieceType[]).map((type) => <button key={type} onClick={() => { commitMove({ from: promotion.from, to: promotion.to, promotion: type as "q" | "r" | "b" | "n" }); setPromotion(null); }}><span>{glyphs[state.turn][type]}</span>{pieceNames[type]}</button>)}</div></section></div>}
      {gameResult && !modalClosed && <div className="overlay"><section className="gameover-dialog" role="dialog" aria-modal="true" aria-label="Game result"><span className="victory-mark">{gameResult.reason === "checkmate" || gameResult.reason === "timeout" ? "♛" : "½"}</span><p className="eyebrow">GAME COMPLETE</p><h2>{gameResult.reason === "checkmate" ? `${winnerName} wins` : gameResult.reason === "timeout" ? `${winnerName} wins on time` : gameResult.reason === "agreement" ? "Draw agreed" : "A drawn game"}</h2>{gameResult.reason === "checkmate" || gameResult.reason === "timeout" ? <div className="result-summary"><p><strong>Winner</strong><span>{winnerName}</span></p><p><strong>Loser</strong><span>{loserName}</span></p><small>{gameResult.reason === "timeout" ? "Time out — the opponent's clock reached zero." : "Checkmate — the opposing king has no legal escape."}</small></div> : <p>{gameResult.reason === "agreement" ? "Both sides agreed to end this game in a draw." : gameResult.reason === "stalemate" ? "Stalemate — no legal moves remain." : gameResult.reason === "threefold" ? "Draw by threefold repetition." : "Draw by the fifty-move rule."}</p>}<div className="dialog-actions"><button className="primary-button" onClick={restart}>Play again</button><button className="quiet-button" onClick={() => setModalClosed(true)}>Review board</button></div></section></div>}
    </main>
  );
}

function Captured({ color, pieces }: { color: Color; pieces: PieceType[] }) {
  return <div className="captured"><span>Captured {color === "w" ? "Ivory" : "Ebony"}</span><div>{pieces.length ? pieces.map((piece, index) => <i key={`${piece}-${index}`}>{glyphs[color][piece]}</i>) : <em>—</em>}</div></div>;
}

function Clock({ color, seconds, active }: { color: Color; seconds: number; active: boolean }) {
  const remaining = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(remaining / 60);
  const secs = String(remaining % 60).padStart(2, "0");
  return <div className={`player-clock ${active ? "active" : ""} ${remaining <= 30 ? "low" : ""}`}><span>{color === "w" ? "Ivory clock" : "Ebony clock"}</span><strong>{minutes}:{secs}</strong></div>;
}
