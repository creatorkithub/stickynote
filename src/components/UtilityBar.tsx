import React, { useRef, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
    Plus,
    Download,
    Upload,
    Search,
    Bell,
    BellOff,
    Sparkles,
    FileSpreadsheet,
    X,
    Filter,
    ChevronDown,
    Check,
    Undo2,
    Redo2,
    Menu,
    Info,
    Share2,
    Image as ImageIcon,
    Calendar,
    Columns3,
    Users,
    AlertTriangle,
    FileJson
} from 'lucide-react';
import type { StickyNote as StickyNoteType, BackupPayload, ColorPaletteId } from '../types/note';
import type { CanvasSticker } from '../types/sticker';
import type { SaveStatus } from '../hooks/useAutoSaveSync';
import { SaveStatusBadge } from './SaveStatusBadge';
import { COLOR_LIST, COLOR_PROFILES } from '../constants/palettes';
import { db } from '../db/database';
import { exportBoardToPng } from '../utils/exportBoardPng';

interface UtilityBarProps {
    transform?: { x: number; y: number; scale: number };
    notes: StickyNoteType[];
    stickers?: CanvasSticker[];
    readOnly?: boolean;
    searchQuery: string;
    onSearchChange: (query: string) => void;
    selectedColorFilter: ColorPaletteId | 'all';
    onFilterChange: (color: ColorPaletteId | 'all') => void;
    onAddNote: (color?: ColorPaletteId, customText?: string, customHtml?: string) => void;
    onZoomIn?: () => void;
    onZoomOut?: () => void;
    onResetZoom?: () => void;
    onUndo?: () => void;
    onRedo?: () => void;
    canUndo?: boolean;
    canRedo?: boolean;
    onReloadNotes: () => void;
    onTrackSave?: <T>(operation: () => Promise<T>) => Promise<T>;
    onShareLink?: () => Promise<void> | void;
    onExportComplete?: () => void;
    saveStatus?: SaveStatus;
    lastSavedAt?: number | null;
    notificationPermission: NotificationPermission;
    onRequestNotificationPermission: () => void;
    isAlarmEnabled: boolean;
    onToggleAlarm: () => void;
    isStickersOpen: boolean;
    onToggleStickers: () => void;
    isIdleHidden?: boolean;
    onMenuOpenChange?: (isOpen: boolean) => void;
    onSearchFocusChange?: (isFocused: boolean) => void;
    onBarHover?: () => void;
    onNotify?: (message: string, withUndo?: boolean, durationMs?: number) => void;
    showBackupNudge?: boolean;
    onDismissBackupNudge?: () => void;
}

