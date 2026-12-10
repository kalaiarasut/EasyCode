"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  Download,
  Eraser,
  GripVertical,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  MessageSquarePlus,
  PenLine,
  Redo2,
  RotateCcw,
  Scissors,
  Send,
  Share2,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { toast } from "sonner";

export type ImageToolMode = "view" | "markup" | "comment" | "remove-bg" | "erase" | "resize";

export interface ImageCommentPin {
  id: string;
  number: number;
  xPercent: number;
  yPercent: number;
  text: string;
}

export interface GalleryImageItem {
  id?: string;
  src: string;
  alt?: string;
  prompt?: string;
  model?: string;
  label?: string;
}

interface ImageEditorLightboxProps {
  isOpen: boolean;
  onClose: () => void;
  src: string;
  prompt: string;
  model?: string;
  galleryImages?: GalleryImageItem[];
}

/**
 * Flood-fill border-connected background removal with smooth edge feathering.
 * Keeps enclosed white interiors (e.g. diagram boxes/labels) intact while making
 * the outer connected backdrop cleanly transparent.
 */
function applyBorderFloodRemoveBg(
  sourceData: ImageData,
  tolerance: number
): ImageData {
  const { width, height, data } = sourceData;
  const out = new Uint8ClampedArray(data);
  const total = width * height;
  if (total === 0) return sourceData;

  // Sample average border background color from corners + edges
  const samples: Array<[number, number, number]> = [];
  const samplePts = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
    [Math.floor(width / 2), 0],
    [Math.floor(width / 2), height - 1],
    [0, Math.floor(height / 2)],
    [width - 1, Math.floor(height / 2)],
  ];
  for (const [sx, sy] of samplePts) {
    const idx = (sy * width + sx) * 4;
    if (data[idx + 3] > 10) {
      samples.push([data[idx], data[idx + 1], data[idx + 2]]);
    }
  }
  if (samples.length === 0) {
    return new ImageData(out, width, height);
  }

  // Use the median-brightness corner/edge sample as backdrop reference
  samples.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
  const bg = samples[Math.floor(samples.length / 2)];

  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const colorDist = (pxIdx: number) => {
    const i = pxIdx * 4;
    if (data[i + 3] < 10) return 0;
    const dr = data[i] - bg[0];
    const dg = data[i + 1] - bg[1];
    const db = data[i + 2] - bg[2];
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  const tryEnqueue = (x: number, y: number) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const px = y * width + x;
    if (visited[px]) return;
    if (colorDist(px) <= tolerance) {
      visited[px] = 1;
      queue[tail++] = px;
    }
  };

  for (let x = 0; x < width; x++) {
    tryEnqueue(x, 0);
    tryEnqueue(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    tryEnqueue(0, y);
    tryEnqueue(width - 1, y);
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % width;
    const cy = Math.floor(cur / width);
    out[cur * 4 + 3] = 0;

    tryEnqueue(cx - 1, cy);
    tryEnqueue(cx + 1, cy);
    tryEnqueue(cx, cy - 1);
    tryEnqueue(cx, cy + 1);
  }

  // Smooth anti-aliased edge feathering for 1px neighbors touching transparent pixels
  const softTol = tolerance * 1.45;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const px = y * width + x;
      if (visited[px]) continue;
      const touchesBg =
        visited[px - 1] || visited[px + 1] || visited[px - width] || visited[px + width];
      if (touchesBg) {
        const d = colorDist(px);
        if (d < softTol) {
          const factor = Math.max(0, Math.min(1, (d - tolerance * 0.7) / (softTol - tolerance * 0.7)));
          out[px * 4 + 3] = Math.round(out[px * 4 + 3] * factor);
        }
      }
    }
  }

  return new ImageData(out, width, height);
}

