"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Color, EngineState, Piece, PieceType } from "@/app/lib/chess/ChessEngine";

type CameraPreset = "white" | "black" | "top";

interface ChessSceneProps {
  state: EngineState;
  selected: number | null;
  legalTargets: number[];
  cameraPreset: CameraPreset;
  animate: boolean;
  onSquareClick: (square: number) => void;
  onDragMove: (from: number, to: number) => void;
  onCameraInteraction: () => void;
}

const pieceHeight: Record<PieceType, number> = { p: 0.98, n: 1.25, b: 1.35, r: 1.16, q: 1.5, k: 1.65 };
const file = (square: number) => square % 8;
const rank = (square: number) => Math.floor(square / 8);
const squarePosition = (square: number) => new THREE.Vector3(file(square) - 3.5, 0.22, rank(square) - 3.5);

function makeGrainTexture(light: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = light ? "#c89153" : "#4b2618";
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 3) {
    const wave = Math.sin(y * 0.19) * 9 + Math.sin(y * 0.047) * 14;
    ctx.strokeStyle = light ? `rgba(79, 42, 18, ${0.055 + Math.abs(Math.sin(y)) * 0.06})` : `rgba(7, 3, 2, ${0.08 + Math.abs(Math.sin(y)) * 0.08})`;
    ctx.lineWidth = 1 + Math.random() * 1.4;
    ctx.beginPath();
    ctx.moveTo(-12, y + wave);
    ctx.bezierCurveTo(68, y - wave, 160, y + wave * 1.3, 268, y - wave * 0.7);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.1, 1.1);
  texture.anisotropy = 4;
  return texture;
}

function addMesh(group: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material, y: number, scale = 1) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = y;
  mesh.scale.setScalar(scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function createPiece(piece: Piece, ivory: THREE.Material, ebony: THREE.Material) {
  const group = new THREE.Group();
  const material = piece.color === "w" ? ivory : ebony;
  const base = new THREE.CylinderGeometry(0.34, 0.42, 0.1, 48);
  addMesh(group, base, material, 0.05);
  addMesh(group, new THREE.TorusGeometry(0.31, 0.048, 10, 40), material, 0.11);

  if (piece.type === "p") {
    addMesh(group, new THREE.CylinderGeometry(0.17, 0.27, 0.34, 36), material, 0.29);
    addMesh(group, new THREE.SphereGeometry(0.21, 32, 20), material, 0.62);
  }
  if (piece.type === "r") {
    addMesh(group, new THREE.CylinderGeometry(0.25, 0.3, 0.58, 40), material, 0.38);
    addMesh(group, new THREE.CylinderGeometry(0.34, 0.34, 0.16, 40), material, 0.75);
    for (let i = 0; i < 6; i += 1) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.16, 0.13), material);
      const a = (i / 6) * Math.PI * 2;
      tooth.position.set(Math.cos(a) * 0.27, 0.88, Math.sin(a) * 0.27);
      tooth.castShadow = true;
      group.add(tooth);
    }
  }
  if (piece.type === "n") {
    addMesh(group, new THREE.CylinderGeometry(0.18, 0.28, 0.36, 36), material, 0.28);
    const neck = addMesh(group, new THREE.CapsuleGeometry(0.16, 0.52, 7, 18), material, 0.62);
    neck.rotation.z = -0.36;
    neck.position.x = 0.08;
    const head = addMesh(group, new THREE.SphereGeometry(0.21, 24, 16), material, 1.01);
    head.position.x = 0.2;
    addMesh(group, new THREE.ConeGeometry(0.11, 0.36, 4), material, 1.19).rotation.z = -0.45;
  }
  if (piece.type === "b") {
    addMesh(group, new THREE.CylinderGeometry(0.16, 0.29, 0.52, 40), material, 0.36);
    addMesh(group, new THREE.SphereGeometry(0.19, 28, 18), material, 0.73);
    addMesh(group, new THREE.ConeGeometry(0.18, 0.4, 36), material, 0.99);
  }
  if (piece.type === "q") {
    addMesh(group, new THREE.CylinderGeometry(0.16, 0.3, 0.62, 40), material, 0.4);
    addMesh(group, new THREE.TorusGeometry(0.26, 0.05, 9, 36), material, 0.78);
    addMesh(group, new THREE.SphereGeometry(0.18, 28, 18), material, 1.02);
    for (let i = 0; i < 5; i += 1) {
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.07, 18, 12), material);
      const a = (i / 5) * Math.PI * 2;
      crown.position.set(Math.cos(a) * 0.23, 1.04, Math.sin(a) * 0.23);
      crown.castShadow = true;
      group.add(crown);
    }
  }
  if (piece.type === "k") {
    addMesh(group, new THREE.CylinderGeometry(0.16, 0.3, 0.72, 40), material, 0.44);
    addMesh(group, new THREE.SphereGeometry(0.17, 28, 18), material, 0.89);
    const crossA = addMesh(group, new THREE.BoxGeometry(0.08, 0.38, 0.08), material, 1.18);
    const crossB = addMesh(group, new THREE.BoxGeometry(0.3, 0.08, 0.08), material, 1.24);
    crossA.castShadow = crossB.castShadow = true;
  }
  group.userData = { piece, height: pieceHeight[piece.type] };
  return group;
}