export const UtilityBar: React.FC<UtilityBarProps> = ({
    notes,
    stickers = [],
    readOnly = false,
    searchQuery,
    onSearchChange,
    selectedColorFilter,
    onFilterChange,
    onAddNote,
    onUndo,
    onRedo,
    canUndo = false,
    canRedo = false,
    onReloadNotes,
    onTrackSave,
    onShareLink,
    onExportComplete,
    saveStatus = 'saved',
    lastSavedAt = null,
    notificationPermission,
    onRequestNotificationPermission,
    isAlarmEnabled,
    onToggleAlarm,
    isStickersOpen,
    onToggleStickers,
    isIdleHidden = false,
    onMenuOpenChange,
    onSearchFocusChange,
    onBarHover,
    onNotify,
    showBackupNudge = false,
    onDismissBackupNudge,
}) => {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const filterDropdownRef = useRef<HTMLDivElement>(null);
    const newNoteDropdownRef = useRef<HTMLDivElement>(null);
    const infoDropdownRef = useRef<HTMLDivElement>(null);
    const exportDropdownRef = useRef<HTMLDivElement>(null);
    const newNoteMenuRef = useRef<HTMLDivElement>(null);
    const filterMenuRef = useRef<HTMLDivElement>(null);
    const infoMenuRef = useRef<HTMLDivElement>(null);
    const exportMenuRef = useRef<HTMLDivElement>(null);
    const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const newNoteHoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const infoHoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const exportHoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const [isNewNoteOpen, setIsNewNoteOpen] = useState(false);
    const [isInfoOpen, setIsInfoOpen] = useState(false);
    const [isExportOpen, setIsExportOpen] = useState(false);
    const [isPinnedOpen, setIsPinnedOpen] = useState(false);
    const [pendingImport, setPendingImport] = useState<{
        fileName: string;
        notes: StickyNoteType[];
        stickers: CanvasSticker[];
    } | null>(null);
    const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number }>({ top: 68, left: 100 });
    const [newNotePos, setNewNotePos] = useState<{ top: number; left: number }>({ top: 68, left: 100 });
    const [infoPos, setInfoPos] = useState<{ top: number; left: number }>({ top: 68, left: 100 });
    const [exportPos, setExportPos] = useState<{ top: number; left: number }>({ top: 68, left: 100 });
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

    useEffect(() => {
        onMenuOpenChange?.(
            isFilterOpen || isNewNoteOpen || isInfoOpen || isExportOpen || isMobileMenuOpen || pendingImport !== null
        );
    }, [isFilterOpen, isNewNoteOpen, isInfoOpen, isExportOpen, isMobileMenuOpen, pendingImport, onMenuOpenChange]);

    const computeDropdownPos = (triggerEl: HTMLElement | null, menuWidth: number, alignRight = false) => {
        if (!triggerEl) return { top: 68, left: 12 };
        const rect = triggerEl.getBoundingClientRect();
        const rawLeft = alignRight ? rect.right - menuWidth : rect.left;
        return {
            top: rect.bottom + 6,
            left: Math.max(12, Math.min(rawLeft, window.innerWidth - menuWidth - 12)),
        };
    };

    const handleMouseEnter = () => {
        if (window.innerWidth < 1024) return;
        if (hoverTimeoutRef.current) {
            clearTimeout(hoverTimeoutRef.current);
            hoverTimeoutRef.current = null;
        }
        setDropdownPos(computeDropdownPos(filterDropdownRef.current, 208));
        setIsFilterOpen(true);
        setIsNewNoteOpen(false);
        setIsInfoOpen(false);
        setIsExportOpen(false);
    };

    const handleMouseLeave = () => {
        if (window.innerWidth < 1024) return;
        if (isPinnedOpen) return; // Locked open when user clicks trigger button
        if (hoverTimeoutRef.current) {
            clearTimeout(hoverTimeoutRef.current);
        }
        hoverTimeoutRef.current = setTimeout(() => {
            setIsFilterOpen(false);
        }, 220);
    };

    const handleNewNoteMouseEnter = () => {
        if (window.innerWidth < 1024) return;
        if (newNoteHoverTimeoutRef.current) {
            clearTimeout(newNoteHoverTimeoutRef.current);
            newNoteHoverTimeoutRef.current = null;
        }
        setNewNotePos(computeDropdownPos(newNoteDropdownRef.current, 192));
        setIsNewNoteOpen(true);
        setIsFilterOpen(false);
        setIsInfoOpen(false);
        setIsExportOpen(false);
        setIsPinnedOpen(false);
    };

    const handleNewNoteMouseLeave = () => {
        if (window.innerWidth < 1024) return;
        if (newNoteHoverTimeoutRef.current) {
            clearTimeout(newNoteHoverTimeoutRef.current);
        }
        newNoteHoverTimeoutRef.current = setTimeout(() => {
            setIsNewNoteOpen(false);
        }, 220);
    };

    const handleInfoMouseEnter = () => {
        if (window.innerWidth < 1024) return;
        if (infoHoverTimeoutRef.current) {
            clearTimeout(infoHoverTimeoutRef.current);
            infoHoverTimeoutRef.current = null;
        }
        setInfoPos(computeDropdownPos(infoDropdownRef.current, 152, true));
        setIsInfoOpen(true);
        setIsFilterOpen(false);
        setIsNewNoteOpen(false);
        setIsExportOpen(false);
        setIsPinnedOpen(false);
    };

    const handleInfoMouseLeave = () => {
        if (window.innerWidth < 1024) return;
        if (infoHoverTimeoutRef.current) {
            clearTimeout(infoHoverTimeoutRef.current);
        }
        infoHoverTimeoutRef.current = setTimeout(() => {
            setIsInfoOpen(false);
        }, 220);
    };

    const handleExportMouseEnter = () => {
        if (window.innerWidth < 1024) return;
        if (exportHoverTimeoutRef.current) {
            clearTimeout(exportHoverTimeoutRef.current);
            exportHoverTimeoutRef.current = null;
        }
        setExportPos(computeDropdownPos(exportDropdownRef.current, 212, true));
        setIsExportOpen(true);
        setIsFilterOpen(false);
        setIsNewNoteOpen(false);
        setIsInfoOpen(false);
        setIsPinnedOpen(false);
    };

    const handleExportMouseLeave = () => {
        if (window.innerWidth < 1024) return;
        if (exportHoverTimeoutRef.current) {
            clearTimeout(exportHoverTimeoutRef.current);
        }
        exportHoverTimeoutRef.current = setTimeout(() => {
            setIsExportOpen(false);
        }, 220);
    };

    const closeDropdown = () => {
        if (hoverTimeoutRef.current) {
            clearTimeout(hoverTimeoutRef.current);
            hoverTimeoutRef.current = null;
        }
        if (newNoteHoverTimeoutRef.current) {
            clearTimeout(newNoteHoverTimeoutRef.current);
            newNoteHoverTimeoutRef.current = null;
        }
        if (infoHoverTimeoutRef.current) {
            clearTimeout(infoHoverTimeoutRef.current);
            infoHoverTimeoutRef.current = null;
        }
        if (exportHoverTimeoutRef.current) {
            clearTimeout(exportHoverTimeoutRef.current);
            exportHoverTimeoutRef.current = null;
        }
        setIsFilterOpen(false);
        setIsNewNoteOpen(false);
        setIsInfoOpen(false);
        setIsExportOpen(false);
        setIsPinnedOpen(false);
        if (window.innerWidth >= 1024) {
            setIsMobileMenuOpen(false);
        }
    };

    // Update dropdown position when opened or resized
    useEffect(() => {
        if (isFilterOpen) {
            setDropdownPos(computeDropdownPos(filterDropdownRef.current, 208));
        }
        if (isNewNoteOpen) {
            setNewNotePos(computeDropdownPos(newNoteDropdownRef.current, 192));
        }
        if (isInfoOpen) {
            setInfoPos(computeDropdownPos(infoDropdownRef.current, 152, true));
        }
        if (isExportOpen) {
            setExportPos(computeDropdownPos(exportDropdownRef.current, 212, true));
        }
    }, [isFilterOpen, isNewNoteOpen, isInfoOpen, isExportOpen]);

    // Close open dropdowns when user clicks outside or presses Escape
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent | TouchEvent) => {
            const targetNode = e.target as Node;
            const isInsideTrigger =
                filterDropdownRef.current?.contains(targetNode) ||
                newNoteDropdownRef.current?.contains(targetNode) ||
                infoDropdownRef.current?.contains(targetNode) ||
                exportDropdownRef.current?.contains(targetNode);
            const isInsidePortal =
                newNoteMenuRef.current?.contains(targetNode) ||
                filterMenuRef.current?.contains(targetNode) ||
                infoMenuRef.current?.contains(targetNode) ||
                exportMenuRef.current?.contains(targetNode);

            if (!isInsideTrigger && !isInsidePortal) {
                closeDropdown();
            }
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                closeDropdown();
                setPendingImport(null);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('touchstart', handleClickOutside);
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('touchstart', handleClickOutside);
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, []);

    // Download Local Backup (JSON Export)
    const handleExportBackup = async () => {
        try {
            const exportNotes = readOnly ? notes : await db.stickynotes.toArray();
            const exportStickers = readOnly ? stickers : await db.stickers.toArray();
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

            const payload: BackupPayload = {
                metadata: {
                    appName: 'Screen Stickynote',
                    appVersion: '1.0.0',
                    exportTimestamp: new Date().toISOString(),
                    noteCount: exportNotes.length,
                },
                notes: exportNotes,
                ...(exportStickers.length > 0 ? { stickers: exportStickers } : {}),
            };

            const jsonString = JSON.stringify(payload, null, 2);
            const blob = new Blob([jsonString], { type: 'application/json' });
            const url = URL.createObjectURL(blob);

            const a = document.createElement('a');
            a.href = url;
            a.download = `sticky-notes-backup-${timestamp}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            onExportComplete?.();
            onNotify?.(`Exported ${exportNotes.length} note(s) as JSON backup.`);
            setIsExportOpen(false);
        } catch (err) {
            onNotify?.('Failed to export JSON backup: ' + (err as Error).message, false, 6000);
        }
    };

    // Export Board as PNG Image
    const handleExportPng = async () => {
        try {
            const exportNotes = readOnly ? notes : await db.stickynotes.toArray();
            const exportStickers = readOnly ? stickers : await db.stickers.toArray();
            await exportBoardToPng(exportNotes, exportStickers);
            onExportComplete?.();
            onNotify?.('Exported board snapshot as PNG!');
            setIsExportOpen(false);
        } catch (err) {
            onNotify?.('Failed to export PNG: ' + (err as Error).message, false, 6000);
        }
    };

    // Validate JSON Backup and Prompt Merge vs Replace
    const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const content = event.target?.result as string;
                const payload = JSON.parse(content) as BackupPayload;

                if (!payload || !Array.isArray(payload.notes)) {
                    throw new Error('Invalid JSON format: Missing "notes" array');
                }

                const safeNotes: StickyNoteType[] = payload.notes.map((n, idx) => ({
                    title: n.title,
                    text: n.text || 'Imported Note',
                    richTextHtml: n.richTextHtml || n.text || 'Imported Note',
                    x: typeof n.x === 'number' ? n.x : 100 + (idx * 30),
                    y: typeof n.y === 'number' ? n.y : 100 + (idx * 30),
                    width: n.width || 300,
                    height: n.height || 250,
                    zIndex: n.zIndex || idx + 1,
                    color: n.color || 'canary',
                    rotation: typeof n.rotation === 'number' ? n.rotation : 0,
                    isPinned: !!n.isPinned,
                    isCollapsed: !!n.isCollapsed,
                    reminderTime: n.reminderTime || null,
                    isReminderTriggered: false,
                    updatedAt: Date.now(),
                }));

                const safeStickers: CanvasSticker[] = Array.isArray(payload.stickers)
                    ? payload.stickers.map((s, idx) => ({
                        badgeType: s.badgeType || 'check',
                        x: typeof s.x === 'number' ? s.x : 120 + (idx * 24),
                        y: typeof s.y === 'number' ? s.y : 120 + (idx * 24),
                        size: typeof s.size === 'number' ? s.size : 58,
                        rotation: typeof s.rotation === 'number' ? s.rotation : 0,
                        zIndex: s.zIndex || idx + 1,
                        updatedAt: Date.now(),
                    }))
                    : [];

                setPendingImport({
                    fileName: file.name,
                    notes: safeNotes,
                    stickers: safeStickers,
                });
            } catch (err) {
                onNotify?.('Failed to read backup: ' + (err as Error).message, false, 6000);
            } finally {
                if (fileInputRef.current) {
                    fileInputRef.current.value = '';
                }
            }
        };
        reader.readAsText(file);
    };

    const executePendingImport = async (mode: 'merge' | 'replace') => {
        if (!pendingImport) return;
        const { notes: incomingNotes, stickers: incomingStickers } = pendingImport;

        try {
            const runImport = async () => {
                if (mode === 'replace') {
                    await db.stickynotes.clear();
                    if (incomingNotes.length > 0) {
                        await db.stickynotes.bulkAdd(incomingNotes);
                    }
                    await db.stickers.clear();
                    if (incomingStickers.length > 0) {
                        await db.stickers.bulkAdd(incomingStickers);
                    }
                    return incomingNotes.length;
                }

                // Merge mode: preserve existing items and stack incoming items on top
                const existingNotes = await db.stickynotes.toArray();
                const existingStickers = await db.stickers.toArray();
                const maxZ = Math.max(
                    0,
                    ...existingNotes.map((n) => n.zIndex || 0),
                    ...existingStickers.map((s) => s.zIndex || 0)
                );

                const mergedNotes = incomingNotes.map((n, idx) => ({
                    ...n,
                    zIndex: maxZ + idx + 1,
                    updatedAt: Date.now() + idx,
                }));
                if (mergedNotes.length > 0) {
                    await db.stickynotes.bulkAdd(mergedNotes);
                }

                const mergedStickers = incomingStickers.map((s, idx) => ({
                    ...s,
                    zIndex: maxZ + mergedNotes.length + idx + 1,
                    updatedAt: Date.now() + idx,
                }));
                if (mergedStickers.length > 0) {
                    await db.stickers.bulkAdd(mergedStickers);
                }

                return mergedNotes.length;
            };

            const count = onTrackSave ? await onTrackSave(runImport) : await runImport();
            setPendingImport(null);
            onReloadNotes();
            onNotify?.(
                mode === 'merge'
                    ? `Merged ${count} sticky note(s) into your board!`
                    : `Replaced board with ${count} imported sticky note(s)!`
            );
            if (window.innerWidth < 1024) setIsMobileMenuOpen(false);
        } catch (err) {
            onNotify?.('Failed to import backup: ' + (err as Error).message, false, 6000);
        }
    };

    // Quick Templates
    const handleAddTodoTemplate = () => {
        onAddNote(
            'mint',
            "📋 Daily Sprint Checklist:\n[ ] Review code pull requests\n[ ] Update project documentation\n[ ] Standup team sync",
            "<h3><b>📋 Daily Sprint Checklist</b></h3><ul class=\"checklist-list\"><li><span>Review code pull requests</span></li><li><span>Update project documentation</span></li><li><span>Standup team sync</span></li></ul>"
        );
    };

    const handleAddQuickNote = () => {
        onAddNote(
            'sky',
            "💡 Quick Brainstorming Idea:\n\nBuild an infinite canvas with realistic 3D paper curl shadows and desktop alarms!",
            "<h3><b>💡 Quick Brainstorming Idea</b></h3><p>Build an infinite canvas with realistic 3D paper curl shadows and desktop alarms!</p>"
        );
    };

    const handleAddWeeklyPlanner = () => {
        onAddNote(
            'tangerine',
            "📅 Weekly Plan:\n• Mon: Top priorities\n• Tue: Deep work\n• Wed: Reviews\n• Thu: Ship milestone\n• Fri: Clean up & retro",
            "<h3><b>📅 Weekly Plan</b></h3><ul><li><b>Mon:</b> Top priorities</li><li><b>Tue:</b> Deep work</li><li><b>Wed:</b> Reviews</li><li><b>Thu:</b> Ship milestone</li><li><b>Fri:</b> Clean up &amp; retro</li></ul>"
        );
    };

    const handleAddMeetingNotes = () => {
        onAddNote(
            'pink',
            "📝 Meeting Notes:\nAgenda:\n• Key topic\n\nDecisions:\n• Agreed next step\n\nAction Items:\nFollow up owner",
            "<h3><b>📝 Meeting Notes</b></h3><p><b>Agenda:</b> Key topic</p><p><b>Decisions:</b> Agreed next step</p><ul class=\"checklist-list\"><li><span>Follow up with team</span></li></ul>"
        );
    };

    const handleAddKanbanCard = () => {
        onAddNote(
            'canary',
            "🗂️ Kanban Card:\nTo Do:\n• Define scope\n\nIn Progress:\n• Draft layout\n\nDone:\n• Kickoff",
            "<h3><b>🗂️ Kanban Card</b></h3><p><b>To Do:</b> Define scope</p><p><b>In Progress:</b> Draft layout</p><p><b>Done:</b> Kickoff</p>"
        );
    };

    return (
        <>
            {/* Mobile Top App Bar */}
            <div className="lg:hidden absolute top-0 left-0 right-0 z-[40] h-14 bg-slate-900/95 backdrop-blur-sm border-b border-slate-700/80 shadow-glass flex items-center justify-between px-3">
                <button
                    data-ftue="mobile-menu-btn"
                    onClick={() => setIsMobileMenuOpen(true)}
                    className="p-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-200 transition-colors shrink-0"
                    aria-label="Open Mobile Menu"
                >
                    <Menu className="w-5 h-5" />
                </button>
                <div className="flex flex-col items-center justify-center gap-1.5 min-w-0 px-2">
                    <div className="flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 shrink-0" />
                        <span className="font-bold text-base sm:text-lg tracking-tight text-white leading-none">Stickynote</span>
                    </div>
                    <SaveStatusBadge status={saveStatus} lastSavedAt={lastSavedAt} variant="inline" />
                </div>
                <button
                    data-ftue="mobile-add-note"
                    onClick={() => {
                        if (readOnly) return;
                        onAddNote();
                        if (window.innerWidth < 1024) setIsMobileMenuOpen(false);
                    }}
                    disabled={readOnly}
                    title={readOnly ? 'Read-only shared view' : 'Add Sticky Note'}
                    className={`h-8 px-3 rounded-xl font-bold text-xs flex items-center shadow transition-transform shrink-0 ${readOnly
                        ? 'bg-slate-800 text-slate-500 cursor-not-allowed opacity-60'
                        : 'bg-amber-500 text-slate-900 active:scale-95'
                        }`}
                >
                    <Plus className="w-4 h-4 stroke-[3]" />
                </button>
            </div>

            {/* Backdrop for Mobile Drawer */}
            {isMobileMenuOpen && (
                <div
                    className="lg:hidden fixed inset-0 z-[45] bg-black/60 backdrop-blur-sm"
                    onClick={() => setIsMobileMenuOpen(false)}
                />
            )}

            {/* Main Utility Bar: Floating Pill on Desktop, Lateral Drawer on Mobile */}
            <div
                data-utility-bar="true"
                onMouseEnter={onBarHover}
                className={`
                fixed lg:absolute z-[50] transition-all duration-300 ease-out flex flex-col lg:flex-row
                lg:top-4 lg:left-1/2 lg:-translate-x-1/2 lg:max-w-[95vw] lg:bg-slate-900/85 lg:backdrop-blur-md lg:rounded-2xl lg:border lg:border-slate-700/80 lg:shadow-glass lg:w-max lg:h-12
                top-0 bottom-0 left-0 w-72 bg-slate-900 border-r border-slate-700/80 shadow-2xl overflow-y-auto lg:overflow-visible no-scrollbar
                ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-[-50%]'}
                ${isIdleHidden && !isMobileMenuOpen ? 'lg:opacity-30 lg:hover:opacity-100 lg:focus-within:opacity-100 lg:translate-y-0' : 'lg:opacity-100 lg:translate-y-0'}
            `}>
                {/* Close Button for Drawer (Mobile Only) */}
                <div className="lg:hidden flex items-center justify-between p-4 border-b border-slate-700/80 mb-2 shrink-0">
                    <span className="font-bold text-white tracking-wide">Menu</span>
                    <button onClick={() => setIsMobileMenuOpen(false)} className="p-1 bg-slate-800 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-white transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-4 lg:gap-2 px-4 lg:px-3 pb-6 lg:pb-0 w-full lg:w-max shrink-0">

                    {/* Brand Icon & Name */}
                    <div className="hidden lg:flex items-center gap-2 pl-1 pr-3 border-r border-slate-700/80 shrink-0 h-8">
                        <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-400 to-yellow-200 flex items-center justify-center shadow shrink-0">
                            <Sparkles className="w-4 h-4 text-slate-900" />
                        </div>
                        <div className="hidden sm:block">
                            <span className="text-xs font-bold tracking-tight text-white leading-none block">Screen Stickynote</span>
                            <p className="text-[10px] text-amber-400 font-mono leading-none mt-1">screenstickynote.com</p>
                        </div>
                    </div>

                    {/* Add Note Dropdown */}
                    <div className="flex items-center gap-2 lg:gap-1.5 shrink-0 w-full lg:w-auto" ref={newNoteDropdownRef}>
                        <div
                            data-ftue="new-note"
                            className="relative flex-1 lg:flex-none"
                            onMouseEnter={readOnly ? undefined : handleNewNoteMouseEnter}
                            onMouseLeave={readOnly ? undefined : handleNewNoteMouseLeave}
                        >
                            <button
                                disabled={readOnly}
                                onClick={() => {
                                    if (readOnly) return;
                                    if (!isNewNoteOpen) {
                                        setNewNotePos(computeDropdownPos(newNoteDropdownRef.current, 192));
                                    }
                                    setIsNewNoteOpen(!isNewNoteOpen);
                                    setIsFilterOpen(false);
                                    setIsInfoOpen(false);
                                    setIsExportOpen(false);
                                    setIsPinnedOpen(false);
                                }}
                                title={readOnly ? 'Read-only shared view' : 'Create a new note'}
                                className={`flex items-center justify-center gap-1 h-10 lg:h-8 w-full px-3 text-xs rounded-xl shadow transition-all ${readOnly
                                    ? 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed opacity-50'
                                    : `text-slate-950 font-bold active:scale-95 ${isNewNoteOpen ? 'bg-amber-400' : 'bg-amber-500 hover:bg-amber-400'}`
                                    }`}
                            >
                                <Plus className="w-4 h-4 stroke-[3] shrink-0" />
                                <span className="whitespace-nowrap">New Note</span>
                                <ChevronDown className={`w-3.5 h-3.5 -mr-1 shrink-0 transition-transform ${isNewNoteOpen ? 'rotate-180' : ''}`} />
                            </button>

                            {isNewNoteOpen && createPortal(
                                <div
                                    ref={newNoteMenuRef}
                                    className="fixed w-48 bg-slate-900/95 backdrop-blur-xl border border-slate-700/90 rounded-2xl shadow-2xl overflow-hidden z-[9999] animate-in fade-in slide-in-from-top-2 p-1.5 before:content-[''] before:absolute before:-top-3 before:left-0 before:right-0 before:h-3"
                                    style={{ top: newNotePos.top, left: newNotePos.left }}
                                    onMouseEnter={handleNewNoteMouseEnter}
                                    onMouseLeave={handleNewNoteMouseLeave}
                                    onMouseDown={(e) => e.stopPropagation()}
                                >
                                    <button
                                        onClick={() => {
                                            onAddNote();
                                            setIsNewNoteOpen(false);
                                            if (window.innerWidth < 1024) setIsMobileMenuOpen(false);
                                        }}
                                        className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-slate-800 hover:text-white rounded-lg flex items-center gap-2 transition-colors"
                                    >
                                        <div className="w-6 h-6 rounded bg-slate-800 flex items-center justify-center shrink-0">
                                            <Plus className="w-3.5 h-3.5 text-amber-400 stroke-[3]" />
                                        </div>
                                        Standard Note
                                    </button>
                                    <button
                                        onClick={() => {
                                            handleAddTodoTemplate();
                                            setIsNewNoteOpen(false);
                                            if (window.innerWidth < 1024) setIsMobileMenuOpen(false);
                                        }}
                                        className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-slate-800 hover:text-white rounded-lg flex items-center gap-2 transition-colors mt-0.5"
                                    >
                                        <div className="w-6 h-6 rounded bg-slate-800 flex items-center justify-center shrink-0">
                                            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                                        </div>
                                        Task Checklist
                                    </button>
                                    <button
                                        onClick={() => {
                                            handleAddQuickNote();
                                            setIsNewNoteOpen(false);
                                            if (window.innerWidth < 1024) setIsMobileMenuOpen(false);
                                        }}
                                        className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-slate-800 hover:text-white rounded-lg flex items-center gap-2 transition-colors mt-0.5"
                                    >
                                        <div className="w-6 h-6 rounded bg-slate-800 flex items-center justify-center shrink-0">
                                            <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                                        </div>
                                        Quick Idea
                                    </button>
                                    <div className="my-1 border-t border-slate-800" />
                                    <button
                                        onClick={() => {
                                            handleAddWeeklyPlanner();
                                            setIsNewNoteOpen(false);
                                            if (window.innerWidth < 1024) setIsMobileMenuOpen(false);
                                        }}
                                        className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-slate-800 hover:text-white rounded-lg flex items-center gap-2 transition-colors"
                                    >
                                        <div className="w-6 h-6 rounded bg-slate-800 flex items-center justify-center shrink-0">
                                            <Calendar className="w-3.5 h-3.5 text-orange-400" />
                                        </div>
                                        Weekly Planner
                                    </button>
                                    <button
                                        onClick={() => {
                                            handleAddMeetingNotes();
                                            setIsNewNoteOpen(false);
                                            if (window.innerWidth < 1024) setIsMobileMenuOpen(false);
                                        }}
                                        className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-slate-800 hover:text-white rounded-lg flex items-center gap-2 transition-colors mt-0.5"
                                    >
                                        <div className="w-6 h-6 rounded bg-slate-800 flex items-center justify-center shrink-0">
                                            <Users className="w-3.5 h-3.5 text-pink-400" />
                                        </div>
                                        Meeting Notes
                                    </button>
                                    <button
                                        onClick={() => {
                                            handleAddKanbanCard();
                                            setIsNewNoteOpen(false);
                                            if (window.innerWidth < 1024) setIsMobileMenuOpen(false);
                                        }}
                                        className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-slate-800 hover:text-white rounded-lg flex items-center gap-2 transition-colors mt-0.5"
                                    >
                                        <div className="w-6 h-6 rounded bg-slate-800 flex items-center justify-center shrink-0">
                                            <Columns3 className="w-3.5 h-3.5 text-yellow-400" />
                                        </div>
                                        Kanban Card
                                    </button>
                                </div>,
                                document.body
                            )}
                        </div>

                        <button
                            data-stickers-btn="true"
                            data-ftue="stickers"
                            disabled={readOnly}
                            onClick={(e) => {
                                if (readOnly) return;
                                e.stopPropagation();
                                onToggleStickers();
                                if (window.innerWidth < 1024) {
                                    setIsMobileMenuOpen(false);
                                }
                            }}
                            onMouseDown={(e) => e.stopPropagation()}
                            title={readOnly ? 'Read-only shared view' : 'Open Buttons & Badges Panel'}
                            className={`flex items-center justify-center gap-2 lg:gap-1 h-10 lg:h-8 flex-1 lg:flex-none px-3 lg:px-2.5 text-xs rounded-xl border transition-all ${readOnly
                                ? 'bg-slate-800 text-slate-500 border-slate-700 cursor-not-allowed opacity-50'
                                : isStickersOpen
                                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-sm'
                                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                                }`}
                        >
                            <span className="text-sm leading-none">🏷️</span>
                            <span className="font-medium">Stickers</span>
                        </button>
                    </div>

                    <div className="w-full h-[1px] lg:w-[1px] lg:h-5 bg-slate-700/80 lg:mx-1 shrink-0" />

                    {/* Search Bar */}
                    <div className="relative flex items-center shrink-0 w-full lg:w-auto h-10 lg:h-8">
                        <Search className="w-4 h-4 lg:w-3.5 lg:h-3.5 absolute left-3 lg:left-2.5 text-slate-400 pointer-events-none" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => onSearchChange(e.target.value)}
                            onFocus={() => onSearchFocusChange?.(true)}
                            onBlur={() => onSearchFocusChange?.(false)}
                            placeholder="Search notes..."
                            className="w-full lg:w-36 h-full bg-slate-800/90 text-xs pl-9 lg:pl-8 pr-8 lg:pr-7 rounded-xl border border-slate-700 text-slate-100 placeholder-slate-400 outline-none focus:border-amber-400 lg:focus:w-44 transition-all"
                        />
                        {searchQuery && (
                            <button
                                onClick={() => onSearchChange('')}
                                title="Clear search"
                                className="absolute right-2 text-slate-400 hover:text-white p-1 lg:p-0.5 rounded-full hover:bg-slate-700"
                            >
                                <X className="w-4 h-4 lg:w-3 lg:h-3" />
                            </button>
                        )}
                    </div>

                    {/* Color Filter Dropdown (Hover on Desktop, Tap/Click on Mobile & Tablet) */}
                    <div
                        ref={filterDropdownRef}
                        className="relative shrink-0 w-full lg:w-auto"
                        onMouseEnter={handleMouseEnter}
                        onMouseLeave={handleMouseLeave}
                    >
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
                                setDropdownPos(computeDropdownPos(filterDropdownRef.current, 208));
                                setIsNewNoteOpen(false);
                                setIsInfoOpen(false);
                                setIsExportOpen(false);
                                setIsFilterOpen((prev) => {
                                    const nextState = !prev;
                                    setIsPinnedOpen(nextState);
                                    return nextState;
                                });
                            }}
                            title="Filter Notes by Color"
                            className={`flex items-center justify-between lg:justify-start gap-2 lg:gap-1.5 h-10 lg:h-8 w-full px-3 lg:px-2.5 text-xs rounded-xl border transition-all ${selectedColorFilter !== 'all' || isFilterOpen
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/60 shadow-sm'
                                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                                }`}
                        >
                            <div className="flex items-center gap-2 lg:gap-1.5">
                                {selectedColorFilter === 'all' ? (
                                    <Filter className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-amber-400" />
                                ) : (
                                    <span
                                        className="w-4 h-4 lg:w-3 lg:h-3 rounded-full border border-slate-900 shadow-sm shrink-0"
                                        style={{ backgroundColor: COLOR_PROFILES[selectedColorFilter]?.headerHex }}
                                    />
                                )}
                                <span className="font-medium text-xs">
                                    {selectedColorFilter === 'all'
                                        ? 'Filter'
                                        : COLOR_PROFILES[selectedColorFilter]?.name.split(' ')[0]}
                                </span>
                            </div>
                            <ChevronDown
                                className={`w-4 h-4 lg:w-3.5 lg:h-3.5 text-slate-400 transition-transform duration-200 ${isFilterOpen ? 'rotate-180 text-amber-400' : ''
                                    }`}
                            />
                        </button>

                        {/* Dropdown Menu Portal */}
                        {isFilterOpen && createPortal(
                            <div
                                ref={filterMenuRef}
                                style={{ top: `${dropdownPos.top}px`, left: `${dropdownPos.left}px` }}
                                className="fixed z-[9999] w-52 bg-slate-900/95 backdrop-blur-xl border border-slate-700/90 shadow-2xl rounded-2xl p-2 flex flex-col gap-1 text-slate-100 animate-in fade-in zoom-in-95 duration-150 before:content-[''] before:absolute before:-top-3 before:left-0 before:right-0 before:h-3"
                                onClick={(e) => e.stopPropagation()}
                                onMouseDown={(e) => e.stopPropagation()}
                                onMouseEnter={handleMouseEnter}
                                onMouseLeave={handleMouseLeave}
                            >
                                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
                                    <span>Filter Palette</span>
                                    {selectedColorFilter !== 'all' && (
                                        <button
                                            onClick={() => {
                                                onFilterChange('all');
                                                closeDropdown();
                                            }}
                                            className="text-amber-400 hover:underline capitalize font-normal text-[10px]"
                                        >
                                            Reset
                                        </button>
                                    )}
                                </div>

                                {/* Quick Palette Dot Swatches */}
                                <div className="flex items-center justify-between px-2 py-1.5 bg-slate-800/60 rounded-xl border border-slate-700/50 mb-1">
                                    <button
                                        onClick={() => {
                                            onFilterChange('all');
                                            closeDropdown();
                                        }}
                                        title="All colors"
                                        className={`px-1.5 py-0.5 text-[10px] font-bold rounded-lg ${selectedColorFilter === 'all'
                                            ? 'bg-amber-500 text-slate-950'
                                            : 'text-slate-400 hover:text-white'
                                            }`}
                                    >
                                        All
                                    </button>
                                    {COLOR_LIST.map((color) => (
                                        <button
                                            key={color.id}
                                            onClick={() => {
                                                onFilterChange(color.id);
                                                closeDropdown();
                                            }}
                                            title={`Filter ${color.name}`}
                                            style={{ backgroundColor: color.headerHex }}
                                            className={`w-4 h-4 rounded-full border border-slate-900/60 transition-transform ${selectedColorFilter === color.id
                                                ? 'ring-2 ring-white scale-110 shadow-md'
                                                : 'opacity-85 hover:opacity-100 hover:scale-110'
                                                }`}
                                        />
                                    ))}
                                </div>

                                {/* Detailed Color List */}
                                <button
                                    onClick={() => {
                                        onFilterChange('all');
                                        closeDropdown();
                                    }}
                                    className={`flex items-center justify-between w-full px-2.5 py-1.5 rounded-xl text-xs transition-colors ${selectedColorFilter === 'all'
                                        ? 'bg-amber-500/20 text-amber-300 font-semibold'
                                        : 'hover:bg-slate-800 text-slate-300'
                                        }`}
                                >
                                    <div className="flex items-center gap-2">
                                        <div className="w-4 h-4 rounded-full bg-gradient-to-tr from-amber-400 via-rose-400 to-sky-400 border border-slate-700" />
                                        <span>All Notes</span>
                                    </div>
                                    {selectedColorFilter === 'all' && <Check className="w-3.5 h-3.5 text-amber-400" />}
                                </button>

                                {COLOR_LIST.map((color) => {
                                    const count = notes.filter((n) => n.color === color.id).length;
                                    const isSelected = selectedColorFilter === color.id;
                                    return (
                                        <button
                                            key={color.id}
                                            onClick={() => {
                                                onFilterChange(color.id);
                                                closeDropdown();
                                            }}
                                            className={`flex items-center justify-between w-full px-2.5 py-1.5 rounded-xl text-xs transition-colors ${isSelected
                                                ? 'bg-amber-500/20 text-amber-300 font-semibold'
                                                : 'hover:bg-slate-800 text-slate-300'
                                                }`}
                                        >
                                            <div className="flex items-center gap-2">
                                                <span
                                                    className="w-3.5 h-3.5 rounded-full border border-slate-900/80 shadow-sm shrink-0"
                                                    style={{ backgroundColor: color.headerHex }}
                                                />
                                                <span>{color.name}</span>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                {count > 0 && (
                                                    <span className="text-[10px] font-mono px-1.5 py-0.2 bg-slate-800 text-slate-400 rounded-md border border-slate-700">
                                                        {count}
                                                    </span>
                                                )}
                                                {isSelected && <Check className="w-3.5 h-3.5 text-amber-400" />}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>,
                            document.body
                        )}
                    </div>

                    <div className="w-full h-[1px] lg:w-[1px] lg:h-5 bg-slate-700/80 lg:mx-1 shrink-0" />

                    {/* Undo & Redo Action Buttons */}
                    <div className="flex items-center gap-2 lg:gap-1 shrink-0 w-full lg:w-auto">
                        <button
                            onClick={onUndo}
                            disabled={!canUndo}
                            title="Undo Delete / Action (Ctrl+Z)"
                            className={`flex-1 lg:flex-none flex items-center justify-center gap-2 lg:gap-1 h-10 lg:h-8 px-3 lg:px-2 bg-slate-800 text-xs rounded-xl border border-slate-700 transition-all ${canUndo
                                ? 'hover:bg-slate-700 text-slate-200 hover:text-amber-400 cursor-pointer active:scale-95'
                                : 'opacity-40 text-slate-500 cursor-not-allowed'
                                }`}
                        >
                            <Undo2 className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
                            <span className="inline lg:hidden xl:inline text-[11px]">Undo</span>
                        </button>

                        <button
                            onClick={onRedo}
                            disabled={!canRedo}
                            title="Redo Action (Ctrl+Y)"
                            className={`flex-1 lg:flex-none flex items-center justify-center gap-2 lg:gap-1 h-10 lg:h-8 px-3 lg:px-2 bg-slate-800 text-xs rounded-xl border border-slate-700 transition-all ${canRedo
                                ? 'hover:bg-slate-700 text-slate-200 hover:text-amber-400 cursor-pointer active:scale-95'
                                : 'opacity-40 text-slate-500 cursor-not-allowed'
                                }`}
                        >
                            <Redo2 className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
                            <span className="inline lg:hidden xl:inline text-[11px]">Redo</span>
                        </button>
                    </div>

                    <div className="w-full h-[1px] lg:w-[1px] lg:h-5 bg-slate-700/80 lg:mx-1 shrink-0" />

                    {/* Backup Download, PNG Export, Import & Share Buttons */}
                    <div data-ftue="backup-share" className="flex flex-wrap lg:flex-nowrap items-center gap-2 lg:gap-1 shrink-0 w-full lg:w-auto">
                        {/* Desktop Export Dropdown (JSON + PNG + Backup Nudge) */}
                        <div
                            ref={exportDropdownRef}
                            className="hidden lg:block relative"
                            onMouseEnter={handleExportMouseEnter}
                            onMouseLeave={handleExportMouseLeave}
                        >
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    if (exportHoverTimeoutRef.current) clearTimeout(exportHoverTimeoutRef.current);
                                    setExportPos(computeDropdownPos(exportDropdownRef.current, 212, true));
                                    setIsFilterOpen(false);
                                    setIsNewNoteOpen(false);
                                    setIsInfoOpen(false);
                                    setIsPinnedOpen(false);
                                    setIsExportOpen((prev) => !prev);
                                }}
                                title={showBackupNudge ? 'Local-only storage: export a backup soon' : 'Export JSON Backup or PNG Image'}
                                className={`relative flex items-center justify-center gap-1 h-8 px-2.5 text-xs rounded-xl border transition-colors ${isExportOpen
                                    ? 'bg-slate-700 text-white border-amber-500/50'
                                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                                    }`}
                            >
                                <Download className="w-3.5 h-3.5 text-amber-400" />
                                <span className="hidden md:inline text-xs">Export</span>
                                <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform ${isExportOpen ? 'rotate-180 text-amber-400' : ''}`} />
                                {showBackupNudge && (
                                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-slate-900 animate-pulse" />
                                )}
                            </button>

                            {isExportOpen && createPortal(
                                <div
                                    ref={exportMenuRef}
                                    style={{ top: `${exportPos.top}px`, left: `${exportPos.left}px` }}
                                    onMouseEnter={handleExportMouseEnter}
                                    onMouseLeave={handleExportMouseLeave}
                                    onMouseDown={(e) => e.stopPropagation()}
                                    className="fixed z-[9999] w-[212px] flex flex-col bg-slate-900/95 backdrop-blur-xl border border-slate-700/90 rounded-2xl shadow-2xl p-1.5 gap-1 animate-in fade-in zoom-in-95 duration-150 before:content-[''] before:absolute before:-top-3 before:left-0 before:right-0 before:h-3"
                                >
                                    <button
                                        onClick={handleExportBackup}
                                        className="w-full text-left px-2.5 py-2 text-xs text-slate-200 hover:bg-slate-800 hover:text-white rounded-xl flex items-center gap-2 transition-colors"
                                    >
                                        <FileJson className="w-4 h-4 text-amber-400 shrink-0" />
                                        <div>
                                            <div className="font-semibold">Export JSON Backup</div>
                                            <div className="text-[10px] text-slate-400">Restore notes, stickers &amp; media</div>
                                        </div>
                                    </button>
                                    <button
                                        onClick={handleExportPng}
                                        className="w-full text-left px-2.5 py-2 text-xs text-slate-200 hover:bg-slate-800 hover:text-white rounded-xl flex items-center gap-2 transition-colors"
                                    >
                                        <ImageIcon className="w-4 h-4 text-emerald-400 shrink-0" />
                                        <div>
                                            <div className="font-semibold">Export PNG Image</div>
                                            <div className="text-[10px] text-slate-400">High-res snapshot of board</div>
                                        </div>
                                    </button>
                                    {showBackupNudge && (
                                        <div className="mt-0.5 p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[10px] text-amber-200 flex flex-col gap-1">
                                            <div className="flex items-start gap-1.5 leading-snug">
                                                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                                                <span>Notes are saved only in this browser. Back up regularly!</span>
                                            </div>
                                            {onDismissBackupNudge && (
                                                <button
                                                    onClick={() => onDismissBackupNudge()}
                                                    className="self-end text-[10px] text-amber-300/80 hover:text-amber-200 underline"
                                                >
                                                    Dismiss
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>,
                                document.body
                            )}
                        </div>

                        {/* Mobile Export Buttons */}
                        <button
                            onClick={handleExportBackup}
                            title="Download JSON Backup (Save notes)"
                            className="lg:hidden relative flex-1 flex items-center justify-center gap-1.5 h-10 px-3 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-xl border border-slate-700 transition-colors"
                        >
                            <FileJson className="w-4 h-4 text-amber-400" />
                            <span>JSON</span>
                            {showBackupNudge && (
                                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-slate-900" />
                            )}
                        </button>
                        <button
                            onClick={handleExportPng}
                            title="Export Board as PNG Image"
                            className="lg:hidden flex-1 flex items-center justify-center gap-1.5 h-10 px-3 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-xl border border-slate-700 transition-colors"
                        >
                            <ImageIcon className="w-4 h-4 text-emerald-400" />
                            <span>PNG</span>
                        </button>

                        <button
                            onClick={() => !readOnly && fileInputRef.current?.click()}
                            disabled={readOnly}
                            title={readOnly ? 'Exit shared view to import a backup' : 'Upload / Sync JSON Backup'}
                            className={`flex-1 lg:flex-none flex items-center justify-center gap-2 lg:gap-1 h-10 lg:h-8 px-3 lg:px-2.5 bg-slate-800 text-xs rounded-xl border border-slate-700 transition-colors ${readOnly
                                ? 'opacity-40 text-slate-500 cursor-not-allowed'
                                : 'hover:bg-slate-700 text-slate-200'
                                }`}
                        >
                            <Upload className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-sky-400" />
                            <span className="inline lg:hidden md:inline lg:text-xs">Import</span>
                        </button>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".json"
                            onChange={handleImportBackup}
                            className="hidden"
                        />

                        {onShareLink && (
                            <button
                                onClick={() => {
                                    onShareLink();
                                    if (window.innerWidth < 1024) setIsMobileMenuOpen(false);
                                }}
                                title="Copy Shareable Read-Only Board Link"
                                className="flex-1 lg:flex-none flex items-center justify-center gap-2 lg:gap-1 h-10 lg:h-8 px-3 lg:px-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-emerald-300 text-xs rounded-xl border border-slate-700 transition-colors active:scale-95"
                            >
                                <Share2 className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-emerald-400" />
                                <span className="inline lg:hidden text-xs">Share</span>
                            </button>
                        )}
                    </div>

                    <div className="w-full h-[1px] lg:w-[1px] lg:h-5 bg-slate-700/80 lg:mx-1 shrink-0" />

                    {/* Alarm Notification Status Toggle */}
                    <button
                        onClick={() => {
                            if (!isAlarmEnabled && notificationPermission === 'default') {
                                onRequestNotificationPermission();
                            }
                            onToggleAlarm();
                        }}
                        title={
                            isAlarmEnabled
                                ? 'Alarms Enabled (Click to Turn Off)'
                                : 'Alarms Muted (Click to Turn On)'
                        }
                        className={`h-10 lg:h-8 w-full lg:w-max px-3 lg:px-2.5 rounded-xl border text-xs flex items-center justify-center gap-2 lg:gap-1 shrink-0 transition-all active:scale-95 ${isAlarmEnabled
                            ? 'bg-emerald-950/80 text-emerald-300 border-emerald-600/80 hover:bg-emerald-900/80 shadow-sm'
                            : 'bg-rose-950/80 text-rose-300 border-rose-600/80 hover:bg-rose-900/80 opacity-90'
                            }`}
                    >
                        {isAlarmEnabled ? (
                            <Bell className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-emerald-400" />
                        ) : (
                            <BellOff className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-rose-400" />
                        )}
                        <span className="inline lg:hidden xl:inline text-[11px] font-mono font-medium whitespace-nowrap">
                            {isAlarmEnabled ? 'Alarms On' : 'Alarms Off'}
                        </span>
                    </button>

                    {/* Legal / About Links */}
                    <div className="w-full h-[1px] lg:w-[1px] lg:h-5 bg-slate-700/80 lg:mx-1 shrink-0" />

                    {/* Mobile: Horizontal Footer Links */}
                    <div className="lg:hidden flex flex-row flex-wrap items-center justify-center gap-x-5 gap-y-3 w-full py-4 mt-auto mb-2 px-4 shadow-[0_-15px_15px_-15px_rgba(0,0,0,0.5)]">
                        <a href="/about/" onClick={() => setIsMobileMenuOpen(false)} className="text-[11px] font-bold text-slate-400 hover:text-amber-400 transition-colors uppercase tracking-widest whitespace-nowrap">About Us</a>
                        <a href="/blog/" className="text-[11px] font-bold text-slate-400 hover:text-amber-400 transition-colors uppercase tracking-widest whitespace-nowrap">Blog</a>
                        <a href="/privacy/" className="text-[11px] font-bold text-slate-400 hover:text-amber-400 transition-colors uppercase tracking-widest whitespace-nowrap">Privacy</a>
                        <a href="/terms/" className="text-[11px] font-bold text-slate-400 hover:text-amber-400 transition-colors uppercase tracking-widest whitespace-nowrap">Terms</a>
                        <a href="/contact/" className="text-[11px] font-bold text-slate-400 hover:text-amber-400 transition-colors uppercase tracking-widest whitespace-nowrap">Contact</a>
                    </div>

                    {/* Desktop: Unified Info Portal Dropdown */}
                    <div
                        ref={infoDropdownRef}
                        className="hidden lg:flex relative shrink-0 flex-col items-center w-auto"
                        onMouseEnter={handleInfoMouseEnter}
                        onMouseLeave={handleInfoMouseLeave}
                    >
                        <button
                            aria-label="More information and links"
                            aria-expanded={isInfoOpen}
                            onClick={(e) => {
                                e.stopPropagation();
                                if (infoHoverTimeoutRef.current) clearTimeout(infoHoverTimeoutRef.current);
                                setInfoPos(computeDropdownPos(infoDropdownRef.current, 152, true));
                                setIsFilterOpen(false);
                                setIsNewNoteOpen(false);
                                setIsExportOpen(false);
                                setIsPinnedOpen(false);
                                setIsInfoOpen((prev) => !prev);
                            }}
                            className={`h-8 w-auto px-2.5 rounded-xl border transition-colors text-xs flex items-center justify-center gap-1.5 focus:outline-none ${isInfoOpen
                                ? 'bg-slate-800 text-white border-slate-700'
                                : 'border-transparent hover:bg-slate-800 text-slate-400 hover:text-white'
                                }`}
                        >
                            <Info className={`w-4 h-4 transition-colors ${isInfoOpen ? 'text-amber-400' : 'text-emerald-500/80'}`} />
                            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isInfoOpen ? 'rotate-180 text-amber-400' : ''}`} />
                        </button>

                        {isInfoOpen && createPortal(
                            <div
                                ref={infoMenuRef}
                                style={{ top: `${infoPos.top}px`, left: `${infoPos.left}px` }}
                                onMouseEnter={handleInfoMouseEnter}
                                onMouseLeave={handleInfoMouseLeave}
                                onMouseDown={(e) => e.stopPropagation()}
                                className="fixed z-[9999] w-[152px] flex flex-col bg-slate-900/95 backdrop-blur-xl border border-slate-700/90 rounded-2xl shadow-2xl p-1.5 gap-0.5 animate-in fade-in zoom-in-95 duration-150 before:content-[''] before:absolute before:-top-3 before:left-0 before:right-0 before:h-3"
                            >
                                <a href="/about/" onClick={closeDropdown} className="text-xs px-3 py-1.5 text-slate-300 hover:text-amber-400 hover:bg-slate-800/80 rounded-lg transition-colors font-medium text-left">About Us</a>
                                <a href="/blog/" onClick={closeDropdown} className="text-xs px-3 py-1.5 text-slate-300 hover:text-amber-400 hover:bg-slate-800/80 rounded-lg transition-colors font-medium text-left">Visit Blog</a>
                                <a href="/privacy/" onClick={closeDropdown} className="text-xs px-3 py-1.5 text-slate-300 hover:text-amber-400 hover:bg-slate-800/80 rounded-lg transition-colors font-medium text-left">Privacy Policy</a>
                                <a href="/terms/" onClick={closeDropdown} className="text-xs px-3 py-1.5 text-slate-300 hover:text-amber-400 hover:bg-slate-800/80 rounded-lg transition-colors font-medium text-left">Terms of Service</a>
                                <a href="/contact/" onClick={closeDropdown} className="text-xs px-3 py-1.5 text-slate-300 hover:text-amber-400 hover:bg-slate-800/80 rounded-lg transition-colors font-medium text-left">Contact Us</a>
                            </div>,
                            document.body
                        )}
                    </div>
                </div>
            </div>

            {/* Safer JSON Import Confirmation Modal (Merge vs Replace) */}
            {pendingImport && createPortal(
                <div
                    onMouseDown={(e) => {
                        e.stopPropagation();
                        if (e.target === e.currentTarget) setPendingImport(null);
                    }}
                    className="fixed inset-0 z-[10001] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
                >
                    <div className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-5 text-slate-100 animate-in fade-in zoom-in-95 duration-150">
                        <div className="flex items-start justify-between gap-3 mb-3">
                            <div className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
                                    <Upload className="w-4 h-4 text-sky-400" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-white leading-tight">Import Backup</h3>
                                    <p className="text-[11px] text-slate-400 truncate max-w-[210px]">{pendingImport.fileName}</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setPendingImport(null)}
                                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <p className="text-xs text-slate-300 leading-relaxed mb-4">
                            Found <span className="font-bold text-amber-300">{pendingImport.notes.length} note(s)</span>
                            {pendingImport.stickers.length > 0 && (
                                <> and <span className="font-bold text-amber-300">{pendingImport.stickers.length} sticker(s)</span></>
                            )}
                            . Choose whether to add them to your current board or replace everything.
                        </p>

                        <div className="flex flex-col gap-2">
                            <button
                                onClick={() => executePendingImport('merge')}
                                className="w-full py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
                            >
                                Merge with Current Board
                            </button>
                            <button
                                onClick={() => executePendingImport('replace')}
                                className="w-full py-2 px-3 rounded-xl bg-rose-950/70 hover:bg-rose-900/80 text-rose-200 border border-rose-500/40 font-semibold text-xs transition-colors cursor-pointer"
                            >
                                Replace Current Board
                            </button>
                            <button
                                onClick={() => setPendingImport(null)}
                                className="w-full py-1.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs transition-colors cursor-pointer"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </>
    );
};
