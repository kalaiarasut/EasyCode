"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Binary,
  BookOpen,
  BrainCircuit,
  Bug,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Cpu,
  Database,
  FolderCode,
  FolderInput,
  FolderPlus,
  GitBranch,
  Layers,
  Lock,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Rocket,
  Share2,
  Sparkles,
  Terminal,
  Trash2,
  Unlock,
  X,
} from "lucide-react";

export type FolderIconId =
  | "code"
  | "cpu"
  | "branch"
  | "binary"
  | "terminal"
  | "database"
  | "layers"
  | "brain"
  | "rocket"
  | "bug"
  | "book"
  | "sparkles";

export interface WorkspaceFolder {
  id: string;
  name: string;
  icon: FolderIconId;
  createdAt: number;
}

export interface WorkspaceSidebarChatItem {
  id: string;
  title: string;
  folderId?: string | null;
  isPinned?: boolean;
  isLocked?: boolean;
  customTitle?: boolean;
  isNaming?: boolean;
}

export const FOLDER_ICON_OPTIONS: Array<{
  id: FolderIconId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "code", label: "Algorithms", icon: Code2 },
  { id: "cpu", label: "Optimization", icon: Cpu },
  { id: "branch", label: "Graphs & Trees", icon: GitBranch },
  { id: "binary", label: "Data Structures", icon: Binary },
  { id: "terminal", label: "Systems & CLI", icon: Terminal },
  { id: "database", label: "Databases & SQL", icon: Database },
  { id: "layers", label: "System Design", icon: Layers },
  { id: "brain", label: "AI & ML", icon: BrainCircuit },
  { id: "rocket", label: "Contests", icon: Rocket },
  { id: "bug", label: "Debugging", icon: Bug },
  { id: "book", label: "Study Notes", icon: BookOpen },
  { id: "sparkles", label: "Generations", icon: Sparkles },
];

export function renderFolderIcon(iconId?: FolderIconId, className = "w-3.5 h-3.5") {
  const matched = FOLDER_ICON_OPTIONS.find((opt) => opt.id === iconId) || FOLDER_ICON_OPTIONS[0];
  const IconComp = matched.icon;
  return <IconComp className={className} />;
}

interface WorkspaceSidebarHistoryProps {
  items: WorkspaceSidebarChatItem[];
  folders: WorkspaceFolder[];
  activeChatId: string | null;
  onSelectChat: (id: string) => void;
  onTogglePin: (id: string) => void;
  onRenameChat: (id: string, newTitle: string) => void;
  onShareChat: (id: string) => void;
  onToggleLockChat: (id: string) => void;
  onMoveChatToFolder: (chatId: string, folderId: string | null) => void;
  onDeleteChat: (id: string) => void;
  onCreateFolder: (name: string, icon: FolderIconId) => WorkspaceFolder;
  onRenameFolder: (folderId: string, name: string, icon?: FolderIconId) => void;
  onDeleteFolder: (folderId: string) => void;
  onStartChatInFolder: (folderId: string) => void;
  onClearHistory: () => void;
}