export function ChessScene({ state, selected, legalTargets, cameraPreset, animate, onSquareClick, onDragMove, onCameraInteraction }: ChessSceneProps) {
  const host = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onSquareClick, onDragMove, onCameraInteraction });
  const world = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    squares: THREE.Object3D[];
    pieceLayer: THREE.Group;
    pieceRevision: number;
    highlights: THREE.Group;
    ivory: THREE.Material;
    ebony: THREE.Material;
    previous: EngineState | null;
    cameraTween: { start: THREE.Vector3; end: THREE.Vector3; fromTarget: THREE.Vector3; toTarget: THREE.Vector3; started: number } | null;
  } | null>(null);

  useEffect(() => { callbacks.current = { onSquareClick, onDragMove, onCameraInteraction }; }, [onSquareClick, onDragMove, onCameraInteraction]);

  useEffect(() => {
    if (!host.current) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#16131a");
    scene.fog = new THREE.Fog("#16131a", 12, 28);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(9.5, 10.5, -10.5);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    host.current.appendChild(renderer.domElement);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 7.5;
    controls.maxDistance = 19;
    controls.maxPolarAngle = Math.PI * 0.47;

    scene.add(new THREE.HemisphereLight("#f5dcc3", "#15141f", 1.8));
    const key = new THREE.SpotLight("#ffd9aa", 420, 32, Math.PI / 5, 0.45, 1.3);
    key.position.set(-5, 12, -4);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0002;
    scene.add(key);
    scene.add(key.target);
    key.target.position.set(0, 0, 0);
    const fill = new THREE.PointLight("#8d9fe8", 45, 18, 2);
    fill.position.set(6, 5, 6);
    scene.add(fill);
    const rim = new THREE.DirectionalLight("#d4a16f", 1.7);
    rim.position.set(2, 7, -8);
    scene.add(rim);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(12, 96),
      new THREE.MeshStandardMaterial({ color: "#1d1821", roughness: 0.8, metalness: 0.08 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.32;
    floor.receiveShadow = true;
    scene.add(floor);

    const board = new THREE.Group();
    scene.add(board);
    const baseTexture = makeGrainTexture(false);
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(9.15, 0.46, 9.15),
      new THREE.MeshStandardMaterial({ map: baseTexture, color: "#3b1f16", roughness: 0.38, metalness: 0.05 }),
    );
    base.position.y = -0.04;
    base.castShadow = base.receiveShadow = true;
    board.add(base);
    const inner = new THREE.Mesh(
      new THREE.BoxGeometry(8.38, 0.14, 8.38),
      new THREE.MeshStandardMaterial({ color: "#22120e", roughness: 0.35 }),
    );
    inner.position.y = 0.23;
    inner.castShadow = inner.receiveShadow = true;
    board.add(inner);
    const lightTexture = makeGrainTexture(true);
    const darkTexture = makeGrainTexture(false);
    const squares: THREE.Object3D[] = [];
    for (let r = 0; r < 8; r += 1) {
      for (let f = 0; f < 8; f += 1) {
        const square = r * 8 + f;
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.99, 0.11, 0.99),
          new THREE.MeshStandardMaterial({ map: (r + f) % 2 === 0 ? lightTexture : darkTexture, roughness: 0.48, metalness: 0.02 }),
        );
        mesh.position.set(f - 3.5, 0.26, r - 3.5);
        mesh.userData.square = square;
        mesh.receiveShadow = true;
        board.add(mesh);
        squares.push(mesh);
      }
    }

    const ivory = new THREE.MeshPhysicalMaterial({ color: "#f1e6cd", roughness: 0.22, metalness: 0.06, clearcoat: 0.45, clearcoatRoughness: 0.18 });
    const ebony = new THREE.MeshPhysicalMaterial({ color: "#151217", roughness: 0.31, metalness: 0.16, clearcoat: 0.33, clearcoatRoughness: 0.25 });
    const highlights = new THREE.Group();
    scene.add(highlights);
    const pieceLayer = new THREE.Group();
    scene.add(pieceLayer);
    world.current = { scene, camera, renderer, controls, squares, pieceLayer, pieceRevision: 0, highlights, ivory, ebony, previous: null, cameraTween: null };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pressed: { square: number; x: number; y: number } | null = null;
    const pickSquare = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(squares, false)[0];
      return hit ? (hit.object.userData.square as number) : null;
    };
    const down = (event: PointerEvent) => {
      if (event.button === 2 || event.altKey) {
        if (world.current) world.current.cameraTween = null;
        callbacks.current.onCameraInteraction();
        return;
      }
      const square = pickSquare(event);
      if (square === null) return;
      pressed = { square, x: event.clientX, y: event.clientY };
      renderer.domElement.setPointerCapture(event.pointerId);
      controls.enabled = false;
    };
    const up = (event: PointerEvent) => {
      if (!pressed) return;
      const destination = pickSquare(event);
      const distance = Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y);
      if (destination !== null && distance > 8 && destination !== pressed.square) callbacks.current.onDragMove(pressed.square, destination);
      else if (destination !== null) callbacks.current.onSquareClick(destination);
      pressed = null;
      controls.enabled = true;
    };
    renderer.domElement.addEventListener("pointerdown", down);
    renderer.domElement.addEventListener("pointerup", up);
    renderer.domElement.addEventListener("pointercancel", () => { pressed = null; controls.enabled = true; });
    const wheel = () => {
      if (world.current) world.current.cameraTween = null;
      callbacks.current.onCameraInteraction();
    };
    renderer.domElement.addEventListener("wheel", wheel, { passive: true });

    const resize = () => {
      if (!host.current) return;
      const { clientWidth, clientHeight } = host.current;
      renderer.setSize(clientWidth, clientHeight, false);
      camera.aspect = clientWidth / Math.max(clientHeight, 1);
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host.current);
    resize();
    let frame = 0;
    const render = (now: number) => {
      const current = world.current;
      if (!current) return;
      if (current.cameraTween) {
        const elapsed = Math.min((now - current.cameraTween.started) / 1150, 1);
        // A quintic smoothstep eases both into and out of the turn handoff,
        // avoiding the abrupt finish the former ease-out transition produced.
        const eased = elapsed * elapsed * elapsed * (elapsed * (elapsed * 6 - 15) + 10);
        current.camera.position.lerpVectors(current.cameraTween.start, current.cameraTween.end, eased);
        current.controls.target.lerpVectors(current.cameraTween.fromTarget, current.cameraTween.toTarget, eased);
        if (elapsed === 1) current.cameraTween = null;
      }
      current.controls.update();
      current.renderer.render(current.scene, current.camera);
      frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener("pointerdown", down);
      renderer.domElement.removeEventListener("pointerup", up);
      renderer.domElement.removeEventListener("wheel", wheel);
      controls.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      world.current = null;
    };
  }, []);

  useEffect(() => {
    const current = world.current;
    if (!current) return;
    const views: Record<CameraPreset, THREE.Vector3> = {
      white: new THREE.Vector3(9.5, 10.5, -10.5),
      black: new THREE.Vector3(-9.5, 10.5, 10.5),
      top: new THREE.Vector3(0, 15.4, -0.01),
    };
    current.cameraTween = { start: current.camera.position.clone(), end: views[cameraPreset], fromTarget: current.controls.target.clone(), toTarget: new THREE.Vector3(0, 0, 0), started: performance.now() };
  }, [cameraPreset]);

  useEffect(() => {
    const current = world.current;
    if (!current) return;
    const { highlights } = current;
    highlights.clear();
    const addHighlight = (square: number, color: string, opacity: number, inset: number, ring = false) => {
      const geometry = ring ? new THREE.RingGeometry(0.27, 0.39, 40) : new THREE.PlaneGeometry(inset, inset);
      const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
      const marker = new THREE.Mesh(geometry, material);
      const p = squarePosition(square);
      marker.position.set(p.x, 0.325, p.z);
      marker.rotation.x = -Math.PI / 2;
      highlights.add(marker);
    };
    if (state.lastMove) {
      addHighlight(state.lastMove.from, "#d6ae56", 0.38, 0.9);
      addHighlight(state.lastMove.to, "#d6ae56", 0.46, 0.9);
    }
    if (selected !== null) addHighlight(selected, "#72d4be", 0.45, 0.91);
    legalTargets.forEach((target) => addHighlight(target, "#70d9bc", 0.78, 0.92, true));
    if (state.status.check) {
      const king = state.board.findIndex((piece) => piece?.color === state.turn && piece.type === "k");
      if (king >= 0) addHighlight(king, "#ef5151", 0.62, 0.9);
    }
  }, [state, selected, legalTargets]);

  useEffect(() => {
    const current = world.current;
    if (!current) return;
    const spawn = (square: number, piece: Piece) => {
      const group = createPiece(piece, current.ivory, current.ebony);
      group.position.copy(squarePosition(square));
      current.pieceLayer.add(group);
      return group;
    };

    // A dedicated layer is reset on every position change. This prevents a cancelled
    // animation from leaving an orphaned mesh on the board after the next move.
    const revision = ++current.pieceRevision;
    current.pieceLayer.clear();
    const previous = current.previous;
    const last = state.lastMove;
    const movingBefore = last && previous ? previous.board[last.from] : null;
    const movingAfter = last ? state.board[last.to] : null;
    const canAnimate = Boolean(animate && last && movingBefore && movingAfter);
    const excluded = new Set<number>();
    let rookMove: { from: number; to: number; piece: Piece } | null = null;

    if (canAnimate && last && movingBefore) {
      excluded.add(last.to);
      if (movingBefore.type === "k" && Math.abs(file(last.to) - file(last.from)) === 2) {
        const homeRank = rank(last.from);
        const rookFrom = homeRank === 0 ? (file(last.to) === 6 ? 7 : 0) : (file(last.to) === 6 ? 63 : 56);
        const rookTo = homeRank === 0 ? (file(last.to) === 6 ? 5 : 3) : (file(last.to) === 6 ? 61 : 59);
        const rook = previous?.board[rookFrom];
        if (rook) {
          excluded.add(rookTo);
          rookMove = { from: rookFrom, to: rookTo, piece: rook };
        }
      }
    }

    state.board.forEach((piece, square) => {
      if (piece && !excluded.has(square)) spawn(square, piece);
    });

    const isCurrentRevision = () => world.current === current && current.pieceRevision === revision;
    const animatePiece = (piece: Piece, fromSquare: number, toSquare: number, duration: number, onComplete?: () => void) => {
      const group = spawn(fromSquare, piece);
      const from = squarePosition(fromSquare);
      const to = squarePosition(toSquare);
      const started = performance.now();
      const tick = () => {
        if (!isCurrentRevision()) return;
        const progress = Math.min((performance.now() - started) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        group.position.lerpVectors(from, to, eased);
        group.position.y += Math.sin(progress * Math.PI) * 0.18;
        if (progress < 1) requestAnimationFrame(tick);
        else onComplete?.();
      };
      tick();
    };

    if (canAnimate && last && movingBefore && movingAfter) {
      animatePiece(movingBefore, last.from, last.to, 340, () => {
        if (movingBefore.type !== movingAfter.type && isCurrentRevision()) {
          current.pieceLayer.children.find((child) => child.position.distanceToSquared(squarePosition(last.to)) < 0.0001)?.removeFromParent();
          spawn(last.to, movingAfter);
        }
      });
      if (rookMove) animatePiece(rookMove.piece, rookMove.from, rookMove.to, 300);
    }
    current.previous = state;
  }, [state, animate]);

  return <div ref={host} className="scene-host" aria-label="Interactive 3D chess board" />;
}
