/* eslint-disable react-hooks/exhaustive-deps */
import { useState, useEffect, useCallback, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Undo2, Eye, CopyPlus, X as CloseIcon } from 'lucide-react';
import { db, seedDefaultNotesIfEmpty } from './db/database';
import type { StickyNote, ColorPaletteId } from './types/note';
import type { StickerBadgeType } from './types/sticker';
import { useCanvasPanZoom } from './hooks/useCanvasPanZoom';
import { useAutoSaveSync } from './hooks/useAutoSaveSync';
import { useHudVisibility } from './hooks/useHudVisibility';
import { useOnboarding } from './hooks/useOnboarding';
import { useSEO } from './hooks/useSEO';
import { encodeSharedBoard, decodeSharedBoardFromHash, type DecodedSharedBoard } from './utils/shareBoard';
import { Canvas } from './components/Canvas';
import { UtilityBar } from './components/UtilityBar';
import { MiniMap } from './components/MiniMap';
import { SaveStatusBadge } from './components/SaveStatusBadge';
import { StickersDrawer } from './components/StickersDrawer';
import { NotificationManager } from './components/NotificationManager';
import { CookieConsent } from './components/CookieConsent';
import { BackToTopButton } from './components/BackToTopButton';
import { InteractiveStars } from './components/InteractiveStars';
import { OnboardingGuide } from './components/OnboardingGuide';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';

function computeCenteredTransform(
  notes: StickyNote[],
  stickers: { x: number; y: number; size?: number }[]
) {
  const items = [
    ...notes.map((n) => ({ x: n.x, y: n.y, w: n.width || 300, h: n.height || 250 })),
    ...stickers.map((s) => ({ x: s.x, y: s.y, w: s.size || 58, h: s.size || 58 })),
  ];
  if (items.length === 0) {
    return { x: 0, y: 0, scale: 1.0 };
  }

  const minX = Math.min(...items.map((i) => i.x));
  const minY = Math.min(...items.map((i) => i.y));
  const maxX = Math.max(...items.map((i) => i.x + i.w));
  const maxY = Math.max(...items.map((i) => i.y + i.h));

  const contentW = Math.max(1, maxX - minX);
  const contentH = Math.max(1, maxY - minY);
  const centerX = (minX + maxX) / 2;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const topInset = vw >= 1024 ? 72 : 64;
  const bottomInset = 56;
  const horizontalPadding = vw < 640 ? 24 : 48;
  const usableW = Math.max(160, vw - horizontalPadding);
  const usableH = Math.max(160, vh - topInset - bottomInset);

  // Fit board inside viewport on small screens while keeping desktop default at 100% when it fits
  const fitScale = Math.min(1.0, usableW / contentW, usableH / contentH);
  const scale = Number(Math.max(0.4, fitScale).toFixed(3));
  const scaledH = contentH * scale;
  const usableCenterY = topInset + usableH / 2;
  const desiredTop = Math.max(topInset, usableCenterY - scaledH / 2);

  return {
    x: Math.round(vw / 2 - centerX * scale),
    y: Math.round(desiredTop - minY * scale),
    scale,
  };
}

