"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import {
  ChevronDown,
  Download,
  Eraser,
  GripVertical,
  Image as ImageIcon,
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

export type ImageToolMode = "view" | "markup" | "comment" | "erase" | "resize";

export interface ImageCommentPin {
  id: string;
  number: number;
  xPercent: number;
  yPercent: number;
  text: string;
}

export interface GalleryImageItem {
  src: string;
  alt?: string;
  prompt?: string;
  model?: string;
}

interface ImageEditorLightboxProps {
  isOpen: boolean;
  onClose: () => void;
  src: string;
  prompt: string;
  model?: string;
  galleryImages?: GalleryImageItem[];
  onSubmitAction?: (instruction: string, targetSrc: string) => void;
}

export default function ImageEditorLightbox({
  isOpen,
  onClose,
  src,
  prompt,
  model = "FLUX.1 Schnell",
  galleryImages = [],
  onSubmitAction,
}: ImageEditorLightboxProps) {
  const imagesList: GalleryImageItem[] =
    galleryImages.length > 0 ? galleryImages : [{ src, alt: prompt, prompt, model }];

  const [activeSrc, setActiveSrc] = useState<string>(src);
  const [toolMode, setToolMode] = useState<ImageToolMode>("view");
  const [fitMode, setFitMode] = useState<"fit" | "100">("fit");
  const [showFitMenu, setShowFitMenu] = useState<boolean>(false);

  // Brush / Erase / Markup State
  const [brushSize, setBrushSize] = useState<number>(26);
  const [markupColor, setMarkupColor] = useState<string>("#2563EB");
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number; visible: boolean }>({
    x: 0,
    y: 0,
    visible: false,
  });
  const [undoStack, setUndoStack] = useState<ImageData[]>([]);
  const [redoStack, setRedoStack] = useState<ImageData[]>([]);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);

  // Comment Pins State (with Undo / Redo)
  const [commentPins, setCommentPins] = useState<ImageCommentPin[]>([]);
  const [commentUndo, setCommentUndo] = useState<ImageCommentPin[][]>([]);
  const [commentRedo, setCommentRedo] = useState<ImageCommentPin[][]>([]);
  const [activePinId, setActivePinId] = useState<string | null>(null);

  // Resize preset state
  const [selectedRatio, setSelectedRatio] = useState<"1:1" | "16:9" | "4:3" | "9:16">("1:1");

  const imgRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  // Sync active image when reopened
  useEffect(() => {
    if (isOpen) {
      setActiveSrc(src);
      setToolMode("view");
      setCommentPins([]);
      setCommentUndo([]);
      setCommentRedo([]);
      setActivePinId(null);
      setUndoStack([]);
      setRedoStack([]);
    }
  }, [isOpen, src]);

  // Escape key close
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (toolMode !== "view") {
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

  // Sync canvas buffer size to rendered image dimensions
  const syncCanvasSize = useCallback(() => {
    const img = imgRef.current;
    const canvas = canvasRef.current;
    if (!img || !canvas) return;
    const rect = img.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      if (canvas.width !== Math.round(rect.width) || canvas.height !== Math.round(rect.height)) {
        const ctx = canvas.getContext("2d");
        const prevData =
          canvas.width > 0 && canvas.height > 0 && ctx
            ? ctx.getImageData(0, 0, canvas.width, canvas.height)
            : null;
        canvas.width = Math.round(rect.width);
        canvas.height = Math.round(rect.height);
        if (prevData && ctx) {
          ctx.putImageData(prevData, 0, 0);
        }
      }
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(syncCanvasSize, 60);
    window.addEventListener("resize", syncCanvasSize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", syncCanvasSize);
    };
  }, [isOpen, fitMode, activeSrc, syncCanvasSize]);

  const pushCanvasHistory = () => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.width === 0 || canvas.height === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setUndoStack((prev) => [...prev.slice(-24), snapshot]);
    setRedoStack([]);
  };

  const handleCanvasUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas || undoStack.length === 0) return;
    const ctx = canvas.getContext("2d");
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
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const nextSnapshot = redoStack[redoStack.length - 1];
    setUndoStack((prev) => [...prev, current]);
    setRedoStack((prev) => prev.slice(0, -1));
    ctx.putImageData(nextSnapshot, 0, 0);
  };

  const handleCanvasClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    pushCanvasHistory();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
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
    syncCanvasSize();
    pushCanvasHistory();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPointerCoords(e);
    setIsDrawing(true);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = brushSize;
    ctx.strokeStyle =
      toolMode === "erase" ? "rgba(255, 255, 255, 0.92)" : markupColor;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.01, y + 0.01);
    ctx.stroke();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setCursorPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      visible: true,
    });
    if (!isDrawing || (toolMode !== "erase" && toolMode !== "markup")) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPointerCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    const ctx = canvasRef.current?.getContext("2d");
    ctx?.closePath();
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

  const handleSendComments = () => {
    const filled = commentPins.filter((p) => p.text.trim().length > 0);
    if (filled.length === 0) {
      toast.info("Type a comment on at least one pin first.");
      return;
    }
    const notes = filled
      .map(
        (p) =>
          `Pin #${p.number} (position ${Math.round(p.xPercent)}% horizontal, ${Math.round(
            p.yPercent
          )}% vertical): "${p.text.trim()}"`
      )
      .join("; ");
    const instruction = `Update the previous image (${prompt}) with these requested edits: ${notes}`;
    if (onSubmitAction) {
      onSubmitAction(instruction, activeSrc);
      onClose();
    } else {
      navigator.clipboard.writeText(instruction);
      toast.success("Image edit comments copied to clipboard");
    }
  };

  const handleApplyBrushEdit = () => {
    const modeLabel = toolMode === "erase" ? "Erase/remove the highlighted painted area cleanly" : "Apply the marked edits to the highlighted area";
    const instruction = `${modeLabel} in the previous image (${prompt}) while keeping the rest consistent and crisp.`;
    if (onSubmitAction) {
      onSubmitAction(instruction, activeSrc);
      onClose();
    } else {
      handleDownloadEdited();
    }
  };

  const handleDownloadEdited = async () => {
    try {
      toast.loading("Preparing download...", { id: "img-edit-dl" });
      const img = imgRef.current;
      const overlayCanvas = canvasRef.current;
      if (img && overlayCanvas && undoStack.length > 0) {
        const exportCanvas = document.createElement("canvas");
        exportCanvas.width = img.naturalWidth || overlayCanvas.width;
        exportCanvas.height = img.naturalHeight || overlayCanvas.height;
        const ctx = exportCanvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, exportCanvas.width, exportCanvas.height);
          ctx.drawImage(overlayCanvas, 0, 0, exportCanvas.width, exportCanvas.height);
          const dataUrl = exportCanvas.toDataURL("image/png");
          const a = document.createElement("a");
          a.href = dataUrl;
          a.download = `edited_visual_${Date.now()}.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          toast.success("Downloaded edited image", { id: "img-edit-dl" });
          return;
        }
      }

      const res = await fetch(activeSrc);
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `generated_visual_${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      toast.success("Download started", { id: "img-edit-dl" });
    } catch {
      window.open(activeSrc, "_blank");
      toast.success("Opened image in new tab", { id: "img-edit-dl" });
    }
  };

  const handleShare = () => {
    navigator.clipboard.writeText(activeSrc);
    toast.success("Image link copied to clipboard");
  };

  if (!isOpen || typeof document === "undefined") return null;

  const isBrushMode = toolMode === "erase" || toolMode === "markup";
  const hasFilledComments = commentPins.some((p) => p.text.trim().length > 0);

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[120] bg-[#FAF9F6]/95 dark:bg-[#141413]/95 backdrop-blur-md flex flex-col justify-between select-none"
      onClick={() => {
        if (toolMode === "view") onClose();
      }}
    >
      {/* TOP BAR (Matching Ref 1) */}
      <div
        className="w-full flex items-center justify-between px-4 py-3 z-30"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left: Image pill */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white dark:bg-[#242321] border border-[#E8E4DB] dark:border-[#383532] shadow-2xs text-xs font-medium text-[#1C1B19] dark:text-[#EDEDEB]">
            <ImageIcon className="w-3.5 h-3.5 text-neutral-500" />
            <span>Image</span>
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
            onClick={handleDownloadEdited}
            title="Download"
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

          {onSubmitAction && (
            <button
              type="button"
              onClick={() => {
                onSubmitAction(`Regenerate an improved version of: ${prompt}`, activeSrc);
                onClose();
              }}
              title="Regenerate variation"
              className="w-8 h-8 rounded-full bg-white dark:bg-[#242321] border border-[#E8E4DB] dark:border-[#383532] flex items-center justify-center text-[#1C1B19] dark:text-[#EDEDEB] hover:bg-neutral-50 dark:hover:bg-[#2C2A27] cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
            </button>
          )}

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

      {/* MAIN AREA WITH OPTIONAL LEFT THUMBNAILS + CENTER CANVAS */}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center relative px-4 overflow-auto">
        {/* Left Thumbnail Rail when multiple images exist */}
        {imagesList.length > 1 && (
          <div
            className="hidden md:flex flex-col gap-2 absolute left-4 top-2 z-20 max-h-[70vh] overflow-y-auto py-1"
            onClick={(e) => e.stopPropagation()}
          >
            {imagesList.map((item, idx) => {
              const selected = item.src === activeSrc;
              return (
                <button
                  key={`${item.src}-${idx}`}
                  type="button"
                  onClick={() => setActiveSrc(item.src)}
                  className={`w-12 h-12 rounded-xl overflow-hidden border-2 transition-all bg-white cursor-pointer ${
                    selected
                      ? "border-[#1C1B19] dark:border-white shadow-md scale-105"
                      : "border-transparent opacity-70 hover:opacity-100"
                  }`}
                >
                  <img src={item.src} alt={item.alt || "Thumbnail"} className="w-full h-full object-cover" />
                </button>
              );
            })}
          </div>
        )}

        {/* Center Image + Interactive Canvas + Comment Pins Stage */}
        <div
          ref={stageRef}
          onClick={(e) => {
            e.stopPropagation();
            if (toolMode === "comment") handleStageClickForComment(e);
          }}
          className={`relative inline-flex items-center justify-center rounded-2xl bg-white shadow-[0_12px_40px_rgba(0,0,0,0.12)] border border-black/5 overflow-visible ${
            toolMode === "comment" ? "cursor-crosshair" : isBrushMode ? "cursor-none" : "cursor-default"
          }`}
          style={{
            maxWidth: fitMode === "fit" ? "82vw" : "none",
            maxHeight: fitMode === "fit" ? "74vh" : "none",
          }}
        >
          <img
            ref={imgRef}
            src={activeSrc}
            alt={prompt}
            crossOrigin="anonymous"
            onLoad={syncCanvasSize}
            className={`block rounded-2xl select-none pointer-events-none ${
              fitMode === "fit" ? "max-w-[82vw] max-h-[74vh] object-contain" : "max-w-none"
            }`}
          />

          {/* Drawing / Erase Overlay Canvas */}
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => {
              handlePointerUp();
              setCursorPos((p) => ({ ...p, visible: false }));
            }}
            className={`absolute inset-0 w-full h-full rounded-2xl ${
              isBrushMode ? "pointer-events-auto z-20" : "pointer-events-none z-10"
            }`}
          />

          {/* Circular Brush Cursor (appears in Erase / Markup mode when hovering over image) */}
          {isBrushMode && cursorPos.visible && (
            <div
              style={{
                left: cursorPos.x - brushSize / 2,
                top: cursorPos.y - brushSize / 2,
                width: brushSize,
                height: brushSize,
              }}
              className="pointer-events-none absolute z-30 rounded-full border-2 border-[#1C1B19] bg-white/30 shadow-[0_0_0_1.5px_rgba(255,255,255,0.9)]"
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
                    className={`absolute top-1/2 -translate-y-1/2 flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white dark:bg-[#242321] border border-[#E8E4DB] dark:border-[#383532] shadow-2xl min-w-[240px] z-40 ${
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
        className="w-full flex items-center justify-center py-4 px-4 z-30"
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
              disabled={commentUndo.length === 0}
              title="Undo pin"
              className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleCommentRedo}
              disabled={commentRedo.length === 0}
              title="Redo pin"
              className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleSendComments}
              disabled={!hasFilledComments}
              className={`px-3 py-1 rounded-lg font-medium flex items-center gap-1 transition-colors cursor-pointer ${
                hasFilledComments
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
              {toolMode === "erase" ? "Erase Brush" : "Markup"}
            </span>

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
                min={8}
                max={72}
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
              onClick={handleCanvasClear}
              disabled={undoStack.length === 0}
              title="Clear strokes"
              className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleApplyBrushEdit}
              className="px-3 py-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium flex items-center gap-1 cursor-pointer"
            >
              <Send className="w-3 h-3" />
              <span>{onSubmitAction ? "Apply" : "Save"}</span>
            </button>

            <button
              type="button"
              onClick={() => setToolMode("view")}
              title="Done"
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
                onClick={() => setSelectedRatio(ratio)}
                className={`px-2 py-1 rounded-lg font-mono cursor-pointer ${
                  selectedRatio === ratio ? "bg-white text-black font-semibold" : "hover:bg-white/10"
                }`}
              >
                {ratio}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                if (onSubmitAction) {
                  onSubmitAction(`Recreate this visual in ${selectedRatio} aspect ratio: ${prompt}`, activeSrc);
                  onClose();
                } else {
                  setToolMode("view");
                }
              }}
              className="px-3 py-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium cursor-pointer"
            >
              Apply
            </button>
            <button
              type="button"
              onClick={() => setToolMode("view")}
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
              onClick={() => {
                if (onSubmitAction) {
                  onSubmitAction(`Remove the background cleanly (transparent/clean white background) from: ${prompt}`, activeSrc);
                  onClose();
                } else {
                  toast.info("Open from Workspace chat to regenerate without background.");
                }
              }}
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
              onClick={() => setToolMode("resize")}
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