export default function ImageEditorLightbox({
  isOpen,
  onClose,
  src,
  prompt,
  model = "FLUX.1 Schnell",
  galleryImages = [],
}: ImageEditorLightboxProps) {
  const [iterations, setIterations] = useState<GalleryImageItem[]>([]);
  const [activeIndex, setActiveIndex] = useState<number>(0);

  const [toolMode, setToolMode] = useState<ImageToolMode>("view");
  const [fitMode, setFitMode] = useState<"fit" | "100">("fit");
  const [showFitMenu, setShowFitMenu] = useState<boolean>(false);
  const [isApplyingRemoteEdit, setIsApplyingRemoteEdit] = useState<boolean>(false);

  // Brush / Erase / Markup State
  const [brushSize, setBrushSize] = useState<number>(32);
  const [eraseFillMode, setEraseFillMode] = useState<"transparent" | "white">("transparent");
  const [markupColor, setMarkupColor] = useState<string>("#2563EB");
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number; visible: boolean }>({
    x: 0,
    y: 0,
    visible: false,
  });

  // Pixel snapshot undo/redo on the working canvas
  const [undoStack, setUndoStack] = useState<ImageData[]>([]);
  const [redoStack, setRedoStack] = useState<ImageData[]>([]);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [canvasDims, setCanvasDims] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  // Remove BG live preview tolerance & Resize snapshot
  const [bgTolerance, setBgTolerance] = useState<number>(42);
  const baseImageSnapshotRef = useRef<ImageData | null>(null);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  // Comment Pins State (with Undo / Redo)
  const [commentPins, setCommentPins] = useState<ImageCommentPin[]>([]);
  const [commentUndo, setCommentUndo] = useState<ImageCommentPin[][]>([]);
  const [commentRedo, setCommentRedo] = useState<ImageCommentPin[][]>([]);
  const [activePinId, setActivePinId] = useState<string | null>(null);

  // Resize preset state
  const [selectedRatio, setSelectedRatio] = useState<"1:1" | "16:9" | "4:3" | "9:16">("1:1");

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const activeIteration = iterations[activeIndex] || {
    id: "iter-0",
    src,
    alt: prompt,
    prompt,
    model,
    label: "Original",
  };

  // Seed initial iteration history cleanly ONLY when modal opens for an image (never reset on parent re-renders)
  const seededKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isOpen) {
      seededKeyRef.current = null;
      return;
    }
    const openKey = `${src}`;
    if (seededKeyRef.current === openKey) return;
    seededKeyRef.current = openKey;

    const uniqueOther = galleryImages.filter((g) => g.src && g.src !== src);
    const initialList: GalleryImageItem[] = [
      { id: "iter-0", src, alt: prompt, prompt, model, label: "Original" },
      ...uniqueOther.map((g, i) => ({
        id: `gal-${i + 1}`,
        src: g.src,
        alt: g.alt || prompt,
        prompt: g.prompt || prompt,
        model: g.model || model,
        label: g.label || `Image ${i + 2}`,
      })),
    ];
    setIterations(initialList);
    setActiveIndex(0);
    setToolMode("view");
    setCommentPins([]);
    setCommentUndo([]);
    setCommentRedo([]);
    setActivePinId(null);
    setUndoStack([]);
    setRedoStack([]);
  }, [isOpen, src]);

  // Load the active iteration image directly onto the working HTMLCanvasElement
  const loadActiveImageToCanvas = useCallback((imageUrl: string) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const w = img.naturalWidth || 1024;
      const h = img.naturalHeight || 1024;
      canvas.width = w;
      canvas.height = h;
      setCanvasDims({ width: w, height: h });
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      try {
        baseImageSnapshotRef.current = ctx.getImageData(0, 0, w, h);
      } catch {
        baseImageSnapshotRef.current = null;
      }
      setUndoStack([]);
      setRedoStack([]);
    };
    img.src = imageUrl;
  }, []);

  useEffect(() => {
    if (!isOpen || !activeIteration?.src) return;
    loadActiveImageToCanvas(activeIteration.src);
  }, [isOpen, activeIndex, activeIteration?.src, loadActiveImageToCanvas]);

  // Escape key closes active tool first, then closes lightbox
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (toolMode !== "view") {
          if ((toolMode === "remove-bg" || toolMode === "resize") && baseImageSnapshotRef.current && canvasRef.current) {
            const base = baseImageSnapshotRef.current;
            canvasRef.current.width = base.width;
            canvasRef.current.height = base.height;
            setCanvasDims({ width: base.width, height: base.height });
            const ctx = canvasRef.current.getContext("2d");
            ctx?.putImageData(base, 0, 0);
          }
          setToolMode("view");
          setActivePinId(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, toolMode, onClose]);

  const pushCanvasHistory = () => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.width === 0 || canvas.height === 0) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    try {
      const snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
      setUndoStack((prev) => [...prev.slice(-24), snapshot]);
      setRedoStack([]);
    } catch {}
  };

  const handleCanvasUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas || undoStack.length === 0) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const prevSnapshot = undoStack[undoStack.length - 1];
    setRedoStack((prev) => [...prev, current]);
    setUndoStack((prev) => prev.slice(0, -1));
    ctx.putImageData(prevSnapshot, 0, 0);
  };

  const handleCanvasRedo = () => {
    const canvas = canvasRef.current;
    if (!canvas || redoStack.length === 0) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const nextSnapshot = redoStack[redoStack.length - 1];
    setUndoStack((prev) => [...prev, current]);
    setRedoStack((prev) => prev.slice(0, -1));
    ctx.putImageData(nextSnapshot, 0, 0);
  };

  const handleCanvasResetToOriginal = () => {
    const canvas = canvasRef.current;
    if (!canvas || !baseImageSnapshotRef.current) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    pushCanvasHistory();
    ctx.putImageData(baseImageSnapshotRef.current, 0, 0);
  };

  const appendNewIteration = (newSrc: string, label: string, customPrompt?: string) => {
    const nextItem: GalleryImageItem = {
      id: `iter-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      src: newSrc,
      alt: label,
      prompt: customPrompt || activeIteration.prompt || prompt,
      model,
      label,
    };
    setIterations((prev) => {
      const next = [...prev, nextItem];
      setActiveIndex(next.length - 1);
      return next;
    });
  };

  // Scale mouse coordinates accurately from rendered CSS box to canvas pixel resolution
  const getCanvasBrushScale = () => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.width === 0) return 1;
    const rect = canvas.getBoundingClientRect();
    return canvas.width / Math.max(1, rect.width);
  };

  const getPointerCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (toolMode !== "erase" && toolMode !== "markup") return;
    e.stopPropagation();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !ctx) return;
    pushCanvasHistory();

    const { x, y } = getPointerCoords(e);
    const scale = getCanvasBrushScale();
    lastPointRef.current = { x, y };
    setIsDrawing(true);

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = brushSize * scale;

    if (toolMode === "erase") {
      if (eraseFillMode === "transparent") {
        ctx.globalCompositeOperation = "destination-out";
        ctx.strokeStyle = "rgba(0,0,0,1)";
      } else {
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = "#FFFFFF";
      }
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = markupColor;
    }

    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.01, y + 0.01);
    ctx.stroke();
    ctx.restore();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setCursorPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      visible: true,
    });
    if (!isDrawing || (toolMode !== "erase" && toolMode !== "markup")) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !ctx) return;

    const { x, y } = getPointerCoords(e);
    const scale = getCanvasBrushScale();
    const prev = lastPointRef.current || { x, y };

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = brushSize * scale;
    if (toolMode === "erase") {
      if (eraseFillMode === "transparent") {
        ctx.globalCompositeOperation = "destination-out";
        ctx.strokeStyle = "rgba(0,0,0,1)";
      } else {
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = "#FFFFFF";
      }
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = markupColor;
    }
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.restore();
    lastPointRef.current = { x, y };
  };

  const handlePointerUp = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    lastPointRef.current = null;
  };

  // Commit in-panel Erase or Markup edits directly into a new iteration (NO chat re-prompt!)
  const handleCommitCanvasIteration = (labelPrefix: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL("image/png");
      appendNewIteration(dataUrl, labelPrefix);
      setToolMode("view");
      toast.success(`${labelPrefix} saved as new iteration`, { position: "top-center" });
    } catch {
      toast.error("Could not export canvas edit", { position: "top-center" });
    }
  };

  // Trigger instant in-panel Remove BG preview directly on pixels
  const runLiveRemoveBgPreview = useCallback((tol: number) => {
    const canvas = canvasRef.current;
    const base = baseImageSnapshotRef.current;
    if (!canvas || !base) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const processed = applyBorderFloodRemoveBg(base, tol);
    ctx.putImageData(processed, 0, 0);
  }, []);

  const handleEnterRemoveBg = () => {
    if (!baseImageSnapshotRef.current && canvasRef.current) {
      const ctx = canvasRef.current.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        try {
          baseImageSnapshotRef.current = ctx.getImageData(
            0,
            0,
            canvasRef.current.width,
            canvasRef.current.height
          );
        } catch {}
      }
    }
    setToolMode("remove-bg");
    runLiveRemoveBgPreview(bgTolerance);
  };

  const handleCommitRemoveBg = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL("image/png");
      appendNewIteration(dataUrl, "BG Removed");
      setToolMode("view");
      toast.success("Background removed cleanly", { position: "top-center" });
    } catch {
      toast.error("Could not apply background removal", { position: "top-center" });
    }
  };

  // Live preview + apply in-panel Resize directly into a new iteration
  const renderResizedCanvas = useCallback(
    (ratio: "1:1" | "16:9" | "4:3" | "9:16") => {
      const canvas = canvasRef.current;
      const base = baseImageSnapshotRef.current;
      if (!canvas || !base) return;
      const w = base.width || 1024;
      const h = base.height || 1024;
      let targetW = w;
      let targetH = h;
      if (ratio === "1:1") {
        const side = Math.max(w, h);
        targetW = side;
        targetH = side;
      } else if (ratio === "16:9") {
        targetW = Math.max(w, Math.round((h * 16) / 9));
        targetH = Math.round((targetW * 9) / 16);
      } else if (ratio === "4:3") {
        targetW = Math.max(w, Math.round((h * 4) / 3));
        targetH = Math.round((targetW * 3) / 4);
      } else if (ratio === "9:16") {
        targetH = Math.max(h, Math.round((w * 16) / 9));
        targetW = Math.round((targetH * 9) / 16);
      }

      const srcCanvas = document.createElement("canvas");
      srcCanvas.width = w;
      srcCanvas.height = h;
      const srcCtx = srcCanvas.getContext("2d");
      if (!srcCtx) return;
      srcCtx.putImageData(base, 0, 0);

      canvas.width = targetW;
      canvas.height = targetH;
      setCanvasDims({ width: targetW, height: targetH });
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      const scale = Math.min(targetW / w, targetH / h);
      const drawW = Math.round(w * scale);
      const drawH = Math.round(h * scale);
      const dx = Math.round((targetW - drawW) / 2);
      const dy = Math.round((targetH - drawH) / 2);
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(srcCanvas, dx, dy, drawW, drawH);
    },
    []
  );

  const handleEnterResize = () => {
    if (!baseImageSnapshotRef.current && canvasRef.current) {
      const ctx = canvasRef.current.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        try {
          baseImageSnapshotRef.current = ctx.getImageData(
            0,
            0,
            canvasRef.current.width,
            canvasRef.current.height
          );
        } catch {}
      }
    }
    setToolMode("resize");
    renderResizedCanvas(selectedRatio);
  };

  const handleApplyInPanelResize = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderResizedCanvas(selectedRatio);
    const dataUrl = canvas.toDataURL("image/png");
    appendNewIteration(dataUrl, `Resized ${selectedRatio}`);
    setToolMode("view");
    toast.success(`Resized to ${selectedRatio}`, { position: "top-center" });
  };

  // Comment Mode Pin Placement + Undo/Redo
  const handleStageClickForComment = (e: React.MouseEvent<HTMLDivElement>) => {
    if (toolMode !== "comment") return;
    e.stopPropagation();
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const xPercent = Math.max(4, Math.min(96, ((e.clientX - rect.left) / rect.width) * 100));
    const yPercent = Math.max(4, Math.min(96, ((e.clientY - rect.top) / rect.height) * 100));

    const newPin: ImageCommentPin = {
      id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      number: commentPins.length + 1,
      xPercent,
      yPercent,
      text: "",
    };
    setCommentUndo((prev) => [...prev, commentPins]);
    setCommentRedo([]);
    setCommentPins((prev) => [...prev, newPin]);
    setActivePinId(newPin.id);
  };

  const handleCommentUndo = () => {
    if (commentUndo.length === 0) return;
    const prevState = commentUndo[commentUndo.length - 1];
    setCommentRedo((prev) => [...prev, commentPins]);
    setCommentUndo((prev) => prev.slice(0, -1));
    setCommentPins(prevState);
    setActivePinId(prevState[prevState.length - 1]?.id || null);
  };

  const handleCommentRedo = () => {
    if (commentRedo.length === 0) return;
    const nextState = commentRedo[commentRedo.length - 1];
    setCommentUndo((prev) => [...prev, commentPins]);
    setCommentRedo((prev) => prev.slice(0, -1));
    setCommentPins(nextState);
    setActivePinId(nextState[nextState.length - 1]?.id || null);
  };

  const updatePinText = (pinId: string, text: string) => {
    setCommentPins((prev) => prev.map((p) => (p.id === pinId ? { ...p, text } : p)));
  };

  const removePin = (pinId: string) => {
    setCommentUndo((prev) => [...prev, commentPins]);
    setCommentRedo([]);
    const filtered = commentPins
      .filter((p) => p.id !== pinId)
      .map((p, i) => ({ ...p, number: i + 1 }));
    setCommentPins(filtered);
    if (activePinId === pinId) setActivePinId(null);
  };

  // In-panel AI regeneration for Comments (and Sparkles button) -> appends new iteration to left rail WITHOUT closing lightbox or spamming chat!
  const generateIterationInPanel = async (refinedPrompt: string, label: string) => {
    setIsApplyingRemoteEdit(true);
    try {
      const safeSeed = Math.floor(1 + Math.random() * 2147483646);
      const reqW = Math.min(1024, Math.max(512, canvasDims.width || 1024));
      const reqH = Math.min(1024, Math.max(512, canvasDims.height || 1024));
      const polModelParam = model.toLowerCase().includes("zimage")
        ? "pollinations-zimage"
        : "pollinations-flux";

      let blob: Blob | null = null;
      let lastStatus = 0;

      // 1. Try app image API proxy first (safe 32-bit seed + matched dimensions)
      const apiUrl = `/api/ai/image?prompt=${encodeURIComponent(refinedPrompt)}&width=${reqW}&height=${reqH}&seed=${safeSeed}&model=${encodeURIComponent(
        polModelParam
      )}`;
      try {
        const res = await fetch(apiUrl);
        lastStatus = res.status;
        if (res.ok && (res.headers.get("content-type") || "").startsWith("image/")) {
          blob = await res.blob();
        }
      } catch {}

      // 2. Client-side CORS fallback directly from user browser IP if server proxy hits shared NAT IP rate limits (402/429)
      if (!blob) {
        const directModel = model.toLowerCase().includes("zimage") ? "zimage" : "flux";
        const directUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
          refinedPrompt
        )}?width=${reqW}&height=${reqH}&seed=${safeSeed}&model=${directModel}&nologo=true`;
        const directRes = await fetch(directUrl);
        lastStatus = directRes.status;
        if (directRes.ok && (directRes.headers.get("content-type") || "").startsWith("image/")) {
          blob = await directRes.blob();
        }
      }

      if (!blob) {
        throw new Error(
          lastStatus === 402 || lastStatus === 429
            ? "Image provider free rate limit reached — please wait a few seconds and click Send again"
            : `Image regeneration failed (${lastStatus || "network"})`
        );
      }

      const objectUrl = URL.createObjectURL(blob);
      appendNewIteration(objectUrl, label, refinedPrompt);
      setCommentPins([]);
      setCommentUndo([]);
      setCommentRedo([]);
      setActivePinId(null);
      setToolMode("view");
      toast.success(`${label} added to iterations`, { position: "top-center" });
    } catch (err: any) {
      toast.error(err?.message || "Failed to generate updated iteration", {
        position: "top-center",
      });
    } finally {
      setIsApplyingRemoteEdit(false);
    }
  };

  const handleSendComments = () => {
    const filled = commentPins.filter((p) => p.text.trim().length > 0);
    if (filled.length === 0) {
      toast.info("Type a comment on at least one pin first.", { position: "top-center" });
      return;
    }
    const notes = filled
      .map(
        (p) =>
          `near (${Math.round(p.xPercent)} percent, ${Math.round(p.yPercent)} percent): ${p.text.trim()}`
      )
      .join("; ");
    const baseDesc = (activeIteration.prompt || prompt || "visual diagram").replace(/%/g, " percent");
    const refinedPrompt = `${baseDesc}. Apply requested visual edits ${notes}`;
    generateIterationInPanel(refinedPrompt, `Comment Edit #${iterations.length}`);
  };

  const handleDownloadActive = async () => {
    try {
      toast.loading("Preparing download...", { id: "img-edit-dl", position: "top-center" });
      const canvas = canvasRef.current;
      if (canvas && canvas.width > 0) {
        const dataUrl = canvas.toDataURL("image/png");
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = `visual_${activeIndex + 1}_${Date.now()}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        toast.success("Downloaded PNG", { id: "img-edit-dl", position: "top-center" });
        return;
      }

      const res = await fetch(activeIteration.src);
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `visual_${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      toast.success("Download started", { id: "img-edit-dl", position: "top-center" });
    } catch {
      window.open(activeIteration.src, "_blank");
      toast.success("Opened image in new tab", { id: "img-edit-dl", position: "top-center" });
    }
  };

  const handleShare = () => {
    const targetUrl = activeIteration.src.startsWith("data:") || activeIteration.src.startsWith("blob:")
      ? src
      : activeIteration.src;
    navigator.clipboard.writeText(targetUrl);
    toast.success("Image link copied to clipboard", { position: "top-center" });
  };

  if (!isOpen || typeof document === "undefined") return null;

  const isBrushMode = toolMode === "erase" || toolMode === "markup";
  const hasFilledComments = commentPins.some((p) => p.text.trim().length > 0);
  const ratioStyle =
    canvasDims.width > 0 && canvasDims.height > 0
      ? { aspectRatio: `${canvasDims.width} / ${canvasDims.height}` }
      : undefined;

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[120] bg-[#FAF9F6]/95 dark:bg-[#141413]/95 backdrop-blur-md flex flex-col justify-between select-none"
      onClick={() => {
        if (toolMode === "view" && !isApplyingRemoteEdit) onClose();
      }}
    >
      {/* TOP BAR (Matching Ref 1) */}
      <div
        className="w-full flex items-center justify-between px-4 py-3 z-30 shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left: Image label pill */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white dark:bg-[#242321] border border-[#E8E4DB] dark:border-[#383532] shadow-2xs text-xs font-medium text-[#1C1B19] dark:text-[#EDEDEB]">
            <ImageIcon className="w-3.5 h-3.5 text-neutral-500" />
            <span>Image</span>
            {iterations.length > 1 && (
              <span className="text-[11px] text-neutral-400 font-mono">
                {activeIndex + 1}/{iterations.length}
              </span>
            )}
            <ChevronDown className="w-3 h-3 opacity-60" />
          </div>
        </div>

        {/* Right: Fit, Download, Share, Regenerate, Close */}
        <div className="flex items-center gap-1.5">
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowFitMenu((p) => !p)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-[#242321] border border-[#E8E4DB] dark:border-[#383532] text-xs font-medium text-[#1C1B19] dark:text-[#EDEDEB] hover:bg-neutral-50 dark:hover:bg-[#2C2A27] cursor-pointer"
            >
              <span>{fitMode === "fit" ? "Fit" : "100%"}</span>
              <ChevronDown className="w-3 h-3 opacity-60" />
            </button>
            {showFitMenu && (
              <div className="absolute right-0 top-full mt-1 w-24 rounded-xl bg-white dark:bg-[#242321] border border-[#E8E4DB] dark:border-[#383532] shadow-lg p-1 text-xs z-50">
                <button
                  type="button"
                  onClick={() => {
                    setFitMode("fit");
                    setShowFitMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  Fit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFitMode("100");
                    setShowFitMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  100%
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleDownloadActive}
            title="Download PNG"
            className="w-8 h-8 rounded-full bg-white dark:bg-[#242321] border border-[#E8E4DB] dark:border-[#383532] flex items-center justify-center text-[#1C1B19] dark:text-[#EDEDEB] hover:bg-neutral-50 dark:hover:bg-[#2C2A27] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-[#242321] border border-[#E8E4DB] dark:border-[#383532] text-xs font-medium text-[#1C1B19] dark:text-[#EDEDEB] hover:bg-neutral-50 dark:hover:bg-[#2C2A27] cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share</span>
          </button>

          <button
            type="button"
            disabled={isApplyingRemoteEdit}
            onClick={() =>
              generateIterationInPanel(
                activeIteration.prompt || prompt,
                `Variation #${iterations.length}`
              )
            }
            title="Generate new variation inside panel"
            className="w-8 h-8 rounded-full bg-white dark:bg-[#242321] border border-[#E8E4DB] dark:border-[#383532] flex items-center justify-center text-[#1C1B19] dark:text-[#EDEDEB] hover:bg-neutral-50 dark:hover:bg-[#2C2A27] cursor-pointer disabled:opacity-40"
          >
            <Sparkles className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Close (Esc)"
            className="w-8 h-8 rounded-full bg-white dark:bg-[#242321] border border-[#E8E4DB] dark:border-[#383532] flex items-center justify-center text-[#1C1B19] dark:text-[#EDEDEB] hover:bg-neutral-50 dark:hover:bg-[#2C2A27] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* MAIN AREA: LEFT ITERATIONS RAIL + CENTER INTERACTIVE CANVAS */}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center relative px-4 overflow-auto">
        {/* Left-Side Iterations Menu (Matching Ref 1 top-left vertical thumbnail stack) */}
        <div
          className="hidden sm:flex flex-col gap-2 absolute left-4 top-2 z-20 max-h-[72vh] overflow-y-auto py-1 px-0.5"
          onClick={(e) => e.stopPropagation()}
        >
          {iterations.map((item, idx) => {
            const selected = idx === activeIndex;
            return (
              <button
                key={item.id || `${item.src}-${idx}`}
                type="button"
                onClick={() => {
                  setToolMode("view");
                  setActiveIndex(idx);
                }}
                title={item.label || `Iteration ${idx + 1}`}
                className={`group relative w-12 h-12 rounded-xl overflow-hidden border-2 transition-all bg-white shadow-sm cursor-pointer shrink-0 ${
                  selected
                    ? "border-[#1C1B19] dark:border-white shadow-md scale-105"
                    : "border-black/10 dark:border-white/15 opacity-70 hover:opacity-100"
                }`}
                style={{
                  backgroundImage:
                    "linear-gradient(45deg, #efefef 25%, transparent 25%), linear-gradient(-45deg, #efefef 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #efefef 75%), linear-gradient(-45deg, transparent 75%, #efefef 75%)",
                  backgroundSize: "10px 10px",
                  backgroundPosition: "0 0, 0 5px, 5px -5px, -5px 0px",
                }}
              >
                <img
                  src={item.src}
                  alt={item.label || `Iteration ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/70 text-white text-[9px] font-mono">
                  {idx + 1}
                </span>
              </button>
            );
          })}
        </div>

        {/* Center Interactive Image Canvas + Transparency Checkerboard + Comment Pins */}
        <div
          ref={stageRef}
          onClick={(e) => {
            e.stopPropagation();
            if (toolMode === "comment") handleStageClickForComment(e);
          }}
          className={`relative inline-flex items-center justify-center rounded-2xl shadow-[0_12px_40px_rgba(0,0,0,0.12)] border border-black/10 dark:border-white/10 ${
            toolMode === "comment"
              ? "cursor-crosshair"
              : isBrushMode
              ? "cursor-none"
              : "cursor-default"
          }`}
          style={{
            backgroundColor: "#ffffff",
            backgroundImage:
              "linear-gradient(45deg, #eaeaea 25%, transparent 25%), linear-gradient(-45deg, #eaeaea 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #eaeaea 75%), linear-gradient(-45deg, transparent 75%, #eaeaea 75%)",
            backgroundSize: "16px 16px",
            backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
            maxWidth: fitMode === "fit" ? "78vw" : "none",
            maxHeight: fitMode === "fit" ? "74vh" : "none",
          }}
        >
          {/* Active Working Pixel Canvas */}
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => {
              handlePointerUp();
              setCursorPos((p) => ({ ...p, visible: false }));
            }}
            style={ratioStyle}
            className={`block rounded-2xl ${
              fitMode === "fit" ? "max-w-[78vw] max-h-[74vh] w-auto h-auto" : ""
            } ${isBrushMode ? "pointer-events-auto" : "pointer-events-none"}`}
          />

          {/* In-panel AI regeneration loading shimmer overlay */}
          {isApplyingRemoteEdit && (
            <div className="absolute inset-0 z-40 rounded-2xl bg-black/45 backdrop-blur-xs flex flex-col items-center justify-center gap-2 text-white">
              <Loader2 className="w-6 h-6 animate-spin" />
              <span className="text-xs font-mono">Generating updated iteration...</span>
            </div>
          )}

          {/* Circular Brush Cursor (appears in Erase / Markup mode when hovering over image) */}
          {isBrushMode && cursorPos.visible && (
            <div
              style={{
                left: cursorPos.x - brushSize / 2,
                top: cursorPos.y - brushSize / 2,
                width: brushSize,
                height: brushSize,
              }}
              className="pointer-events-none absolute z-30 rounded-full border-2 border-[#1C1B19] bg-white/25 shadow-[0_0_0_1.5px_rgba(255,255,255,0.9)]"
            />
          )}

          {/* Comment Pins Overlay */}
          {commentPins.map((pin) => {
            const isActivePin = activePinId === pin.id;
            const openOnLeft = pin.xPercent > 62;
            return (
              <div
                key={pin.id}
                style={{ left: `${pin.xPercent}%`, top: `${pin.yPercent}%` }}
                onClick={(e) => {
                  e.stopPropagation();
                  setActivePinId(isActivePin ? null : pin.id);
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-30"
              >
                <button
                  type="button"
                  className="w-7 h-7 rounded-full bg-[#2563EB] text-white text-xs font-bold shadow-lg ring-2 ring-white flex items-center justify-center hover:scale-110 transition-transform cursor-pointer"
                  title={pin.text || `Pin #${pin.number}`}
                >
                  {pin.number}
                </button>

                {/* Floating "Add a comment..." pill bubble (matching Ref 2) */}
                {isActivePin && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className={`absolute top-1/2 -translate-y-1/2 flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white dark:bg-[#242321] border border-[#E8E4DB] dark:border-[#383532] shadow-2xl w-[280px] sm:w-[320px] z-40 ${
                      openOnLeft ? "right-9" : "left-9"
                    }`}
                  >
                    <input
                      type="text"
                      autoFocus
                      value={pin.text}
                      onChange={(e) => updatePinText(pin.id, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          setActivePinId(null);
                        }
                      }}
                      placeholder="Add a comment..."
                      className="flex-1 bg-transparent text-xs text-[#1C1B19] dark:text-[#EDEDEB] placeholder-neutral-400 outline-hidden"
                    />
                    <button
                      type="button"
                      onClick={() => removePin(pin.id)}
                      title="Remove pin"
                      className="p-1 rounded-full text-neutral-400 hover:text-red-500 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* BOTTOM FLOATING DARK PILL TOOLBAR (Matching Ref 1 & Ref 2) */}
      <div
        className="w-full flex items-center justify-center py-4 px-4 z-30 shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        {toolMode === "comment" ? (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-[#222222]/95 text-neutral-200 border border-white/10 shadow-2xl text-xs">
            <GripVertical className="w-3.5 h-3.5 text-neutral-500" />
            <span className="text-neutral-300 px-1">
              Click on the image to add comments
            </span>
            <button
              type="button"
              onClick={handleCommentUndo}
              disabled={commentUndo.length === 0 || isApplyingRemoteEdit}
              title="Undo pin"
              className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleCommentRedo}
              disabled={commentRedo.length === 0 || isApplyingRemoteEdit}
              title="Redo pin"
              className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleSendComments}
              disabled={!hasFilledComments || isApplyingRemoteEdit}
              className={`px-3 py-1 rounded-lg font-medium flex items-center gap-1 transition-colors cursor-pointer ${
                hasFilledComments && !isApplyingRemoteEdit
                  ? "bg-[#2563EB] hover:bg-[#1D4ED8] text-white"
                  : "bg-[#2563EB]/40 text-white/60 cursor-default"
              }`}
            >
              <Send className="w-3 h-3" />
              <span>Send</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setToolMode("view");
                setActivePinId(null);
              }}
              title="Exit comment mode"
              className="p-1.5 rounded-lg hover:bg-white/10 text-neutral-300 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : isBrushMode ? (
          <div className="flex items-center flex-wrap gap-2 px-3 py-1.5 rounded-2xl bg-[#222222]/95 text-neutral-200 border border-white/10 shadow-2xl text-xs">
            <GripVertical className="w-3.5 h-3.5 text-neutral-500" />
            <span className="font-medium px-1">
              {toolMode === "erase" ? "Erase" : "Markup"}
            </span>

            {toolMode === "erase" && (
              <div className="flex items-center gap-1 bg-white/10 rounded-lg p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setEraseFillMode("transparent")}
                  className={`px-2 py-0.5 rounded-md cursor-pointer ${
                    eraseFillMode === "transparent" ? "bg-white text-black font-medium" : "text-neutral-300"
                  }`}
                >
                  Transparent
                </button>
                <button
                  type="button"
                  onClick={() => setEraseFillMode("white")}
                  className={`px-2 py-0.5 rounded-md cursor-pointer ${
                    eraseFillMode === "white" ? "bg-white text-black font-medium" : "text-neutral-300"
                  }`}
                >
                  White
                </button>
              </div>
            )}

            {toolMode === "markup" && (
              <div className="flex items-center gap-1 px-1">
                {["#2563EB", "#EF4444", "#10B981", "#F59E0B", "#1C1B19"].map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setMarkupColor(col)}
                    style={{ backgroundColor: col }}
                    className={`w-4 h-4 rounded-full border cursor-pointer ${
                      markupColor === col ? "border-white scale-110" : "border-white/30"
                    }`}
                  />
                ))}
              </div>
            )}

            <div className="flex items-center gap-2 px-1.5 border-l border-white/10">
              <span className="text-[11px] text-neutral-400">Size</span>
              <input
                type="range"
                min={10}
                max={80}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="w-20 accent-white cursor-pointer"
              />
            </div>

            <button
              type="button"
              onClick={handleCanvasUndo}
              disabled={undoStack.length === 0}
              title="Undo stroke"
              className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>

            <button
              type="button"
              onClick={handleCanvasRedo}
              disabled={redoStack.length === 0}
              title="Redo stroke"
              className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
              <span>Redo</span>
            </button>

            <button
              type="button"
              onClick={handleCanvasResetToOriginal}
              disabled={undoStack.length === 0}
              title="Reset strokes"
              className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={() =>
                handleCommitCanvasIteration(
                  toolMode === "erase"
                    ? `Erased #${iterations.length}`
                    : `Markup #${iterations.length}`
                )
              }
              className="px-3 py-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 text-white font-medium flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (baseImageSnapshotRef.current && canvasRef.current) {
                  canvasRef.current.getContext("2d")?.putImageData(baseImageSnapshotRef.current, 0, 0);
                }
                setUndoStack([]);
                setRedoStack([]);
                setToolMode("view");
              }}
              title="Cancel"
              className="p-1.5 rounded-lg hover:bg-white/10 text-neutral-300 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : toolMode === "remove-bg" ? (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-[#222222]/95 text-neutral-200 border border-white/10 shadow-2xl text-xs">
            <GripVertical className="w-3.5 h-3.5 text-neutral-500" />
            <span className="font-medium px-1">Remove BG</span>
            <div className="flex items-center gap-2 px-1.5 border-l border-white/10">
              <span className="text-[11px] text-neutral-400">Tolerance</span>
              <input
                type="range"
                min={10}
                max={95}
                value={bgTolerance}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setBgTolerance(val);
                  runLiveRemoveBgPreview(val);
                }}
                className="w-24 accent-white cursor-pointer"
              />
            </div>
            <button
              type="button"
              onClick={handleCommitRemoveBg}
              className="px-3 py-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (baseImageSnapshotRef.current && canvasRef.current) {
                  canvasRef.current.getContext("2d")?.putImageData(baseImageSnapshotRef.current, 0, 0);
                }
                setToolMode("view");
              }}
              title="Cancel"
              className="p-1.5 rounded-lg hover:bg-white/10 text-neutral-300 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : toolMode === "resize" ? (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-[#222222]/95 text-neutral-200 border border-white/10 shadow-2xl text-xs">
            <GripVertical className="w-3.5 h-3.5 text-neutral-500" />
            <span className="text-neutral-400 px-1">Aspect:</span>
            {(["1:1", "16:9", "4:3", "9:16"] as const).map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => {
                  setSelectedRatio(ratio);
                  renderResizedCanvas(ratio);
                }}
                className={`px-2 py-1 rounded-lg font-mono cursor-pointer ${
                  selectedRatio === ratio ? "bg-white text-black font-semibold" : "hover:bg-white/10"
                }`}
              >
                {ratio}
              </button>
            ))}
            <button
              type="button"
              onClick={handleApplyInPanelResize}
              className="px-3 py-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium cursor-pointer flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (baseImageSnapshotRef.current && canvasRef.current) {
                  const base = baseImageSnapshotRef.current;
                  canvasRef.current.width = base.width;
                  canvasRef.current.height = base.height;
                  setCanvasDims({ width: base.width, height: base.height });
                  canvasRef.current.getContext("2d")?.putImageData(base, 0, 0);
                }
                setToolMode("view");
              }}
              className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-2xl bg-[#222222]/95 text-neutral-200 border border-white/10 shadow-2xl text-xs">
            <GripVertical className="w-3.5 h-3.5 text-neutral-500 mr-0.5" />

            <button
              type="button"
              onClick={() => setToolMode("markup")}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
            >
              <PenLine className="w-3.5 h-3.5" />
              <span>Markup</span>
            </button>

            <button
              type="button"
              onClick={() => setToolMode("comment")}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>Comment</span>
            </button>

            <button
              type="button"
              onClick={handleEnterRemoveBg}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Remove BG</span>
            </button>

            <button
              type="button"
              onClick={() => setToolMode("erase")}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Erase</span>
            </button>

            <button
              type="button"
              onClick={handleEnterResize}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Resize</span>
            </button>
          </div>
        )}
      </div>
    </motion.div>,
    document.body
  );
}