export default function WorkspaceSidebarHistory({
  items,
  folders,
  activeChatId,
  onSelectChat,
  onTogglePin,
  onRenameChat,
  onShareChat,
  onToggleLockChat,
  onMoveChatToFolder,
  onDeleteChat,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onStartChatInFolder,
  onClearHistory,
}: WorkspaceSidebarHistoryProps) {
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(() => new Set());
  const [draggedChatId, setDraggedChatId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null); // "pinned" | "recent" | folderId

  // Pin hover tooltip state (rendered in fixed portal so scroll container never pops/clips)
  const [pinTooltip, setPinTooltip] = useState<{ text: string; top: number; left: number } | null>(null);
  const [openMenuChatId, setOpenMenuChatId] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [showMoveSubmenu, setShowMoveSubmenu] = useState<boolean>(false);
  const [renamingChatId, setRenamingChatId] = useState<string | null>(null);
  const [renameChatDraft, setRenameChatDraft] = useState<string>("");

  // Folder context menu state
  const [openMenuFolderId, setOpenMenuFolderId] = useState<string | null>(null);
  const [folderMenuPos, setFolderMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderDraft, setRenameFolderDraft] = useState<string>("");

  // Create / Edit Folder Modal State
  const [folderModalMode, setFolderModalMode] = useState<{
    open: boolean;
    editFolder?: WorkspaceFolder | null;
    pendingMoveChatId?: string | null;
  }>({ open: false });
  const [modalFolderName, setModalFolderName] = useState<string>("");
  const [modalFolderIcon, setModalFolderIcon] = useState<FolderIconId>("code");

  const menuRef = useRef<HTMLDivElement>(null);
  const folderMenuRef = useRef<HTMLDivElement>(null);
  const dwellTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Close menus on outside click or Escape
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        openMenuChatId &&
        menuRef.current &&
        !menuRef.current.contains(e.target as Node)
      ) {
        setOpenMenuChatId(null);
        setShowMoveSubmenu(false);
      }
      if (
        openMenuFolderId &&
        folderMenuRef.current &&
        !folderMenuRef.current.contains(e.target as Node)
      ) {
        setOpenMenuFolderId(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenMenuChatId(null);
        setShowMoveSubmenu(false);
        setOpenMenuFolderId(null);
        setRenamingChatId(null);
        setRenamingFolderId(null);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [openMenuChatId, openMenuFolderId]);

  const pinnedItems = items.filter((it) => Boolean(it.isPinned));
  const folderIdsSet = new Set(folders.map((f) => f.id));
  const recentItems = items.filter(
    (it) => !it.isPinned && (!it.folderId || !folderIdsSet.has(it.folderId))
  );

  const openChatMenu = (chatId: string, e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setOpenMenuFolderId(null);
    if (openMenuChatId === chatId) {
      setOpenMenuChatId(null);
      setShowMoveSubmenu(false);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuHeight = 275;
    const top = Math.min(
      Math.max(12, rect.bottom + 6),
      (typeof window !== "undefined" ? window.innerHeight : 800) - menuHeight
    );
    const left = Math.min(
      Math.max(12, rect.left - 140),
      (typeof window !== "undefined" ? window.innerWidth : 1200) - 220
    );
    setMenuPos({ top, left });
    setShowMoveSubmenu(false);
    setOpenMenuChatId(chatId);
  };

  const openFolderMenu = (folderId: string, e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setOpenMenuChatId(null);
    if (openMenuFolderId === folderId) {
      setOpenMenuFolderId(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const top = Math.min(
      Math.max(12, rect.bottom + 6),
      (typeof window !== "undefined" ? window.innerHeight : 800) - 180
    );
    const left = Math.min(
      Math.max(12, rect.left - 120),
      (typeof window !== "undefined" ? window.innerWidth : 1200) - 200
    );
    setFolderMenuPos({ top, left });
    setOpenMenuFolderId(folderId);
  };

  const toggleFolderExpand = (folderId: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  };

  const handleOpenCreateFolder = (pendingMoveChatId?: string | null) => {
    setOpenMenuChatId(null);
    setOpenMenuFolderId(null);
    setShowMoveSubmenu(false);
    setModalFolderName("");
    setModalFolderIcon("code");
    setFolderModalMode({ open: true, editFolder: null, pendingMoveChatId: pendingMoveChatId || null });
  };

  const handleOpenEditFolder = (folder: WorkspaceFolder) => {
    setOpenMenuFolderId(null);
    setModalFolderName(folder.name);
    setModalFolderIcon(folder.icon);
    setFolderModalMode({ open: true, editFolder: folder, pendingMoveChatId: null });
  };

  const handleSubmitFolderModal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = modalFolderName.trim();
    if (!trimmed) return;
    if (folderModalMode.editFolder) {
      onRenameFolder(folderModalMode.editFolder.id, trimmed, modalFolderIcon);
    } else {
      const created = onCreateFolder(trimmed, modalFolderIcon);
      setExpandedFolders((prev) => new Set([...Array.from(prev), created.id]));
      if (folderModalMode.pendingMoveChatId) {
        onMoveChatToFolder(folderModalMode.pendingMoveChatId, created.id);
      }
    }
    setFolderModalMode({ open: false });
  };

  // Drag-and-Drop Handlers
  const handleDragStart = (chatId: string, e: React.DragEvent<HTMLDivElement>) => {
    setDraggedChatId(chatId);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", chatId);
  };

  const handleDragEnd = () => {
    setDraggedChatId(null);
    setDropTarget(null);
    if (dwellTimerRef.current) {
      clearTimeout(dwellTimerRef.current);
      dwellTimerRef.current = null;
    }
  };

  const handleDragOverFolder = (folderId: string, e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dropTarget !== folderId) {
      setDropTarget(folderId);
      if (dwellTimerRef.current) clearTimeout(dwellTimerRef.current);
      dwellTimerRef.current = setTimeout(() => {
        setExpandedFolders((prev) => new Set([...Array.from(prev), folderId]));
      }, 450);
    }
  };

  const handleDropOnFolder = (folderId: string, e: React.DragEvent) => {
    e.preventDefault();
    const chatId = draggedChatId || e.dataTransfer.getData("text/plain");
    if (chatId) {
      onMoveChatToFolder(chatId, folderId);
      setExpandedFolders((prev) => new Set([...Array.from(prev), folderId]));
    }
    handleDragEnd();
  };

  const handleDropOnPinned = (e: React.DragEvent) => {
    e.preventDefault();
    const chatId = draggedChatId || e.dataTransfer.getData("text/plain");
    if (chatId) {
      const target = items.find((x) => x.id === chatId);
      if (target && !target.isPinned) {
        onTogglePin(chatId);
      }
    }
    handleDragEnd();
  };

  const handleDropOnRecent = (e: React.DragEvent) => {
    e.preventDefault();
    const chatId = draggedChatId || e.dataTransfer.getData("text/plain");
    if (chatId) {
      const target = items.find((x) => x.id === chatId);
      if (target?.folderId) {
        onMoveChatToFolder(chatId, null);
      }
      if (target?.isPinned) {
        onTogglePin(chatId);
      }
    }
    handleDragEnd();
  };

  const activeMenuChat = openMenuChatId ? items.find((i) => i.id === openMenuChatId) || null : null;
  const activeMenuFolder = openMenuFolderId
    ? folders.find((f) => f.id === openMenuFolderId) || null
    : null;

  const renderChatRow = (item: WorkspaceSidebarChatItem, nestedInFolder = false) => {
    const isActive = activeChatId === item.id;
    const isMenuOpen = openMenuChatId === item.id;
    const isRenaming = renamingChatId === item.id;
    const isBeingDragged = draggedChatId === item.id;

    return (
      <div
        key={item.id}
        draggable={!isRenaming}
        onDragStart={(e: any) => handleDragStart(item.id, e)}
        onDragEnd={handleDragEnd}
        onClick={() => {
          if (!isRenaming) onSelectChat(item.id);
        }}
        className={`relative w-full text-left px-2.5 py-1.5 rounded-xl text-xs transition-colors cursor-pointer group flex items-center justify-between gap-1.5 ${
          nestedInFolder ? "pl-3" : ""
        } ${
          isBeingDragged ? "opacity-45" : "opacity-100"
        } ${
          isActive
            ? "bg-black/[0.06] dark:bg-white/[0.09] text-[#1C1B19] dark:text-white font-medium shadow-2xs"
            : isMenuOpen
            ? "bg-black/[0.05] dark:bg-white/[0.07] text-[#1C1B19] dark:text-white"
            : "hover:bg-black/[0.04] dark:hover:bg-white/[0.04] text-[#3A3733] dark:text-[#C5C2BA]"
        }`}
        title={item.title}
      >
        <div className="flex-1 min-w-0 flex items-center gap-1.5">
          {item.isLocked && (
            <Lock className="w-3 h-3 text-amber-500/80 shrink-0" />
          )}
          {isRenaming ? (
            <input
              type="text"
              autoFocus
              value={renameChatDraft}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setRenameChatDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const next = renameChatDraft.trim();
                  if (next) onRenameChat(item.id, next);
                  setRenamingChatId(null);
                } else if (e.key === "Escape") {
                  setRenamingChatId(null);
                }
              }}
              onBlur={() => {
                const next = renameChatDraft.trim();
                if (next && next !== item.title) onRenameChat(item.id, next);
                setRenamingChatId(null);
              }}
              className="w-full bg-white dark:bg-[#141413] border border-[#DFDAD0] dark:border-[#383532] rounded-md px-1.5 py-0.5 text-xs text-[#1C1B19] dark:text-[#EDEDEB] outline-hidden"
            />
          ) : (
            <span className="truncate font-medium leading-snug group-hover:text-black dark:group-hover:text-white">
              {item.title}
            </span>
          )}
        </div>

        {/* Hover-only Pin & Three Dots Actions (opacity transition — zero layout shift / zero pop) */}
        {!isRenaming && (
          <div
            className={`flex items-center gap-0.5 shrink-0 transition-opacity duration-150 ${
              isMenuOpen
                ? "opacity-100 pointer-events-auto"
                : "opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Pin Action Button */}
            <button
              type="button"
              onMouseEnter={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setPinTooltip({
                  text: item.isPinned ? "Unpin chat" : "Pin chat",
                  top: Math.max(8, r.top - 28),
                  left: r.left + r.width / 2,
                });
              }}
              onMouseLeave={() => setPinTooltip(null)}
              onClick={(e) => {
                e.stopPropagation();
                setPinTooltip(null);
                onTogglePin(item.id);
              }}
              aria-label={item.isPinned ? "Unpin chat" : "Pin chat"}
              className={`p-1 rounded-md transition-colors cursor-pointer ${
                item.isPinned
                  ? "text-[#1C1B19] dark:text-white bg-black/[0.06] dark:bg-white/[0.12]"
                  : "text-neutral-500 hover:text-[#1C1B19] dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
              }`}
            >
              {item.isPinned ? (
                <PinOff className="w-3.5 h-3.5" />
              ) : (
                <Pin className="w-3.5 h-3.5" />
              )}
            </button>

            {/* Three Dots Menu Trigger */}
            <button
              type="button"
              onClick={(e) => openChatMenu(item.id, e)}
              aria-label={`More options for ${item.title}`}
              className={`p-1 rounded-md transition-colors cursor-pointer ${
                isMenuOpen
                  ? "bg-black/[0.08] dark:bg-white/[0.12] text-[#1C1B19] dark:text-white"
                  : "text-neutral-500 hover:text-[#1C1B19] dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
              }`}
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 pt-2 border-t border-[#E8E4DB] dark:border-[#2D2B28]">
      <div className="flex-1 overflow-y-auto thin-scrollbar pr-1 space-y-4 min-h-0">
        {/* 1. PINNED SECTION */}
        {(pinnedItems.length > 0 || draggedChatId) && (
          <section
            onDragOver={(e) => {
              e.preventDefault();
              setDropTarget("pinned");
            }}
            onDragLeave={() => {
              if (dropTarget === "pinned") setDropTarget(null);
            }}
            onDrop={handleDropOnPinned}
            className={`space-y-1 rounded-xl transition-all ${
              dropTarget === "pinned"
                ? "bg-amber-500/[0.08] ring-1 ring-amber-500/40 p-1.5"
                : ""
            }`}
          >
            <div className="flex items-center justify-between text-[11px] text-[#8C877D] dark:text-[#6E6A63] font-semibold tracking-wider uppercase px-2">
              <span className="flex items-center gap-1.5">
                <Pin className="w-3 h-3 opacity-80" />
                <span>Pinned</span>
              </span>
              {pinnedItems.length > 0 && (
                <span className="text-[10px] font-mono opacity-60">{pinnedItems.length}</span>
              )}
            </div>

            {pinnedItems.length === 0 ? (
              <div className="px-2 py-1.5 text-[11px] text-[#8C877D] dark:text-[#6E6A63] italic">
                Drop chat here to pin
              </div>
            ) : (
              <div className="space-y-0.5">
                <AnimatePresence initial={false}>
                  {pinnedItems.map((item) => renderChatRow(item))}
                </AnimatePresence>
              </div>
            )}
          </section>
        )}

        {/* 2. FOLDERS SECTION */}
        <section className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#8C877D] dark:text-[#6E6A63] font-semibold tracking-wider uppercase px-2">
            <span>Folders</span>
            <button
              type="button"
              onClick={() => handleOpenCreateFolder(null)}
              className="p-0.5 rounded hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-[#1C1B19] dark:hover:text-white transition-colors cursor-pointer"
              title="Create Folder"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {folders.length === 0 ? (
            <button
              type="button"
              onClick={() => handleOpenCreateFolder(null)}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl border border-dashed border-[#DFDAD0] dark:border-[#383532] text-xs text-[#8C877D] dark:text-[#6E6A63] hover:text-[#1C1B19] dark:hover:text-white hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5 shrink-0" />
              <span>New Folder</span>
            </button>
          ) : (
            <div className="space-y-1">
              <AnimatePresence initial={false}>
                {folders.map((folder) => {
                  const isExpanded = expandedFolders.has(folder.id);
                  const folderChats = items.filter((it) => it.folderId === folder.id && !it.isPinned);
                  const isDropHovered = dropTarget === folder.id;
                  const isRenamingFolder = renamingFolderId === folder.id;
                  const isFolderMenuOpen = openMenuFolderId === folder.id;

                  return (
                    <div
                      key={folder.id}
                      onDragOver={(e) => handleDragOverFolder(folder.id, e)}
                      onDragLeave={() => {
                        if (dropTarget === folder.id) setDropTarget(null);
                      }}
                      onDrop={(e) => handleDropOnFolder(folder.id, e)}
                      className={`rounded-xl transition-colors duration-150 ${
                        isDropHovered
                          ? "ring-2 ring-emerald-500/45 bg-emerald-500/[0.07] dark:bg-emerald-500/[0.1]"
                          : ""
                      }`}
                    >
                      <div
                        onClick={() => {
                          if (!isRenamingFolder) toggleFolderExpand(folder.id);
                        }}
                        className={`w-full flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-xl text-xs cursor-pointer group transition-colors ${
                          isFolderMenuOpen
                            ? "bg-black/[0.05] dark:bg-white/[0.07] text-[#1C1B19] dark:text-white"
                            : "hover:bg-black/[0.04] dark:hover:bg-white/[0.04] text-[#3A3733] dark:text-[#C5C2BA]"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          <span className="text-neutral-400 shrink-0">
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </span>
                          <span className="text-[#524E48] dark:text-[#A8A49D] shrink-0">
                            {renderFolderIcon(folder.icon, "w-3.5 h-3.5")}
                          </span>
                          {isRenamingFolder ? (
                            <input
                              type="text"
                              autoFocus
                              value={renameFolderDraft}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => setRenameFolderDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  const next = renameFolderDraft.trim();
                                  if (next) onRenameFolder(folder.id, next);
                                  setRenamingFolderId(null);
                                } else if (e.key === "Escape") {
                                  setRenamingFolderId(null);
                                }
                              }}
                              onBlur={() => {
                                const next = renameFolderDraft.trim();
                                if (next && next !== folder.name) onRenameFolder(folder.id, next);
                                setRenamingFolderId(null);
                              }}
                              className="w-full bg-white dark:bg-[#141413] border border-[#DFDAD0] dark:border-[#383532] rounded-md px-1.5 py-0.5 text-xs text-[#1C1B19] dark:text-[#EDEDEB] outline-hidden"
                            />
                          ) : (
                            <span className="font-medium truncate">{folder.name}</span>
                          )}
                        </div>

                        {!isRenamingFolder && (
                          <div className="relative flex items-center justify-end w-7 shrink-0">
                            <span
                              className={`text-[10px] font-mono text-neutral-400 transition-opacity duration-150 ${
                                isFolderMenuOpen ? "opacity-0" : "group-hover:opacity-0"
                              }`}
                            >
                              {folderChats.length}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => openFolderMenu(folder.id, e)}
                              aria-label={`Folder actions for ${folder.name}`}
                              className={`absolute right-0 p-1 rounded-md transition-opacity duration-150 cursor-pointer ${
                                isFolderMenuOpen
                                  ? "opacity-100 pointer-events-auto bg-black/[0.08] dark:bg-white/[0.12] text-[#1C1B19] dark:text-white"
                                  : "opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto text-neutral-500 hover:text-[#1C1B19] dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
                              }`}
                            >
                              <MoreHorizontal className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.18, ease: "easeOut" }}
                            className="overflow-hidden pl-3 ml-2.5 border-l border-[#E8E4DB] dark:border-[#2D2B28] space-y-0.5 mt-0.5 pb-1"
                          >
                            {folderChats.length === 0 ? (
                              <div className="px-2 py-1.5 text-[11px] text-[#8C877D] dark:text-[#6E6A63]">
                                Drag chats here
                              </div>
                            ) : (
                              folderChats.map((chat) => renderChatRow(chat, true))
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </section>

        {/* 3. RECENT SECTION */}
        <section
          onDragOver={(e) => {
            e.preventDefault();
            setDropTarget("recent");
          }}
          onDragLeave={() => {
            if (dropTarget === "recent") setDropTarget(null);
          }}
          onDrop={handleDropOnRecent}
          className={`space-y-1 rounded-xl transition-all ${
            dropTarget === "recent"
              ? "bg-black/[0.03] dark:bg-white/[0.04] ring-1 ring-[#DFDAD0] dark:ring-[#383532] p-1"
              : ""
          }`}
        >
          <div className="flex items-center justify-between text-[11px] text-[#8C877D] dark:text-[#6E6A63] font-semibold tracking-wider uppercase px-2">
            <span>Recent</span>
            {items.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="hover:text-neutral-900 dark:hover:text-white lowercase text-[10px] opacity-70 cursor-pointer"
                title="Clear unlocked history"
              >
                clear
              </button>
            )}
          </div>

          {recentItems.length === 0 && items.length === 0 ? (
            <div className="p-3 text-center text-xs text-[#8C877D] dark:text-[#6E6A63] space-y-1">
              <p>No recent challenges</p>
              <p className="text-[10px] opacity-70">Type below to generate your first problem.</p>
            </div>
          ) : recentItems.length === 0 ? (
            <div className="px-2 py-1.5 text-[11px] text-[#8C877D] dark:text-[#6E6A63]">
              All chats organized above
            </div>
          ) : (
            <div className="space-y-0.5">
              <AnimatePresence initial={false}>
                {recentItems.map((item) => renderChatRow(item))}
              </AnimatePresence>
            </div>
          )}
        </section>
      </div>

      {/* PORTAL: PIN CHAT HOVER TOOLTIP */}
      {typeof document !== "undefined" &&
        pinTooltip &&
        createPortal(
          <div
            style={{ top: pinTooltip.top, left: pinTooltip.left }}
            className="fixed -translate-x-1/2 pointer-events-none z-[120] whitespace-nowrap px-2.5 py-0.5 rounded-full bg-[#1C1B19] text-white dark:bg-white dark:text-[#1C1B19] text-[11px] font-semibold shadow-lg"
          >
            {pinTooltip.text}
          </div>,
          document.body
        )}

      {/* PORTAL: CHAT THREE-DOTS CONTEXT MENU (Reference 2 layout matching EasyCode Theme) */}
      {typeof document !== "undefined" &&
        activeMenuChat &&
        createPortal(
          <div
            ref={menuRef}
            style={{ top: menuPos.top, left: menuPos.left }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-[100] w-48 rounded-2xl bg-[#FAF8F5] dark:bg-[#242321] border border-[#E8E4DB] dark:border-[#383531] shadow-2xl p-1.5 text-xs text-[#1C1B19] dark:text-[#EDEDEB]"
          >
            <button
              type="button"
              onClick={() => {
                onTogglePin(activeMenuChat.id);
                setOpenMenuChatId(null);
              }}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                {activeMenuChat.isPinned ? <PinOff className="w-3.5 h-3.5 opacity-80" /> : <Pin className="w-3.5 h-3.5 opacity-80" />}
                <span>{activeMenuChat.isPinned ? "Unpin" : "Pin"}</span>
              </span>
              <span className="text-[10px] text-neutral-400 font-mono">P</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setRenamingChatId(activeMenuChat.id);
                setRenameChatDraft(activeMenuChat.title);
                setOpenMenuChatId(null);
              }}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Pencil className="w-3.5 h-3.5 opacity-80" />
                <span>Rename</span>
              </span>
              <span className="text-[10px] text-neutral-400 font-mono">R</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onShareChat(activeMenuChat.id);
                setOpenMenuChatId(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5 opacity-80" />
              <span>Share</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onToggleLockChat(activeMenuChat.id);
                setOpenMenuChatId(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
            >
              {activeMenuChat.isLocked ? (
                <>
                  <Unlock className="w-3.5 h-3.5 text-amber-500" />
                  <span>Unlock</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 opacity-80" />
                  <span>Lock</span>
                </>
              )}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowMoveSubmenu((prev) => !prev)}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <FolderInput className="w-3.5 h-3.5 opacity-80" />
                  <span>Move to folder</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
              </button>

              {showMoveSubmenu && (
                <div className="mt-1 mb-1 pl-2 space-y-0.5 border-l border-[#E8E4DB] dark:border-[#383531] ml-2 max-h-40 overflow-y-auto">
                  {folders.map((f) => {
                    const isCurrent = activeMenuChat.folderId === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          onMoveChatToFolder(activeMenuChat.id, f.id);
                          setExpandedFolders((prev) => new Set([...Array.from(prev), f.id]));
                          setOpenMenuChatId(null);
                          setShowMoveSubmenu(false);
                        }}
                        className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-[11px] cursor-pointer"
                      >
                        <span className="flex items-center gap-2 truncate">
                          {renderFolderIcon(f.icon, "w-3 h-3 opacity-80")}
                          <span className="truncate">{f.name}</span>
                        </span>
                        {isCurrent && <Check className="w-3 h-3 text-emerald-500 shrink-0" />}
                      </button>
                    );
                  })}
                  {activeMenuChat.folderId && (
                    <button
                      type="button"
                      onClick={() => {
                        onMoveChatToFolder(activeMenuChat.id, null);
                        setOpenMenuChatId(null);
                        setShowMoveSubmenu(false);
                      }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-[11px] text-neutral-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      <span>Remove from folder</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleOpenCreateFolder(activeMenuChat.id)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-[11px] text-emerald-600 dark:text-emerald-400 font-medium cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>New Folder...</span>
                  </button>
                </div>
              )}
            </div>

            <div className="my-1 border-t border-[#E8E4DB] dark:border-[#383531]" />

            <button
              type="button"
              onClick={() => {
                onDeleteChat(activeMenuChat.id);
                setOpenMenuChatId(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>,
          document.body
        )}

      {/* PORTAL: FOLDER THREE-DOTS CONTEXT MENU */}
      {typeof document !== "undefined" &&
        activeMenuFolder &&
        createPortal(
          <div
            ref={folderMenuRef}
            style={{ top: folderMenuPos.top, left: folderMenuPos.left }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-[100] w-44 rounded-2xl bg-[#FAF8F5] dark:bg-[#242321] border border-[#E8E4DB] dark:border-[#383531] shadow-2xl p-1.5 text-xs text-[#1C1B19] dark:text-[#EDEDEB]"
          >
            <button
              type="button"
              onClick={() => {
                onStartChatInFolder(activeMenuFolder.id);
                setExpandedFolders((prev) => new Set([...Array.from(prev), activeMenuFolder.id]));
                setOpenMenuFolderId(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 opacity-80" />
              <span>New chat here</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setRenamingFolderId(activeMenuFolder.id);
                setRenameFolderDraft(activeMenuFolder.name);
                setOpenMenuFolderId(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 opacity-80" />
              <span>Rename</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenEditFolder(activeMenuFolder)}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
            >
              <FolderCode className="w-3.5 h-3.5 opacity-80" />
              <span>Change icon</span>
            </button>

            <div className="my-1 border-t border-[#E8E4DB] dark:border-[#383531]" />

            <button
              type="button"
              onClick={() => {
                onDeleteFolder(activeMenuFolder.id);
                setOpenMenuFolderId(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete folder</span>
            </button>
          </div>,
          document.body
        )}

      {/* CREATE / EDIT FOLDER MODAL (Warm Cream / Dark Obsidian Theme) */}
      {typeof document !== "undefined" &&
        folderModalMode.open &&
        createPortal(
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              onSubmit={handleSubmitFolderModal}
              className="w-full max-w-sm rounded-2xl bg-[#FAF8F5] dark:bg-[#1C1B19] border border-[#E8E4DB] dark:border-[#383531] text-[#1C1B19] dark:text-[#EDEDEB] shadow-2xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="p-2 rounded-xl bg-[#ECE8DF] dark:bg-[#282624] border border-[#DFDAD0] dark:border-[#383532]">
                    {renderFolderIcon(modalFolderIcon, "w-4 h-4")}
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold">
                      {folderModalMode.editFolder ? "Edit Folder" : "New Folder"}
                    </h3>
                    <p className="text-[11px] text-[#8C877D] dark:text-[#8E8A82]">
                      Organize problems & AI sessions
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setFolderModalMode({ open: false })}
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-[#524E48] dark:text-[#A8A49D]">
                  Folder Name
                </label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={modalFolderName}
                  onChange={(e) => setModalFolderName(e.target.value)}
                  placeholder="e.g. Dynamic Programming, System Design"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#141413] border border-[#DFDAD0] dark:border-[#383532] text-xs text-[#1C1B19] dark:text-[#EDEDEB] outline-hidden focus:border-neutral-500"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-medium text-[#524E48] dark:text-[#A8A49D]">
                  Choose Icon
                </label>
                <div className="grid grid-cols-6 gap-1.5">
                  {FOLDER_ICON_OPTIONS.map((opt) => {
                    const IconComp = opt.icon;
                    const selected = modalFolderIcon === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setModalFolderIcon(opt.id)}
                        title={opt.label}
                        className={`h-9 rounded-xl flex items-center justify-center border transition-all cursor-pointer ${
                          selected
                            ? "bg-[#3A3733] text-white dark:bg-white dark:text-[#1C1B19] border-transparent shadow-xs scale-105"
                            : "bg-white/70 dark:bg-[#242321] text-[#524E48] dark:text-[#A8A49D] border-[#E8E4DB] dark:border-[#383532] hover:bg-white dark:hover:bg-[#2C2A27]"
                        }`}
                      >
                        <IconComp className="w-4 h-4" />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setFolderModalMode({ open: false })}
                  className="px-3.5 py-1.5 rounded-xl border border-[#DFDAD0] dark:border-[#383532] text-xs font-medium text-[#524E48] dark:text-[#A8A49D] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl bg-[#1C1B19] text-white dark:bg-white dark:text-[#1C1B19] text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                >
                  {folderModalMode.editFolder ? "Save Changes" : "Create Folder"}
                </button>
              </div>
            </motion.form>
          </div>,
          document.body
        )}
    </div>
  );
}