export function App() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedColorFilter, setSelectedColorFilter] = useState<ColorPaletteId | 'all'>('all');
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>('default');
  const [isStickersOpen, setIsStickersOpen] = useState<boolean>(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);
  const [isMenuPopupOpen, setIsMenuPopupOpen] = useState<boolean>(false);
  const [isSearchFocused, setIsSearchFocused] = useState<boolean>(false);
  const [isMiniMapHovered, setIsMiniMapHovered] = useState<boolean>(false);
  const [isHelpHovered, setIsHelpHovered] = useState<boolean>(false);
  const [draggingNotePos, setDraggingNotePos] = useState<{ id: number; x: number; y: number } | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const [isAlarmEnabled, setIsAlarmEnabled] = useState<boolean>(() => {
    return localStorage.getItem('screenstickynote_alarms_enabled') !== 'false';
  });
  const [isSnapToGrid, setIsSnapToGrid] = useState<boolean>(() => {
    return localStorage.getItem('screenstickynote_snap_to_grid') === 'true';
  });
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(() => {
    const raw = localStorage.getItem('screenstickynote_last_backup_at');
    return raw ? Number(raw) : null;
  });
  const [backupNudgeDismissedAt, setBackupNudgeDismissedAt] = useState<number | null>(() => {
    const raw = localStorage.getItem('screenstickynote_backup_nudge_dismissed_at');
    return raw ? Number(raw) : null;
  });

  // Full Action Undo / Redo History (Deletes, Creates, Moves, Resizes, Styling)
  type HistoryEntry =
    | { kind: 'delete'; note: StickyNote }
    | { kind: 'create'; noteId: number; snapshot: StickyNote }
    | { kind: 'update'; noteId: number; before: Partial<StickyNote>; after: Partial<StickyNote> };

  const [undoStack, setUndoStack] = useState<HistoryEntry[]>([]);
  const [redoStack, setRedoStack] = useState<HistoryEntry[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastShowUndo, setToastShowUndo] = useState(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isSeedDone, setIsSeedDone] = useState(false);
  const [sharedPreview, setSharedPreview] = useState<DecodedSharedBoard | null>(null);

  const showToast = useCallback((message: string, withUndo = false, durationMs = 4500) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage(message);
    setToastShowUndo(withUndo);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
      setToastShowUndo(false);
      toastTimerRef.current = null;
    }, durationMs);
  }, []);

  // Seed default notes on first app launch
  useEffect(() => {
    seedDefaultNotesIfEmpty().finally(() => {
      setIsSeedDone(true);
    });
    if ('Notification' in window) {
      setNotificationPermission(Notification.permission);
    }
  }, []);

  // Fetch active notes & stickers using Dexie live queries
  const rawNotesQuery = useLiveQuery(
    () => db.stickynotes.toArray(),
    []
  );
  const rawNotes = rawNotesQuery || [];

  const rawStickersQuery = useLiveQuery(
    () => db.stickers.toArray(),
    []
  );
  const rawStickers = rawStickersQuery || [];

  // Canvas Pan & Zoom Hook
  const {
    transform,
    setTransform,
    handleWheel,
    startPan,
    doPan,
    endPan,
    zoomIn,
    zoomOut,
    resetZoom,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
  } = useCanvasPanZoom(1.0);

  // Auto-Save & Tab Sync Matrix Hook
  const {
    saveStatus,
    lastSavedAt,
    markInitialLoaded,
    trackAsyncSave,
    saveSpatialDebounced,
    saveTextDebounced,
    saveImmediate,
    notifyDelete,
  } = useAutoSaveSync();

  useEffect(() => {
    if (isSeedDone && rawNotesQuery !== undefined && rawStickersQuery !== undefined) {
      markInitialLoaded();
    }
  }, [isSeedDone, rawNotesQuery, rawStickersQuery, markInitialLoaded]);

  const isReadOnly = sharedPreview !== null;
  const activeNotes = sharedPreview ? sharedPreview.notes : rawNotes;
  const activeStickers = sharedPreview ? sharedPreview.stickers : rawStickers;
  const onboarding = useOnboarding(isReadOnly);

  const handleToggleAlarm = useCallback(() => {
    setIsAlarmEnabled((prev) => {
      const next = !prev;
      localStorage.setItem('screenstickynote_alarms_enabled', String(next));
      return next;
    });
    onboarding.completeStep('tryStickersOrAlarm');
  }, [onboarding.completeStep]);

  // Load read-only shared board from URL hash (#share=...)
  useEffect(() => {
    const loadFromHash = async () => {
      const hash = window.location.hash;
      if (!hash.startsWith('#share=')) {
        setSharedPreview(null);
        return;
      }

      try {
        const decoded = await decodeSharedBoardFromHash(hash);
        if (!decoded) return;

        setSharedPreview(decoded);

        // Center viewport on shared board items
        if (decoded.notes.length > 0 || decoded.stickers.length > 0) {
          setTransform(computeCenteredTransform(decoded.notes, decoded.stickers));
        }
      } catch (err) {
        console.error('Failed to decode shared board link:', err);
        showToast('Could not open shared link: invalid or corrupted board data.', false, 6000);
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    };

    loadFromHash();
    window.addEventListener('hashchange', loadFromHash);
    return () => window.removeEventListener('hashchange', loadFromHash);
  }, [setTransform, showToast]);

  const handleNoteDragMove = useCallback((id: number, pos: { x: number; y: number } | null) => {
    setDraggingNotePos(pos ? { id, x: pos.x, y: pos.y } : null);
  }, []);

  // Notice-board first HUD visibility:
  // Everything stays faded by default; only specific triggers/edges reveal each control.
  const hud = useHudVisibility({
    idleTimeoutMs: 1600,
    pauseMenuBar: isStickersOpen || isReadOnly || onboarding.isTourOpen || isMenuPopupOpen || isSearchFocused,
    pauseMiniMap: isReadOnly || onboarding.isTourOpen || isMiniMapHovered || draggingNotePos !== null,
    pauseSaveAndInfo: isReadOnly || onboarding.isTourOpen || isShortcutsOpen || isHelpHovered,
    hasToast: Boolean(toastMessage),
  });

  const miniMapNotes = draggingNotePos
    ? activeNotes.map((n) => (n.id === draggingNotePos.id ? { ...n, x: draggingNotePos.x, y: draggingNotePos.y } : n))
    : activeNotes;

  // Filter notes based on search query & color profile
  const filteredNotes = activeNotes.filter((note) => {
    const matchesColor = selectedColorFilter === 'all' || note.color === selectedColorFilter;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return matchesColor;

    const matchesTitle = note.title ? note.title.toLowerCase().includes(q) : false;
    const matchesText = note.text ? note.text.toLowerCase().includes(q) : false;
    const matchesPlainHtml = !matchesText && !note.text && note.richTextHtml
      ? note.richTextHtml.replace(/<[^>]+>/g, ' ').toLowerCase().includes(q)
      : false;

    return matchesColor && (matchesTitle || matchesText || matchesPlainHtml);
  });

  // Auto-center canvas on first matching search result
  useEffect(() => {
    const q = searchQuery.trim();
    if (q && filteredNotes.length > 0) {
      const firstMatch = filteredNotes[0];
      const screenCenterX = window.innerWidth / 2;
      const screenCenterY = window.innerHeight / 2;
      const noteCenterX = firstMatch.x + firstMatch.width / 2;
      const noteCenterY = firstMatch.y + firstMatch.height / 2;
      const targetX = Math.round(screenCenterX - noteCenterX * transform.scale);
      const targetY = Math.round(screenCenterY - noteCenterY * transform.scale);
      setTransform((prev) => ({ ...prev, x: targetX, y: targetY }));
    }
  }, [searchQuery]);

  // Action Handlers
  const handleAddNote = useCallback(async (
    color: ColorPaletteId = 'canary',
    customText?: string,
    customHtml?: string,
    customTitle?: string
  ) => {
    const maxZ = Math.max(0, ...rawNotes.map((n) => n.zIndex || 0), ...rawStickers.map((s) => s.zIndex || 0));
    const randomRotation = Number(((Math.random() * 4) - 2).toFixed(1)); // -2deg to +2deg

    // Calculate target X & Y so note always lands at 100px from top of current visible screen frame, regardless of pan/zoom
    const screenTargetX = window.innerWidth / 2 - 150;
    const screenTargetY = 100; // 100px from top of screen frame (below utility bar)

    // Stagger/cascade offset wrapping every 5 notes (25px per note)
    const cascadeIndex = rawNotes.length % 5;
    const cascadeOffset = cascadeIndex * 25;

    const targetX = Math.round((screenTargetX + cascadeOffset - transform.x) / transform.scale);
    const targetY = Math.round((screenTargetY + cascadeOffset - transform.y) / transform.scale);

    const defaultText = customText || "📝 New Sticky Note\n\nDouble click to edit text...";
    const defaultHtml = customHtml || "<h3><b>📝 New Sticky Note</b></h3><p>Double click to edit text...</p>";

    const newNote: StickyNote = {
      title: customTitle,
      text: defaultText,
      richTextHtml: defaultHtml,
      x: targetX,
      y: targetY,
      width: 300,
      height: 250,
      zIndex: maxZ + 1,
      color,
      rotation: randomRotation,
      isPinned: false,
      reminderTime: null,
      isReminderTriggered: false,
      updatedAt: Date.now(),
    };

    const createdId = await trackAsyncSave(() => db.stickynotes.add(newNote));
    if (typeof createdId === 'number') {
      setUndoStack((prev) => [...prev.slice(-39), { kind: 'create', noteId: createdId, snapshot: { ...newNote, id: createdId } }]);
      setRedoStack([]);
    }
    onboarding.completeStep('createNote');
  }, [rawNotes, rawStickers, transform, trackAsyncSave, onboarding.completeStep]);

  const handleAddNoteAtPosition = useCallback(async (x: number, y: number) => {
    const maxZ = Math.max(0, ...rawNotes.map((n) => n.zIndex || 0), ...rawStickers.map((s) => s.zIndex || 0));
    const randomRotation = Number(((Math.random() * 4) - 2).toFixed(1));

    const newNote: StickyNote = {
      text: "⚡ Quick Note\n\nType your task here...",
      richTextHtml: "<h3><b>⚡ Quick Note</b></h3><p>Type your task here...</p>",
      x,
      y,
      width: 280,
      height: 220,
      zIndex: maxZ + 1,
      color: 'sky',
      rotation: randomRotation,
      isPinned: false,
      reminderTime: null,
      isReminderTriggered: false,
      updatedAt: Date.now(),
    };

    const createdId = await trackAsyncSave(() => db.stickynotes.add(newNote));
    if (typeof createdId === 'number') {
      setUndoStack((prev) => [...prev.slice(-39), { kind: 'create', noteId: createdId, snapshot: { ...newNote, id: createdId } }]);
      setRedoStack([]);
    }
    onboarding.completeStep('createNote');
  }, [rawNotes, rawStickers, trackAsyncSave, onboarding.completeStep]);

  const handleDuplicateNote = useCallback(async (id: number) => {
    const source = rawNotes.find((n) => n.id === id);
    if (!source) return;
    const maxZ = Math.max(0, ...rawNotes.map((n) => n.zIndex || 0), ...rawStickers.map((s) => s.zIndex || 0));
    const clone: StickyNote = {
      title: source.title,
      text: source.text,
      richTextHtml: source.richTextHtml,
      x: source.x + 28,
      y: source.y + 28,
      width: source.width,
      height: source.height,
      zIndex: maxZ + 1,
      color: source.color,
      rotation: source.rotation,
      isPinned: false,
      isCollapsed: source.isCollapsed,
      reminderTime: null,
      isReminderTriggered: false,
      updatedAt: Date.now(),
    };

    const createdId = await trackAsyncSave(() => db.stickynotes.add(clone));
    if (typeof createdId === 'number') {
      setUndoStack((prev) => [...prev.slice(-39), { kind: 'create', noteId: createdId, snapshot: { ...clone, id: createdId } }]);
      setRedoStack([]);
    }
    showToast(`Duplicated "${source.title || 'Sticky Note'}"`);
  }, [rawNotes, rawStickers, trackAsyncSave, showToast]);

  // Sticker Handlers
  const handleAddSticker = useCallback(async (badgeType: StickerBadgeType) => {
    const maxZ = Math.max(0, ...rawNotes.map((n) => n.zIndex || 0), ...rawStickers.map((s) => s.zIndex || 0));
    const randomRotation = Number(((Math.random() * 8) - 4).toFixed(1)); // -4deg to +4deg

    // Spawn sticker in upper-center of current visible screen frame
    const screenTargetX = window.innerWidth / 2 - 30;
    const screenTargetY = 160;
    const cascadeIndex = rawStickers.length % 5;
    const cascadeOffset = cascadeIndex * 24;

    const targetX = Math.round((screenTargetX + cascadeOffset - transform.x) / transform.scale);
    const targetY = Math.round((screenTargetY + cascadeOffset - transform.y) / transform.scale);

    await trackAsyncSave(() => db.stickers.add({
      badgeType,
      x: targetX,
      y: targetY,
      size: 58,
      rotation: randomRotation,
      zIndex: maxZ + 1,
      updatedAt: Date.now(),
    }));
    onboarding.completeStep('tryStickersOrAlarm');
  }, [rawNotes, rawStickers, transform, trackAsyncSave, onboarding.completeStep]);

  const handleUpdateStickerSpatial = useCallback(async (id: number, spatial: { x: number; y: number }) => {
    await trackAsyncSave(() => db.stickers.update(id, { ...spatial, updatedAt: Date.now() }));
  }, [trackAsyncSave]);

  const handleDeleteSticker = useCallback(async (id: number) => {
    await trackAsyncSave(() => db.stickers.delete(id));
  }, [trackAsyncSave]);

  const handleBringStickerToFront = useCallback(async (id: number) => {
    const maxZ = Math.max(0, ...rawNotes.map((n) => n.zIndex || 0), ...rawStickers.map((s) => s.zIndex || 0));
    await trackAsyncSave(() => db.stickers.update(id, { zIndex: maxZ + 1 }));
  }, [rawNotes, rawStickers, trackAsyncSave]);

  const handleSendStickerToBack = useCallback(async (id: number) => {
    const minZ = Math.min(0, ...rawNotes.map((n) => n.zIndex || 0), ...rawStickers.map((s) => s.zIndex || 0));
    await trackAsyncSave(() => db.stickers.update(id, { zIndex: minZ - 1 }));
  }, [rawNotes, rawStickers, trackAsyncSave]);

  // Bring Clicked Note to Front (Increase zIndex)
  const handleBringToFront = useCallback(async (id: number) => {
    if (isReadOnly) {
      setSharedPreview((prev) => {
        if (!prev) return prev;
        const maxZ = Math.max(0, ...prev.notes.map((n) => n.zIndex || 0), ...prev.stickers.map((s) => s.zIndex || 0));
        const target = prev.notes.find((n) => n.id === id);
        if (!target || target.zIndex >= maxZ) return prev;
        return {
          ...prev,
          notes: prev.notes.map((n) => (n.id === id ? { ...n, zIndex: maxZ + 1 } : n)),
        };
      });
      return;
    }
    const maxZ = Math.max(0, ...rawNotes.map((n) => n.zIndex || 0), ...rawStickers.map((s) => s.zIndex || 0));
    const currentNote = rawNotes.find((n) => n.id === id);
    if (currentNote && currentNote.zIndex < maxZ) {
      saveImmediate(id, { zIndex: maxZ + 1 });
    }
  }, [isReadOnly, rawNotes, rawStickers, saveImmediate]);

  const handleBringStickerToFrontReadOnlyAware = useCallback(async (id: number) => {
    if (isReadOnly) {
      setSharedPreview((prev) => {
        if (!prev) return prev;
        const maxZ = Math.max(0, ...prev.notes.map((n) => n.zIndex || 0), ...prev.stickers.map((s) => s.zIndex || 0));
        return {
          ...prev,
          stickers: prev.stickers.map((s) => (s.id === id ? { ...s, zIndex: maxZ + 1 } : s)),
        };
      });
      return;
    }
    await handleBringStickerToFront(id);
  }, [isReadOnly, handleBringStickerToFront]);

  const handleSendToBack = useCallback(async (id: number) => {
    const minZ = Math.min(0, ...rawNotes.map((n) => n.zIndex || 0), ...rawStickers.map((s) => s.zIndex || 0));
    saveImmediate(id, { zIndex: minZ - 1 });
  }, [rawNotes, rawStickers, saveImmediate]);

  // Full Action Undo / Redo Actions
  const handleUndo = useCallback(async () => {
    if (undoStack.length === 0) return;
    const entry = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));

    if (entry.kind === 'delete') {
      await trackAsyncSave(() => db.stickynotes.put(entry.note));
      showToast(`Restored "${entry.note.title || 'Sticky Note'}"`);
    } else if (entry.kind === 'create') {
      await trackAsyncSave(() => db.stickynotes.delete(entry.noteId));
      notifyDelete(entry.noteId);
      showToast('Undid new note');
    } else if (entry.kind === 'update') {
      await trackAsyncSave(() => db.stickynotes.update(entry.noteId, { ...entry.before, updatedAt: Date.now() }));
      showToast('Undid note change');
    }

    setRedoStack((prev) => [...prev.slice(-39), entry]);
  }, [undoStack, notifyDelete, trackAsyncSave, showToast]);

  const handleRedo = useCallback(async () => {
    if (redoStack.length === 0) return;
    const entry = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));

    if (entry.kind === 'delete') {
      if (entry.note.id !== undefined) {
        await trackAsyncSave(() => db.stickynotes.delete(entry.note.id!));
        notifyDelete(entry.note.id);
      }
      showToast(`Deleted "${entry.note.title || 'Sticky Note'}"`);
    } else if (entry.kind === 'create') {
      await trackAsyncSave(() => db.stickynotes.put(entry.snapshot));
      showToast(`Restored "${entry.snapshot.title || 'Sticky Note'}"`);
    } else if (entry.kind === 'update') {
      await trackAsyncSave(() => db.stickynotes.update(entry.noteId, { ...entry.after, updatedAt: Date.now() }));
      showToast('Redid note change');
    }

    setUndoStack((prev) => [...prev.slice(-39), entry]);
  }, [redoStack, notifyDelete, trackAsyncSave, showToast]);

  // Global Keyboard Shortcuts for Undo (Ctrl+Z) & Redo (Ctrl+Y / Ctrl+Shift+Z)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isReadOnly) return;
      const activeEl = document.activeElement;
      const isTyping = activeEl && (
        activeEl.tagName === 'INPUT' ||
        activeEl.tagName === 'TEXTAREA' ||
        activeEl.getAttribute('contenteditable') === 'true'
      );
      if (isTyping) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          e.preventDefault();
          handleRedo();
        } else {
          e.preventDefault();
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isReadOnly, handleUndo, handleRedo]);

  const handleDeleteNote = useCallback(async (id: number) => {
    const targetNote = rawNotes.find((n) => n.id === id);
    if (targetNote) {
      setUndoStack((prev) => [...prev.slice(-39), { kind: 'delete', note: targetNote }]);
      setRedoStack([]); // Clear redo stack on new action
      showToast('Sticky note deleted', true, 6000);
    }

    await trackAsyncSave(() => db.stickynotes.delete(id));
    notifyDelete(id);
  }, [rawNotes, notifyDelete, trackAsyncSave, showToast]);

  const handleShareLink = useCallback(async () => {
    try {
      if (activeNotes.length === 0 && activeStickers.length === 0) {
        showToast('Add a note or sticker before sharing a board link.');
        return;
      }

      const result = await encodeSharedBoard(activeNotes, activeStickers);
      let copied = false;
      if (navigator.clipboard && window.isSecureContext) {
        try {
          await navigator.clipboard.writeText(result.url);
          copied = true;
        } catch {
          copied = false;
        }
      }

      if (!copied) {
        window.prompt('Copy your read-only board link:', result.url);
      }

      if (result.omittedMediaCount > 0) {
        showToast(
          `Share link copied! (${result.omittedMediaCount} media item(s) omitted — use PNG/JSON for media)`,
          false,
          6500
        );
      } else if (result.tooLarge) {
        showToast(
          `Share link copied (${Math.round(result.hashLength / 1024)} KB — very large links may truncate in some apps)`,
          false,
          6500
        );
      } else {
        showToast('Shareable read-only link copied to clipboard!');
      }
      onboarding.completeStep('backupOrShare');
    } catch (err) {
      showToast(`Could not generate share link: ${(err as Error).message}`, false, 6000);
    }
  }, [activeNotes, activeStickers, showToast, onboarding.completeStep]);

  const handleCloneSharedToBoard = useCallback(async () => {
    if (!sharedPreview) return;
    const now = Date.now();
    await trackAsyncSave(async () => {
      if (sharedPreview.notes.length > 0) {
        const clonedNotes: StickyNote[] = sharedPreview.notes.map((n, idx) => ({
          title: n.title,
          text: n.text,
          richTextHtml: n.richTextHtml,
          x: n.x,
          y: n.y,
          width: n.width,
          height: n.height,
          zIndex: n.zIndex,
          color: n.color,
          rotation: n.rotation,
          isPinned: n.isPinned,
          isCollapsed: n.isCollapsed,
          reminderTime: null,
          isReminderTriggered: false,
          updatedAt: now + idx,
        }));
        await db.stickynotes.bulkAdd(clonedNotes);
      }
      if (sharedPreview.stickers.length > 0) {
        const clonedStickers = sharedPreview.stickers.map((s, idx) => ({
          badgeType: s.badgeType,
          x: s.x,
          y: s.y,
          size: s.size,
          rotation: s.rotation,
          zIndex: s.zIndex,
          updatedAt: now + idx,
        }));
        await db.stickers.bulkAdd(clonedStickers);
      }
    });

    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setSharedPreview(null);
    showToast('Saved shared board copy to your workspace!');
  }, [sharedPreview, trackAsyncSave, showToast]);

  const handleExitSharedPreview = useCallback(() => {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setSharedPreview(null);
    showToast('Returned to your local workspace.');
  }, [showToast]);

  const handleRequestNotificationPermission = useCallback(async () => {
    if ('Notification' in window) {
      const res = await Notification.requestPermission();
      setNotificationPermission(res);
      if (res === 'granted') {
        new Notification('Screen Stickynote', {
          body: 'Notifications enabled successfully!',
          icon: '/sticky-note-icon.svg',
        });
      }
    }
  }, []);

  const handleFocusNote = useCallback((id: number) => {
    const targetNote = rawNotes.find((n) => n.id === id);
    if (!targetNote) return;

    const noteWidth = targetNote.width || 300;
    const noteHeight = targetNote.height || 250;
    const noteCenterX = targetNote.x + noteWidth / 2;
    const noteCenterY = targetNote.y + noteHeight / 2;

    const screenCenterX = window.innerWidth / 2;
    const screenCenterY = window.innerHeight / 2;

    const targetTransformX = screenCenterX - noteCenterX * transform.scale;
    const targetTransformY = screenCenterY - noteCenterY * transform.scale;

    setTransform((prev) => ({
      ...prev,
      x: Math.round(targetTransformX),
      y: Math.round(targetTransformY),
    }));

    handleBringToFront(id);
  }, [rawNotes, transform.scale, setTransform, handleBringToFront]);

  const handleUpdateSpatialWithOnboarding = useCallback((id: number, spatial: Partial<StickyNote>) => {
    const existing = rawNotes.find((n) => n.id === id);
    if (existing) {
      const before: Partial<StickyNote> = {};
      let changed = false;
      (Object.keys(spatial) as Array<keyof StickyNote>).forEach((key) => {
        if (existing[key] !== spatial[key]) {
          (before as Record<string, unknown>)[key] = existing[key];
          changed = true;
        }
      });
      if (changed) {
        setUndoStack((prev) => [...prev.slice(-39), { kind: 'update', noteId: id, before, after: spatial }]);
        setRedoStack([]);
      }
    }
    saveSpatialDebounced(id, spatial);
    onboarding.completeStep('moveOrStyleNote');
  }, [rawNotes, saveSpatialDebounced, onboarding.completeStep]);

  const handleUpdateTextWithOnboarding = useCallback((id: number, content: { text: string; richTextHtml: string }) => {
    hud.notifyNoteTyping();
    saveTextDebounced(id, content);
    onboarding.completeStep('moveOrStyleNote');
  }, [hud.notifyNoteTyping, saveTextDebounced, onboarding.completeStep]);

  const handleUpdateImmediateWithOnboarding = useCallback((id: number, changes: Partial<StickyNote>) => {
    const existing = rawNotes.find((n) => n.id === id);
    if (existing) {
      const before: Partial<StickyNote> = {};
      let changed = false;
      (Object.keys(changes) as Array<keyof StickyNote>).forEach((key) => {
        if (existing[key] !== changes[key]) {
          (before as Record<string, unknown>)[key] = existing[key];
          changed = true;
        }
      });
      if (changed) {
        setUndoStack((prev) => [...prev.slice(-39), { kind: 'update', noteId: id, before, after: changes }]);
        setRedoStack([]);
      }
    }
    saveImmediate(id, changes);
    if (changes.reminderTime) {
      onboarding.completeStep('tryStickersOrAlarm');
    } else {
      onboarding.completeStep('moveOrStyleNote');
    }
  }, [rawNotes, saveImmediate, onboarding.completeStep]);

  const handleToggleSnapToGrid = useCallback(() => {
    setIsSnapToGrid((prev) => {
      const next = !prev;
      localStorage.setItem('screenstickynote_snap_to_grid', String(next));
      showToast(next ? 'Snap to 24px grid enabled' : 'Snap to grid disabled');
      return next;
    });
  }, [showToast]);

  const handleExportComplete = useCallback(() => {
    const now = Date.now();
    setLastBackupAt(now);
    localStorage.setItem('screenstickynote_last_backup_at', String(now));
    onboarding.completeStep('backupOrShare');
  }, [onboarding.completeStep]);

  const handleDismissBackupNudge = useCallback(() => {
    const now = Date.now();
    setBackupNudgeDismissedAt(now);
    localStorage.setItem('screenstickynote_backup_nudge_dismissed_at', String(now));
  }, []);

  const showBackupNudge =
    !isReadOnly &&
    rawNotes.length >= 8 &&
    (!lastBackupAt || Date.now() - lastBackupAt > 14 * 24 * 60 * 60 * 1000) &&
    (!backupNudgeDismissedAt || Date.now() - backupNudgeDismissedAt > 7 * 24 * 60 * 60 * 1000);

  const handleToggleStickers = useCallback(() => {
    setIsStickersOpen((prev) => {
      const next = !prev;
      if (next) onboarding.completeStep('tryStickersOrAlarm');
      return next;
    });
  }, [onboarding.completeStep]);

  const handleResetView = useCallback(() => {
    if (activeNotes.length === 0 && activeStickers.length === 0) {
      resetZoom();
      return;
    }
    setTransform(computeCenteredTransform(activeNotes, activeStickers));
  }, [activeNotes, activeStickers, resetZoom, setTransform]);

  // Prevent Ctrl+wheel / trackpad pinch over HUD controls from zooming the whole browser page
  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;

    const handleMainWheel = (e: WheelEvent) => {
      if (!e.defaultPrevented && (e.ctrlKey || e.metaKey)) {
        handleWheel(e);
        hud.wakeMiniMap();
      }
    };

    el.addEventListener('wheel', handleMainWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleMainWheel);
  }, [handleWheel, hud.wakeMiniMap]);

  const seoElement = useSEO({
    title: 'Online Sticky Notes & Infinite Virtual Canvas | Screen Stickynote',
    description:
      'Organize ideas on Screen Stickynote, a free offline-first online sticky notes board and infinite 3D virtual canvas with rich text, tab sync, shareable links, and alarms.',
    canonicalUrl: 'https://screenstickynote.com/',
    imageUrl: 'https://screenstickynote.com/og-image.jpg',
  });

  return (
    <div className="flex flex-col w-full max-w-full overflow-x-hidden min-h-screen bg-slate-950 font-sans text-slate-100">
      {seoElement}
      <main ref={mainRef} className="relative w-full h-[100vh] overflow-hidden">
        {/* Control Utility Bar */}
        <UtilityBar
          transform={transform}
          notes={activeNotes}
          stickers={activeStickers}
          readOnly={isReadOnly}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          selectedColorFilter={selectedColorFilter}
          onFilterChange={setSelectedColorFilter}
          onAddNote={handleAddNote}
          onUndo={handleUndo}
          onRedo={handleRedo}
          canUndo={!isReadOnly && undoStack.length > 0}
          canRedo={!isReadOnly && redoStack.length > 0}
          onZoomIn={zoomIn}
          onZoomOut={zoomOut}
          onResetZoom={handleResetView}
          onReloadNotes={() => { }}
          onTrackSave={trackAsyncSave}
          onShareLink={handleShareLink}
          onExportComplete={handleExportComplete}
          onNotify={showToast}
          showBackupNudge={showBackupNudge}
          onDismissBackupNudge={handleDismissBackupNudge}
          saveStatus={saveStatus}
          lastSavedAt={lastSavedAt}
          notificationPermission={notificationPermission}
          onRequestNotificationPermission={handleRequestNotificationPermission}
          isAlarmEnabled={isAlarmEnabled}
          onToggleAlarm={handleToggleAlarm}
          isStickersOpen={isStickersOpen}
          onToggleStickers={handleToggleStickers}
          isIdleHidden={hud.isMenuBarHidden}
          onMenuOpenChange={setIsMenuPopupOpen}
          onSearchFocusChange={setIsSearchFocused}
          onBarHover={hud.wakeMenuBar}
        />

        {/* Read-Only Shared Board Preview Banner */}
        {isReadOnly && sharedPreview && (
          <div className="fixed lg:absolute top-16 lg:top-[74px] left-1/2 -translate-x-1/2 z-[45] max-w-[calc(100vw-1.5rem)] w-max flex flex-wrap items-center justify-center gap-2 sm:gap-3 px-3.5 py-2 rounded-2xl bg-slate-900/95 border border-emerald-500/40 shadow-2xl backdrop-blur-md text-xs">
            <div className="flex items-center gap-1.5 text-emerald-300 font-semibold">
              <Eye className="w-4 h-4 shrink-0" />
              <span>Shared Board (Read-Only)</span>
            </div>
            <button
              onClick={handleCloneSharedToBoard}
              className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold transition-transform active:scale-95 cursor-pointer"
            >
              <CopyPlus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Save Copy to My Board</span>
            </button>
            <button
              onClick={handleExitSharedPreview}
              title="Exit shared view"
              className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors cursor-pointer"
            >
              <CloseIcon className="w-3.5 h-3.5" />
              <span>Exit</span>
            </button>
          </div>
        )}

        {/* Buttons & Badges Selection Drawer */}
        <StickersDrawer
          isOpen={!isReadOnly && isStickersOpen}
          onClose={() => setIsStickersOpen(false)}
          onAddSticker={handleAddSticker}
        />

        {/* Main Infinite Canvas Workspace */}
        <Canvas
          notes={filteredNotes}
          stickers={activeStickers}
          transform={transform}
          readOnly={isReadOnly}
          onWheel={handleWheel}
          onStartPan={startPan}
          onDoPan={(x, y) => {
            const panned = doPan(x, y);
            if (panned) hud.wakeMiniMap();
            return panned;
          }}
          onEndPan={endPan}
          onTouchStart={handleTouchStart}
          onTouchMove={(e) => {
            if (e.touches.length >= 1) hud.wakeMiniMap();
            handleTouchMove(e);
          }}
          onTouchEnd={handleTouchEnd}
          onUpdateSpatial={handleUpdateSpatialWithOnboarding}
          onUpdateText={handleUpdateTextWithOnboarding}
          onUpdateImmediate={handleUpdateImmediateWithOnboarding}
          onDelete={handleDeleteNote}
          onBringToFront={handleBringToFront}
          onSendToBack={handleSendToBack}
          onAddNoteAtPosition={handleAddNoteAtPosition}
          onUpdateStickerSpatial={handleUpdateStickerSpatial}
          onDeleteSticker={handleDeleteSticker}
          onBringStickerToFront={handleBringStickerToFrontReadOnlyAware}
          onSendStickerToBack={handleSendStickerToBack}
          isIdleHidden={hud.isSaveAndInfoHidden}
          onReplayTour={onboarding.replayOnboarding}
          isShortcutsOpen={isShortcutsOpen}
          onShortcutsOpenChange={setIsShortcutsOpen}
          onHelpHoverChange={setIsHelpHovered}
          onNoteDragMove={handleNoteDragMove}
          onDuplicateNote={handleDuplicateNote}
          snapGridSize={isSnapToGrid ? 24 : 0}
        />

        {/* First-Time User Experience (Quick-Start Checklist & Optional Spotlight Tour) */}
        <OnboardingGuide
          steps={onboarding.steps}
          completedCount={onboarding.completedCount}
          totalCount={onboarding.totalCount}
          allStepsDone={onboarding.allStepsDone}
          justCompletedAll={onboarding.justCompletedAll}
          isVisible={onboarding.isVisible}
          isTourOpen={onboarding.isTourOpen}
          tourStepIndex={onboarding.tourStepIndex}
          onSetTourStepIndex={onboarding.setTourStepIndex}
          onDismiss={onboarding.dismiss}
          onStartTour={onboarding.startTour}
          onCloseTour={onboarding.closeTour}
          onCompleteTour={() => {
            onboarding.completeTour();
            setIsShortcutsOpen(true);
          }}
        />

        {/* Interactive MiniMap */}
        <MiniMap
          notes={miniMapNotes}
          stickers={activeStickers}
          transform={transform}
          onNavigate={(newX, newY) => {
            hud.wakeMiniMap();
            setTransform((prev) => ({ ...prev, x: newX, y: newY }));
          }}
          onResetView={() => {
            hud.wakeMiniMap();
            handleResetView();
          }}
          onZoomIn={() => {
            hud.wakeMiniMap();
            zoomIn();
          }}
          onZoomOut={() => {
            hud.wakeMiniMap();
            zoomOut();
          }}
          isSnapToGrid={isSnapToGrid}
          onToggleSnapToGrid={isReadOnly ? undefined : handleToggleSnapToGrid}
          isIdleHidden={hud.isMiniMapHidden}
          onHoverChange={setIsMiniMapHovered}
        />

        {/* Auto-Save Status Indicator */}
        {!isReadOnly && (
          <SaveStatusBadge
            status={saveStatus}
            lastSavedAt={lastSavedAt}
            isIdleHidden={hud.isSaveAndInfoHidden}
          />
        )}

        {/* Local Alarm Service Loop */}
        <NotificationManager isAlarmEnabled={isAlarmEnabled} onFocusNote={handleFocusNote} />

        {/* Floating Toast Banner for Accidental Delete Recovery, Export & Share */}
        {toastMessage && (
          <div className="fixed sm:absolute bottom-14 sm:bottom-16 left-1/2 -translate-x-1/2 z-[10000] max-w-[calc(100vw-1.5rem)] flex items-center gap-3 bg-slate-900/95 text-slate-100 px-4 py-2.5 rounded-2xl border border-slate-700/90 shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-bottom-4 duration-200">
            <span className="text-xs font-medium text-slate-200">{toastMessage}</span>
            {toastShowUndo && undoStack.length > 0 && (
              <button
                onClick={handleUndo}
                className="flex items-center gap-1.5 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 px-3 py-1 rounded-xl shadow transition-all hover:scale-105 active:scale-95 cursor-pointer shrink-0"
              >
                <Undo2 className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Undo</span>
              </button>
            )}
            <button
              onClick={() => {
                setToastMessage(null);
                setToastShowUndo(false);
              }}
              className="text-slate-400 hover:text-white text-xs p-1 font-bold ml-1 shrink-0"
            >
              ✕
            </button>
          </div>
        )}

        {/* Scroll down to landing page button (Fades down & stays half-visible at bottom edge; lifts on hover) */}
        <button
          onClick={() => {
            const seoElement = document.getElementById('seo-content');
            if (seoElement && !seoElement.classList.contains('sr-only')) {
              seoElement.style.display = 'flex';
              seoElement.scrollIntoView({ behavior: 'smooth' });
            } else {
              window.location.assign('/#seo-content');
            }
          }}
          className={`absolute bottom-0 left-1/2 -translate-x-1/2 z-[45] flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-1.5 sm:py-2 bg-slate-900/85 hover:bg-slate-800 border border-slate-600/80 text-slate-200 hover:text-white rounded-full backdrop-blur-md shadow-lg shadow-black/50 transition-all duration-500 ease-out hover:scale-105 active:scale-95 text-[10px] sm:text-xs font-bold tracking-wide cursor-pointer ${hud.isScrollInfoHidden
            ? 'opacity-0 translate-y-full pointer-events-none'
            : hud.isScrollInfoHighlighted
              ? 'opacity-100 -translate-y-4'
              : 'opacity-50 translate-y-2.5 hover:opacity-100 hover:-translate-y-4 focus:opacity-100 focus:-translate-y-4'
            }`}
        >
          <span className="hidden sm:inline">Scroll for Info</span>
          <span className="inline sm:hidden">Info</span> <ChevronDown className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-bounce" />
        </button>
      </main>

      {/* Render InteractiveStars Background into the static index.html layout */}
      {document.getElementById('stars-root') && createPortal(
        <InteractiveStars />,
        document.getElementById('stars-root')!
      )}

      {/* Global First Time Visitor Banner */}
      <CookieConsent />

      {/* Floating scroll-to-top button */}
      <BackToTopButton />
    </div>
  );
}
