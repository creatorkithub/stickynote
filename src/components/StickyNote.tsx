/* eslint-disable react-hooks/exhaustive-deps */
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
    Pin,
    Palette,
    Bell,
    Bold,
    Italic,
    Underline,
    Strikethrough,
    List,
    ListOrdered,
    GripHorizontal,
    Check,
    Clock,
    X,
    Image as ImageIcon,
    CheckSquare,
    Highlighter,
    Mic,
    Upload,
    Copy,
    ChevronUp,
    ChevronDown,
    ExternalLink,
    Download,
    MoreHorizontal,
    Trash2
} from 'lucide-react';
import type { StickyNote as StickyNoteType, ColorPaletteId } from '../types/note';
import { COLOR_PROFILES, COLOR_LIST } from '../constants/palettes';
import { exportNoteToPng } from '../utils/exportBoardPng';

interface StickyNoteProps {
    note: StickyNoteType;
    canvasScale: number;
    isSelected?: boolean;
    readOnly?: boolean;
    snapGridSize?: number;
    onUpdateSpatial: (id: number, spatial: Partial<StickyNoteType>) => void;
    onUpdateText: (id: number, content: { text: string; richTextHtml: string }) => void;
    onUpdateImmediate: (id: number, changes: Partial<StickyNoteType>) => void;
    onDelete: (id: number) => void;
    onBringToFront: (id: number) => void;
    onSendToBack?: (id: number) => void;
    onDuplicate?: (id: number) => void;
    onDragMove?: (id: number, pos: { x: number; y: number } | null) => void;
}

export const StickyNote: React.FC<StickyNoteProps> = ({
    note,
    canvasScale,
    isSelected = false,
    readOnly = false,
    snapGridSize = 0,
    onUpdateSpatial,
    onUpdateText,
    onUpdateImmediate,
    onDelete,
    onBringToFront,
    onSendToBack,
    onDuplicate,
    onDragMove,
}) => {
    const [isDragging, setIsDragging] = useState(false);
    const [isResizing, setIsResizing] = useState(false);
    const [isBold, setIsBold] = useState(false);
    const [isItalic, setIsItalic] = useState(false);
    const [isUnderline, setIsUnderline] = useState(false);
    const [isStrikethrough, setIsStrikethrough] = useState(false);
    const [showAlarmPicker, setShowAlarmPicker] = useState(false);
    const [showMoreMenu, setShowMoreMenu] = useState(false);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [showHighlighter, setShowHighlighter] = useState(false);
    const [isFocused, setIsFocused] = useState(false);
    const [alarmTimeInput, setAlarmTimeInput] = useState(note.reminderTime || '');
    const [isEditingTitle, setIsEditingTitle] = useState(false);
    const [titleInput, setTitleInput] = useState(note.title || '');
    const [isRecording, setIsRecording] = useState(false);
    const [showAudioMenu, setShowAudioMenu] = useState(false);
    const [isExportingPng, setIsExportingPng] = useState(false);
    const [exportSuccess, setExportSuccess] = useState(false);
    const [isLockFeedback, setIsLockFeedback] = useState(false);
    const lockFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const exportFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<BlobPart[]>([]);

    useEffect(() => {
        setTitleInput(note.title || '');
    }, [note.title]);

    useEffect(() => {
        setAlarmTimeInput(note.reminderTime || '');
    }, [note.reminderTime]);

    // Ensure active microphone recording is stopped if note unmounts
    useEffect(() => {
        return () => {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
                try {
                    mediaRecorderRef.current.stream.getTracks().forEach((track) => track.stop());
                    mediaRecorderRef.current.stop();
                } catch {
                    // Ignore cleanup errors
                }
            }
        };
    }, []);

    // Localized Keyword Shortcuts for single-click Focus
    useEffect(() => {
        if (!isFocused) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            const activeEl = document.activeElement;
            const isTyping = activeEl && (
                activeEl.tagName === 'INPUT' ||
                activeEl.tagName === 'TEXTAREA' ||
                activeEl.getAttribute('contenteditable') === 'true'
            );
            if (isTyping) return;

            if (e.ctrlKey || e.metaKey) {
                if (e.key === ']') {
                    e.preventDefault();
                    onBringToFront(note.id!);
                } else if (e.key === '[') {
                    e.preventDefault();
                    if (onSendToBack) onSendToBack(note.id!);
                } else if (e.key.toLowerCase() === 'd' && !readOnly && onDuplicate) {
                    e.preventDefault();
                    onDuplicate(note.id!);
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isFocused, note.id, readOnly, onBringToFront, onSendToBack, onDuplicate]);

    const startEditingTitle = () => {
        const isDefault = !note.title || note.title === 'POST-IT';
        setTitleInput(isDefault ? '' : note.title!);
        setIsEditingTitle(true);
    };

    const handleSaveTitle = () => {
        const trimmed = titleInput.trim();
        const currentTitle = note.title || 'POST-IT';
        const finalTitle = trimmed || 'POST-IT';
        setTitleInput(finalTitle);
        if (finalTitle !== currentTitle) {
            onUpdateImmediate(note.id!, { title: finalTitle });
        }
        setIsEditingTitle(false);
    };

    const [localPos, setLocalPos] = useState({ x: note.x, y: note.y });
    const [localSize, setLocalSize] = useState({ width: note.width, height: note.height });

    const noteRef = useRef<HTMLDivElement>(null);
    const moreMenuRef = useRef<HTMLDivElement>(null);
    const moreBtnRef = useRef<HTMLButtonElement>(null);
    const alarmPickerRef = useRef<HTMLDivElement>(null);
    const alarmBtnRef = useRef<HTMLButtonElement>(null);
    const editableRef = useRef<HTMLDivElement>(null);
    const highlighterRef = useRef<HTMLDivElement>(null);
    const audioBtnRef = useRef<HTMLButtonElement>(null);
    const audioMenuRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const audioInputRef = useRef<HTMLInputElement>(null);
    const dragStartRef = useRef<{ x: number; y: number; noteX: number; noteY: number }>({ x: 0, y: 0, noteX: 0, noteY: 0 });
    const resizeStartRef = useRef<{ x: number; y: number; width: number; height: number }>({ x: 0, y: 0, width: 0, height: 0 });
    const currentPosRef = useRef({ x: note.x, y: note.y });
    const currentSizeRef = useRef({ width: note.width, height: note.height });

    useEffect(() => {
        if (!showMoreMenu && !showAlarmPicker && !showDeleteConfirm && !showHighlighter && !showAudioMenu && !isFocused) return;

        const handleClickOutside = (e: MouseEvent | TouchEvent) => {
            const targetNode = e.target as Node;

            if (showMoreMenu && !moreMenuRef.current?.contains(targetNode) && !moreBtnRef.current?.contains(targetNode)) {
                setShowMoreMenu(false);
            }
            if (showAlarmPicker && !alarmPickerRef.current?.contains(targetNode) && !alarmBtnRef.current?.contains(targetNode)) {
                setShowAlarmPicker(false);
            }
            if (showDeleteConfirm && !noteRef.current?.contains(targetNode)) {
                setShowDeleteConfirm(false);
            }
            if (showHighlighter && !highlighterRef.current?.contains(targetNode)) {
                setShowHighlighter(false);
            }
            if (showAudioMenu && !audioMenuRef.current?.contains(targetNode) && !audioBtnRef.current?.contains(targetNode)) {
                setShowAudioMenu(false);
            }
            if (isFocused && !noteRef.current?.contains(targetNode)) {
                setIsFocused(false);
            }
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setShowMoreMenu(false);
                setShowAlarmPicker(false);
                setShowDeleteConfirm(false);
                setShowHighlighter(false);
                setShowAudioMenu(false);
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
    }, [showMoreMenu, showAlarmPicker, showDeleteConfirm, showHighlighter, showAudioMenu, isFocused]);

    // Track active text formatting (B, I, U, S) based on cursor position inside this note
    const syncFormattingState = useCallback(() => {
        if (!editableRef.current) return;
        const sel = window.getSelection();
        const isInsideEditor =
            document.activeElement === editableRef.current ||
            Boolean(sel && sel.rangeCount > 0 && editableRef.current.contains(sel.anchorNode));
        if (!isInsideEditor) return;

        setIsBold(document.queryCommandState('bold'));
        setIsItalic(document.queryCommandState('italic'));
        setIsUnderline(document.queryCommandState('underline'));
        setIsStrikethrough(document.queryCommandState('strikeThrough'));
    }, []);

    useEffect(() => {
        document.addEventListener('selectionchange', syncFormattingState);
        return () => document.removeEventListener('selectionchange', syncFormattingState);
    }, [syncFormattingState]);

    const toggleRecording = async () => {
        if (isRecording) {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
                mediaRecorderRef.current.stop();
            }
            setIsRecording(false);
            return;
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mediaRecorder = new MediaRecorder(stream);
            mediaRecorderRef.current = mediaRecorder;
            audioChunksRef.current = [];

            mediaRecorder.ondataavailable = (e) => {
                if (e.data.size > 0) {
                    audioChunksRef.current.push(e.data);
                }
            };

            mediaRecorder.onstop = () => {
                const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
                const reader = new FileReader();
                reader.readAsDataURL(audioBlob);
                reader.onloadend = () => {
                    const base64data = reader.result;
                    if (base64data && typeof base64data === 'string') {
                        insertAudioIntoContent(base64data);
                    }
                };

                // Stop all tracks to release microphone
                stream.getTracks().forEach(track => track.stop());
            };

            mediaRecorder.start();
            setIsRecording(true);
        } catch (error) {
            console.error("Error accessing microphone:", error);
            alert("Could not access microphone.");
        }
    };

    const insertAudioIntoContent = useCallback((audioUrl: string) => {
        if (editableRef.current) {
            editableRef.current.focus();
            const sel = window.getSelection();
            if (sel && sel.rangeCount > 0) {
                const range = sel.getRangeAt(0);
                if (!editableRef.current.contains(range.commonAncestorContainer)) {
                    const newRange = document.createRange();
                    newRange.selectNodeContents(editableRef.current);
                    newRange.collapse(false);
                    sel.removeAllRanges();
                    sel.addRange(newRange);
                }
            }
            const audioHtml = `<div contenteditable="false" class="media-wrapper relative inline-flex w-fit max-w-full group/media align-middle m-0.5 leading-none"><button type="button" class="delete-media-btn absolute -top-2 -right-2 w-5 h-5 bg-red-500 hover:bg-red-600 text-white rounded-full flex items-center justify-center opacity-0 group-hover/media:opacity-100 transition-opacity z-10 shadow-sm border border-white pointer-events-auto cursor-pointer" title="Delete Audio"><svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button><audio controls src="${audioUrl}" class="rounded-md shadow-sm border border-black/10 block m-0 outline-none"></audio></div>&nbsp;`;
            document.execCommand('insertHTML', false, audioHtml);
            if (editableRef.current) {
                const plainText = editableRef.current.innerText || '';
                const htmlText = editableRef.current.innerHTML || '';
                onUpdateText(note.id!, { text: plainText, richTextHtml: htmlText });
            }
        }
    }, [note.id, onUpdateText]);

    const insertImageIntoContent = useCallback((imgUrl: string) => {
        if (editableRef.current) {
            editableRef.current.focus();
            const sel = window.getSelection();
            if (sel && sel.rangeCount > 0) {
                const range = sel.getRangeAt(0);
                if (!editableRef.current.contains(range.commonAncestorContainer)) {
                    const newRange = document.createRange();
                    newRange.selectNodeContents(editableRef.current);
                    newRange.collapse(false);
                    sel.removeAllRanges();
                    sel.addRange(newRange);
                }
            }
            const imgHtml = `<div contenteditable="false" class="media-wrapper relative inline-flex w-fit max-w-full group/media align-middle m-0.5 leading-none"><button type="button" class="delete-media-btn absolute -top-2 -right-2 w-5 h-5 bg-red-500 hover:bg-red-600 text-white rounded-full flex items-center justify-center opacity-0 group-hover/media:opacity-100 transition-opacity z-10 shadow-sm border border-white pointer-events-auto cursor-pointer" title="Delete Image"><svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button><img src="${imgUrl}" alt="Note image" class="rounded-lg shadow-sm border border-black/10 block m-0 object-contain outline-none" /></div>&nbsp;`;
            document.execCommand('insertHTML', false, imgHtml);
            if (editableRef.current) {
                const plainText = editableRef.current.innerText || '';
                const htmlText = editableRef.current.innerHTML || '';
                onUpdateText(note.id!, { text: plainText, richTextHtml: htmlText });
            }
        }
    }, [note.id, onUpdateText]);

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            const dataUrl = event.target?.result as string;
            if (dataUrl) {
                if (file.type.startsWith('audio/')) {
                    insertAudioIntoContent(dataUrl);
                } else {
                    insertImageIntoContent(dataUrl);
                }
            }
        };
        reader.readAsDataURL(file);
        e.target.value = '';
    };

    const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
        const items = e.clipboardData.items;
        for (let i = 0; i < items.length; i++) {
            if (items[i].type.indexOf('image') !== -1) {
                e.preventDefault();
                const file = items[i].getAsFile();
                if (file) {
                    const reader = new FileReader();
                    reader.onload = (event) => {
                        const dataUrl = event.target?.result as string;
                        if (dataUrl) {
                            insertImageIntoContent(dataUrl);
                        }
                    };
                    reader.readAsDataURL(file);
                }
                return;
            }
        }

        // Linkify pasted plain-text URLs so they stay clickable
        const plainText = e.clipboardData.getData('text/plain');
        if (plainText && /https?:\/\/[^\s<>"'`]+/i.test(plainText)) {
            e.preventDefault();
            const escaped = plainText
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');
            const htmlWithLinks = escaped
                .replace(/(https?:\/\/[^\s<>"'`]+)/gi, (rawUrl) => {
                    const cleanUrl = rawUrl.replace(/[),.;!?]+$/, '');
                    const trailing = rawUrl.slice(cleanUrl.length);
                    return `<a href="${cleanUrl}" target="_blank" rel="noopener noreferrer" class="note-link">${cleanUrl}</a>${trailing}`;
                })
                .replace(/\r?\n/g, '<br>');
            document.execCommand('insertHTML', false, htmlWithLinks);
            handleContentInput();
        }
    };

    const colorProfile = COLOR_PROFILES[note.color] || COLOR_PROFILES.canary;

    const prevPropPosRef = useRef({ x: note.x, y: note.y });
    const prevPropSizeRef = useRef({ width: note.width, height: note.height });

    const isDraggingRef = useRef(isDragging);
    isDraggingRef.current = isDragging;
    const isResizingRef = useRef(isResizing);
    isResizingRef.current = isResizing;
    const loadedNoteIdRef = useRef<number | string | null>(null);

    // Sync external note spatial changes when not actively dragging/resizing
    useEffect(() => {
        if (note.x !== prevPropPosRef.current.x || note.y !== prevPropPosRef.current.y) {
            prevPropPosRef.current = { x: note.x, y: note.y };
            if (!isDraggingRef.current) {
                setLocalPos({ x: note.x, y: note.y });
                currentPosRef.current = { x: note.x, y: note.y };
            }
        }
    }, [note.x, note.y]);

    useEffect(() => {
        if (note.width !== prevPropSizeRef.current.width || note.height !== prevPropSizeRef.current.height) {
            prevPropSizeRef.current = { width: note.width, height: note.height };
            if (!isResizingRef.current) {
                setLocalSize({ width: note.width, height: note.height });
                currentSizeRef.current = { width: note.width, height: note.height };
            }
        }
    }, [note.width, note.height]);

    // Initial load of contenteditable HTML. We strictly prevent React state from flowing backwards into 
    // the DOM after initialization because native contenteditables autonomously manage their own state and caret.
    useEffect(() => {
        if (editableRef.current && note.richTextHtml !== undefined) {
            if (loadedNoteIdRef.current !== note.id) {
                editableRef.current.innerHTML = note.richTextHtml;

                // MIGRATION: Convert legacy DOM <input> checkboxes to the new DOM format on initialization!
                const legacyInputs = editableRef.current.querySelectorAll('ul.checklist-list li input[type="checkbox"]');
                let didMigrate = false;
                legacyInputs.forEach(input => {
                    const li = input.closest('li');
                    if (li) {
                        if (input.hasAttribute('checked') || (input as HTMLInputElement).checked) {
                            li.classList.add('checked');
                        }
                        input.remove();
                        didMigrate = true;
                    }
                });

                loadedNoteIdRef.current = note.id ?? null;

                if (didMigrate) {
                    // Instantly sync the clean structural logic back natively!
                    const richHtml = editableRef.current.innerHTML;
                    const plainText = editableRef.current.innerText;
                    onUpdateText(note.id!, { text: plainText, richTextHtml: richHtml });
                }
            } else if (
                document.activeElement !== editableRef.current &&
                editableRef.current.innerHTML !== note.richTextHtml
            ) {
                // Keep DOM in sync on external updates (Undo/Redo, unfold, or cross-tab sync)
                editableRef.current.innerHTML = note.richTextHtml;
            }
        }
    }, [note.id, note.richTextHtml, note.isCollapsed]);

    // DRAG LOGIC (Header bar)
    const longPressTimeoutRef = useRef<number | null>(null);
    const touchStartPosRef = useRef<{ x: number, y: number } | null>(null);

    const clearLongPress = () => {
        if (longPressTimeoutRef.current !== null) {
            clearTimeout(longPressTimeoutRef.current);
            longPressTimeoutRef.current = null;
        }
    };

    const initiateDrag = (clientX: number, clientY: number) => {
        const startX = localPos.x;
        const startY = localPos.y;
        currentPosRef.current = { x: startX, y: startY };
        setLocalPos({ x: startX, y: startY });
        setIsDragging(true);
        if (note.id !== undefined) {
            onDragMove?.(note.id, { x: startX, y: startY });
        }

        dragStartRef.current = {
            x: clientX,
            y: clientY,
            noteX: startX,
            noteY: startY,
        };
    };

    const triggerLockedFeedback = useCallback(() => {
        if (lockFeedbackTimerRef.current) clearTimeout(lockFeedbackTimerRef.current);
        setIsLockFeedback(false);
        requestAnimationFrame(() => {
            setIsLockFeedback(true);
            lockFeedbackTimerRef.current = setTimeout(() => {
                setIsLockFeedback(false);
                lockFeedbackTimerRef.current = null;
            }, 950);
        });
    }, []);

    useEffect(() => {
        return () => {
            if (lockFeedbackTimerRef.current) clearTimeout(lockFeedbackTimerRef.current);
            if (exportFeedbackTimerRef.current) clearTimeout(exportFeedbackTimerRef.current);
        };
    }, []);

    const handleDownloadNotePng = useCallback(async (e: React.MouseEvent) => {
        e.stopPropagation();
        if (isExportingPng) return;
        setIsExportingPng(true);
        try {
            // Prefer live DOM content if user is mid-edit before the 300ms save debounce settles
            const noteSnapshot: StickyNoteType = editableRef.current
                ? {
                    ...note,
                    text: editableRef.current.innerText || note.text,
                    richTextHtml: editableRef.current.innerHTML || note.richTextHtml,
                }
                : note;
            await exportNoteToPng(noteSnapshot);
            setExportSuccess(true);
            if (exportFeedbackTimerRef.current) clearTimeout(exportFeedbackTimerRef.current);
            exportFeedbackTimerRef.current = setTimeout(() => {
                setExportSuccess(false);
                exportFeedbackTimerRef.current = null;
            }, 1400);
        } catch (err) {
            console.error('Failed to export sticky note PNG:', err);
            alert('Could not download note image: ' + (err as Error).message);
        } finally {
            setIsExportingPng(false);
        }
    }, [isExportingPng, note]);

    const handleDragStart = (e: React.MouseEvent | React.TouchEvent) => {
        if (readOnly) return;
        if (note.isPinned) {
            if ('touches' in e && (e as React.TouchEvent).touches.length > 1) return;
            e.stopPropagation();
            onBringToFront(note.id!);
            triggerLockedFeedback();
            return;
        }

        const isTouch = 'touches' in e;
        if (isTouch) {
            const touchE = e as React.TouchEvent;
            if (touchE.touches.length > 1) {
                clearLongPress();
                return;
            }
            e.stopPropagation();

            const clientX = touchE.touches[0].clientX;
            const clientY = touchE.touches[0].clientY;
            touchStartPosRef.current = { x: clientX, y: clientY };

            clearLongPress();

            // Mobile users must long press to move the sticky note
            longPressTimeoutRef.current = window.setTimeout(() => {
                onBringToFront(note.id!);
                initiateDrag(clientX, clientY);
                if (navigator.vibrate) navigator.vibrate(50);
                longPressTimeoutRef.current = null;
            }, 400); // 400ms for long press
        } else {
            e.stopPropagation();
            onBringToFront(note.id!);
            const mouseE = e as React.MouseEvent;
            initiateDrag(mouseE.clientX, mouseE.clientY);
        }
    };

    const handleHeaderTouchMove = (e: React.TouchEvent) => {
        if (e.touches.length > 1) {
            clearLongPress();
            return;
        }
        if (longPressTimeoutRef.current && touchStartPosRef.current) {
            const touch = e.touches[0];
            const dx = touch.clientX - touchStartPosRef.current.x;
            const dy = touch.clientY - touchStartPosRef.current.y;
            // Cancel long press drag start if user finger drifts more than 10px
            if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
                clearLongPress();
            }
        }
    };

    const handleHeaderTouchEnd = () => {
        clearLongPress();
    };

    const rAFRef = useRef<number | null>(null);

    const handleDragMove = useCallback((e: MouseEvent | TouchEvent) => {
        if (!isDragging) return;

        const clientX = 'touches' in e ? (e as TouchEvent).touches[0].clientX : (e as MouseEvent).clientX;
        const clientY = 'touches' in e ? (e as TouchEvent).touches[0].clientY : (e as MouseEvent).clientY;

        const deltaX = (clientX - dragStartRef.current.x) / canvasScale;
        const deltaY = (clientY - dragStartRef.current.y) / canvasScale;

        const rawX = dragStartRef.current.noteX + deltaX;
        const rawY = dragStartRef.current.noteY + deltaY;
        const newX = snapGridSize > 0 ? Math.round(rawX / snapGridSize) * snapGridSize : Math.round(rawX);
        const newY = snapGridSize > 0 ? Math.round(rawY / snapGridSize) * snapGridSize : Math.round(rawY);

        currentPosRef.current = { x: newX, y: newY };

        if (rAFRef.current === null) {
            rAFRef.current = requestAnimationFrame(() => {
                rAFRef.current = null;
                setLocalPos({ x: currentPosRef.current.x, y: currentPosRef.current.y });
                if (note.id !== undefined) {
                    onDragMove?.(note.id, { x: currentPosRef.current.x, y: currentPosRef.current.y });
                }
            });
        }
    }, [isDragging, canvasScale, snapGridSize, note.id, onDragMove]);

    const handleDragEnd = useCallback(() => {
        if (!isDragging) return;
        if (rAFRef.current !== null) {
            cancelAnimationFrame(rAFRef.current);
            rAFRef.current = null;
        }
        setIsDragging(false);
        isDraggingRef.current = false;
        const finalX = currentPosRef.current.x;
        const finalY = currentPosRef.current.y;
        setLocalPos({ x: finalX, y: finalY });
        if (note.id !== undefined) {
            onDragMove?.(note.id, null);
        }
        if (finalX !== dragStartRef.current.noteX || finalY !== dragStartRef.current.noteY) {
            onUpdateSpatial(note.id!, { x: finalX, y: finalY });
        }
    }, [isDragging, note.id, onDragMove, onUpdateSpatial]);

    // RESIZE LOGIC (Bottom-right handle)
    const resizeRAFRef = useRef<number | null>(null);

    const handleResizeStart = (e: React.MouseEvent | React.TouchEvent) => {
        if (readOnly) return;
        e.stopPropagation();
        onBringToFront(note.id!);
        setIsResizing(true);
        isResizingRef.current = true;

        const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
        const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

        const startW = note.width;
        const startH = note.height;
        currentSizeRef.current = { width: startW, height: startH };
        setLocalSize({ width: startW, height: startH });

        resizeStartRef.current = {
            x: clientX,
            y: clientY,
            width: startW,
            height: startH,
        };
    };

    const handleResizeMove = useCallback((e: MouseEvent | TouchEvent) => {
        if (!isResizingRef.current || !resizeStartRef.current) return;

        const clientX = 'touches' in e ? (e as TouchEvent).touches[0].clientX : (e as MouseEvent).clientX;
        const clientY = 'touches' in e ? (e as TouchEvent).touches[0].clientY : (e as MouseEvent).clientY;

        const deltaX = (clientX - resizeStartRef.current.x) / canvasScale;
        const deltaY = (clientY - resizeStartRef.current.y) / canvasScale;

        const rawWidth = resizeStartRef.current.width + deltaX;
        const rawHeight = resizeStartRef.current.height + deltaY;
        const snappedW = snapGridSize > 0 ? Math.round(rawWidth / snapGridSize) * snapGridSize : Math.round(rawWidth);
        const snappedH = snapGridSize > 0 ? Math.round(rawHeight / snapGridSize) * snapGridSize : Math.round(rawHeight);
        const newWidth = Math.max(220, snappedW);
        const newHeight = Math.max(160, snappedH);

        currentSizeRef.current = { width: newWidth, height: newHeight };

        if (resizeRAFRef.current === null) {
            resizeRAFRef.current = requestAnimationFrame(() => {
                resizeRAFRef.current = null;
                setLocalSize({ width: currentSizeRef.current.width, height: currentSizeRef.current.height });
            });
        }
    }, [canvasScale, snapGridSize]);

    const handleResizeEnd = useCallback(() => {
        if (!isResizingRef.current) return;
        if (resizeRAFRef.current !== null) {
            cancelAnimationFrame(resizeRAFRef.current);
            resizeRAFRef.current = null;
        }
        setIsResizing(false);
        isResizingRef.current = false;

        const finalW = currentSizeRef.current.width;
        const finalH = currentSizeRef.current.height;
        setLocalSize({ width: finalW, height: finalH });
        if (finalW !== resizeStartRef.current.width || finalH !== resizeStartRef.current.height) {
            onUpdateSpatial(note.id!, { width: finalW, height: finalH });
        }
    }, [note.id, onUpdateSpatial]);

    // Stable Listener References
    const dragMoveRef = useRef((e: MouseEvent | TouchEvent) => {
        if ('touches' in e && e.cancelable) {
            e.preventDefault(); // Prevent native mobile page scroll while dragging note
        }
        handleDragMove(e);
    });
    dragMoveRef.current = (e: MouseEvent | TouchEvent) => {
        if ('touches' in e && e.cancelable) {
            e.preventDefault();
        }
        handleDragMove(e);
    };

    const dragEndRef = useRef(handleDragEnd);
    dragEndRef.current = handleDragEnd;

    const resizeMoveRef = useRef((e: MouseEvent | TouchEvent) => {
        if ('touches' in e && e.cancelable) {
            e.preventDefault();
        }
        handleResizeMove(e);
    });
    resizeMoveRef.current = (e: MouseEvent | TouchEvent) => {
        if ('touches' in e && e.cancelable) {
            e.preventDefault();
        }
        handleResizeMove(e);
    };

    const resizeEndRef = useRef(handleResizeEnd);
    resizeEndRef.current = handleResizeEnd;

    // Event Listeners for Drag
    useEffect(() => {
        if (!isDragging) return;

        const onMove = (e: MouseEvent | TouchEvent) => dragMoveRef.current(e);
        const onEnd = () => dragEndRef.current();

        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onEnd);
        window.addEventListener('touchmove', onMove, { passive: false });
        window.addEventListener('touchend', onEnd);
        window.addEventListener('touchcancel', onEnd);

        return () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onEnd);
            window.removeEventListener('touchmove', onMove);
            window.removeEventListener('touchend', onEnd);
            window.removeEventListener('touchcancel', onEnd);
        };
    }, [isDragging]);

    // Event Listeners for Resize
    useEffect(() => {
        if (!isResizing) return;

        const onMove = (e: MouseEvent | TouchEvent) => resizeMoveRef.current(e);
        const onEnd = () => resizeEndRef.current();

        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onEnd);
        window.addEventListener('touchmove', onMove, { passive: false });
        window.addEventListener('touchend', onEnd);
        window.addEventListener('touchcancel', onEnd);

        return () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onEnd);
            window.removeEventListener('touchmove', onMove);
            window.removeEventListener('touchend', onEnd);
            window.removeEventListener('touchcancel', onEnd);
        };
    }, [isResizing]);

    // Virtual Checkbox Click Interceptor & Link Click Handler
    const handleEditableClick = (e: React.MouseEvent<HTMLDivElement>) => {
        const target = e.target as HTMLElement;
        const anchor = target.closest('a') as HTMLAnchorElement | null;
        if (anchor && anchor.href && (readOnly || e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            e.stopPropagation();
            window.open(anchor.href, '_blank', 'noopener,noreferrer');
            return;
        }

        if (readOnly) return;

        // Media Delete Button Intercept
        const deleteBtn = target.closest('.delete-media-btn');
        if (deleteBtn) {
            e.preventDefault();
            e.stopPropagation();
            const mediaWrapper = target.closest('.media-wrapper');
            if (mediaWrapper) {
                mediaWrapper.remove();
                handleContentInput();
            }
            return;
        }

        const li = target.nodeName === 'LI' ? target as HTMLLIElement : target.closest('li') as HTMLLIElement | null;

        if (li && li.parentElement?.classList.contains('checklist-list')) {
            const rect = li.getBoundingClientRect();
            // Natively, bounding rects map to literal screen space. By dividing against the 
            // overall structural Canvas Scale, we normalize it safely into universal DOM Pixel Logic bounds!
            const clickX = (e.clientX - rect.left) / canvasScale;
            const clickY = (e.clientY - rect.top) / canvasScale;

            // Check if user exactly interacted with the 26x26 absolute pseudo-box hit-zone limit:
            if (clickX >= 0 && clickX <= 26 && clickY >= 0 && clickY <= 26) {
                if (li.classList.contains('checked')) {
                    li.classList.remove('checked');
                } else {
                    li.classList.add('checked');
                }
                e.preventDefault();
                e.stopPropagation();
                handleContentInput();
            }
        }
    };

    const handleEditableKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'x') {
            e.preventDefault();
            formatText('strikeThrough');
            return;
        }
        if (e.key === 'Enter') {
            const activeUl = getActiveUL();
            if (activeUl && activeUl.classList.contains('checklist-list')) {
                // When pressing Enter inside a checklist, the browser autonomously creates a new <li> 
                // and clones the parent's classes. If the parent <li> was '.checked', the new one will be too.
                // We let the browser do its standard DOM manipulation first, then instantly wipe the copied state.
                setTimeout(() => {
                    const sel = window.getSelection();
                    if (!sel || sel.rangeCount === 0) return;

                    let node: Node | null = sel.focusNode;
                    if (!node) return;

                    const el = node.nodeType === 3 ? node.parentElement : (node as HTMLElement);
                    const li = el?.closest('li');

                    if (li && li.classList.contains('checked')) {
                        // Crucially, it's a new bullet natively born checked. We fix it natively:
                        li.classList.remove('checked');
                        handleContentInput();
                    }
                }, 0);
            }
        }
    };

    // CONTENT EDITABLE CHANGE HANDLER
    const handleContentInput = () => {
        if (editableRef.current) {
            const richHtml = editableRef.current.innerHTML;
            const plainText = editableRef.current.innerText;
            onUpdateText(note.id!, { text: plainText, richTextHtml: richHtml });
        }
    };

    // Helper to securely map nested contenteditable Node trees
    const getActiveUL = (): HTMLUListElement | null => {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return null;

        let node: Node | null = sel.focusNode;
        if (!node || !editableRef.current?.contains(node)) return null;

        // Resolve raw block mappings occasionally thrown by Chrome empty line handling
        if (node === editableRef.current) {
            node = editableRef.current.childNodes[sel.focusOffset] || editableRef.current.childNodes[Math.max(0, sel.focusOffset - 1)] || null;
        }
        if (!node) return null;

        const elem = node.nodeType === 3 ? node.parentElement : (node as HTMLElement);
        return elem?.closest('ul') || null;
    };

    // Rich Text ExecCommands
    const formatText = (command: string, value: string | undefined = undefined) => {
        if (command === 'insertUnorderedList' || command === 'insertOrderedList') {
            const activeUl = getActiveUL();
            if (activeUl && activeUl.classList.contains('checklist-list')) {
                activeUl.classList.remove('checklist-list');
                activeUl.querySelectorAll('li.checked').forEach(li => li.classList.remove('checked'));
            }
        }

        document.execCommand(command, false, value);
        syncFormattingState();
        handleContentInput();
    };

    const insertChecklist = () => {
        const activeUl = getActiveUL();
        const wasInChecklist = activeUl?.classList.contains('checklist-list') ?? false;

        formatText('insertUnorderedList');

        if (!wasInChecklist) {
            // Find newly minted UL object mapped by the browser text engine
            const newUl = getActiveUL();
            if (newUl) {
                newUl.classList.add('checklist-list');
                handleContentInput();
            }
        }
    };

    const applyHighlight = (color: string) => {
        // Remove formatting relies on removing the background color if transparent is requested
        if (color === 'transparent') {
            document.execCommand('backColor', false, 'transparent');
            document.execCommand('hiliteColor', false, 'transparent');
        } else {
            // hiliteColor is standard for text highlight, however firefox uses backColor.
            if (!document.execCommand('hiliteColor', false, color)) {
                document.execCommand('backColor', false, color);
            }
        }
        handleContentInput();
    };

    // Color Switcher
    const selectColor = (colorId: ColorPaletteId) => {
        onUpdateImmediate(note.id!, { color: colorId });
        setShowMoreMenu(false);
    };

    // Save Reminder Alarm
    const handleSaveAlarm = () => {
        onUpdateImmediate(note.id!, {
            reminderTime: alarmTimeInput || null,
            isReminderTriggered: false
        });
        setShowAlarmPicker(false);
    };

    const handleClearAlarm = () => {
        setAlarmTimeInput('');
        onUpdateImmediate(note.id!, {
            reminderTime: null,
            isReminderTriggered: false
        });
        setShowAlarmPicker(false);
    };

    const alarmTimestamp = note.reminderTime ? new Date(note.reminderTime).getTime() : NaN;
    const hasValidAlarm = !Number.isNaN(alarmTimestamp);
    const isAlarmDue = hasValidAlarm && alarmTimestamp <= Date.now();

    const detectedUrls = useMemo(() => {
        if (!note.text) return [];
        const matches = note.text.match(/https?:\/\/[^\s<>"'`]+/gi) || [];
        const cleaned = matches
            .map((raw) => raw.replace(/[),.;!?]+$/, ''))
            .filter((candidate) => {
                try {
                    const parsed = new URL(candidate);
                    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
                } catch {
                    return false;
                }
            });
        return Array.from(new Set(cleaned)).slice(0, 3);
    }, [note.text]);

    const currentX = localPos.x;
    const currentY = localPos.y;
    const currentW = isResizing ? localSize.width : note.width;
    const currentH = isResizing ? localSize.height : note.height;

    return (
        <div
            ref={noteRef}
            data-sticky-note="true"
            onClick={() => {
                onBringToFront(note.id!);
                setIsFocused(true);
            }}
            onMouseDown={(e) => {
                e.stopPropagation();
                setIsFocused(true);
            }}
            onTouchStart={(e) => {
                if (e.touches.length > 1) {
                    clearLongPress();
                    return;
                }
                e.stopPropagation();
                setIsFocused(true);
            }}
            className={`absolute top-0 left-0 group postit-curl select-none transition-all duration-200 ease-out ${isDragging || isResizing ? '' : 'hover:scale-[1.025] hover:-translate-y-1'
                } ${isSelected ? 'ring-4 ring-indigo-500/90 ring-offset-2 ring-offset-slate-900/60 shadow-2xl shadow-indigo-500/40 z-40 scale-[1.01]' : ''
                } ${isFocused ? 'z-50' : ''}`}
            style={{
                transform: `translate(${Math.round(currentX)}px, ${Math.round(currentY)}px) rotate(${note.rotation}deg)`,
                width: `${currentW}px`,
                height: note.isCollapsed ? 'auto' : `${currentH}px`,
                zIndex: note.zIndex,
                backgroundColor: colorProfile.bgHex,
                color: colorProfile.textHex,
                borderColor: isSelected ? '#6366f1' : 'transparent',
                borderWidth: isSelected ? '2px' : '0px',
                borderRadius: '6px',
                transformStyle: 'flat',
                willChange: isDragging ? 'transform' : isResizing ? 'width, height' : 'auto',
                transition: isDragging || isResizing ? 'none' : 'box-shadow 0.2s ease-in-out, transform 0.2s ease-out',
                boxShadow: isDragging
                    ? '16px 22px 36px rgba(0,0,0,0.32), -4px 10px 16px rgba(0,0,0,0.18)'
                    : isSelected
                        ? '0 20px 30px rgba(0,0,0,0.25), 0 8px 12px rgba(0,0,0,0.15)'
                        : '5px 5px 15px rgba(0,0,0,0.15), -1px 3px 5px rgba(0,0,0,0.1)',
            }}
        >
            {/* Floating ✕ Delete Badge Pop-up on Hover */}
            {!readOnly && !note.isPinned && (
                <button
                    onMouseDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    onClick={(e) => {
                        e.stopPropagation();
                        if (note.id !== undefined) onDelete(note.id);
                    }}
                    title="Delete Note"
                    className={`absolute -top-2.5 -right-2.5 w-6 h-6 rounded-full bg-slate-900 text-white border-2 border-white flex items-center justify-center hover:bg-red-600 transition-all duration-150 shadow-lg hover:scale-110 cursor-pointer z-50 text-[11px] font-bold ${isFocused ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto'
                        }`}
                >
                    ✕
                </button>
            )}

            {/* Floating Audio Menu Popover Overlay (Outside overflow-hidden wrapper) */}
            {showAudioMenu && (
                <div
                    ref={audioMenuRef}
                    onClick={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    style={{
                        transform: `rotate(${-note.rotation}deg)`,
                    }}
                    className="absolute bottom-16 left-1/2 -translate-x-1/2 z-[60] bg-slate-900 border border-slate-700/80 rounded-lg p-1.5 shadow-xl transition-all duration-200 pointer-events-auto select-none w-max"
                >
                    <button
                        onClick={(e) => { e.preventDefault(); audioInputRef.current?.click(); setShowAudioMenu(false); }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-white hover:bg-slate-800 rounded font-medium transition-colors"
                    >
                        <Upload className="w-3.5 h-3.5 text-blue-400" /> Upload Local Audio
                    </button>
                    <div className="w-full h-px bg-slate-800 my-1"></div>
                    <button
                        onClick={(e) => { e.preventDefault(); setShowAudioMenu(false); toggleRecording(); }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-white hover:bg-slate-800 rounded font-medium transition-colors"
                    >
                        <Mic className="w-3.5 h-3.5 text-rose-400" /> Record Microphone
                    </button>
                </div>
            )}

            {/* Floating Reminder Alarm Popover Overlay (Outside overflow-hidden wrapper) */}
            {showAlarmPicker && (
                <div
                    ref={alarmPickerRef}
                    onClick={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    style={{
                        transform: `rotate(${-note.rotation}deg)`,
                    }}
                    className="absolute top-11 right-2 z-[60] bg-slate-950 text-slate-100 p-4 rounded-2xl shadow-2xl border-2 border-slate-700/90 w-72 pointer-events-auto select-none font-sans subpixel-antialiased"
                >
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                            <Clock className="w-4 h-4 text-amber-400" /> Set Task Alarm
                        </span>
                        <button
                            onClick={() => setShowAlarmPicker(false)}
                            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>

                    {/* Quick Presets for 1-Click Alarm Setting */}
                    <div className="grid grid-cols-3 gap-1 mb-2.5">
                        <button
                            onClick={() => {
                                const d = new Date(Date.now() + 30 * 60000);
                                const formatted = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
                                setAlarmTimeInput(formatted);
                            }}
                            className="text-[10px] bg-slate-800 hover:bg-slate-700 text-slate-300 py-1 px-1.5 rounded-md border border-slate-700 text-center font-medium transition-colors"
                        >
                            +30 Mins
                        </button>
                        <button
                            onClick={() => {
                                const d = new Date(Date.now() + 60 * 60000);
                                const formatted = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
                                setAlarmTimeInput(formatted);
                            }}
                            className="text-[10px] bg-slate-800 hover:bg-slate-700 text-slate-300 py-1 px-1.5 rounded-md border border-slate-700 text-center font-medium transition-colors"
                        >
                            +1 Hour
                        </button>
                        <button
                            onClick={() => {
                                const d = new Date();
                                d.setDate(d.getDate() + 1);
                                d.setHours(9, 0, 0, 0);
                                const formatted = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
                                setAlarmTimeInput(formatted);
                            }}
                            className="text-[10px] bg-slate-800 hover:bg-slate-700 text-slate-300 py-1 px-1.5 rounded-md border border-slate-700 text-center font-medium transition-colors"
                        >
                            Tomorrow 9 AM
                        </button>
                    </div>

                    <input
                        type="datetime-local"
                        value={alarmTimeInput}
                        onChange={(e) => setAlarmTimeInput(e.target.value)}
                        className="w-full bg-slate-800 text-slate-100 text-xs p-2 rounded-lg border border-slate-600 mb-3 outline-none focus:border-amber-400 font-mono"
                    />

                    <div className="flex items-center justify-between gap-2">
                        <button
                            onClick={handleClearAlarm}
                            className="px-3 py-1.5 text-xs bg-slate-800 hover:bg-rose-950 hover:text-rose-300 text-slate-300 rounded-lg border border-slate-700 font-medium transition-colors"
                        >
                            Clear
                        </button>
                        <button
                            onClick={handleSaveAlarm}
                            className="px-4 py-1.5 text-xs bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg shadow-md transition-all active:scale-95 flex items-center gap-1"
                        >
                            <Check className="w-3.5 h-3.5 stroke-[3]" /> Set Alarm
                        </button>
                    </div>
                </div>
            )}

            {/* Floating More Options Popover (Outside overflow-hidden wrapper so collapsed/short notes never clip it) */}
            {showMoreMenu && !readOnly && (
                <div
                    ref={moreMenuRef}
                    onClick={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    style={{
                        transform: `rotate(${-note.rotation}deg)`,
                    }}
                    className="absolute top-10 right-2 z-[60] bg-slate-900/95 backdrop-blur-xl text-slate-100 p-2 rounded-2xl shadow-2xl border border-slate-700/90 w-52 pointer-events-auto select-none font-sans"
                >
                    {/* Inline Color Swatches */}
                    <div className="px-1.5 pt-0.5 pb-2 border-b border-slate-800 mb-1.5">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                            <Palette className="w-3 h-3" /> Color
                        </div>
                        <div className="flex items-center justify-between gap-1">
                            {COLOR_LIST.map((profile) => (
                                <button
                                    key={profile.id}
                                    type="button"
                                    onClick={() => selectColor(profile.id)}
                                    title={profile.name}
                                    aria-label={`Change color to ${profile.name}`}
                                    style={{ backgroundColor: profile.headerHex }}
                                    className={`w-6 h-6 rounded-full transition-all flex items-center justify-center cursor-pointer shadow-sm ${note.color === profile.id
                                        ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900 scale-110'
                                        : 'opacity-85 hover:opacity-100 hover:scale-110'
                                        }`}
                                >
                                    {note.color === profile.id && (
                                        <Check className="w-3 h-3 text-slate-950 stroke-[3]" />
                                    )}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex flex-col gap-0.5 text-xs">
                        <button
                            type="button"
                            onClick={() => {
                                setShowMoreMenu(false);
                                setShowAlarmPicker(true);
                                setShowAudioMenu(false);
                            }}
                            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-slate-200 hover:text-white transition-colors cursor-pointer"
                        >
                            <span className="flex items-center gap-2">
                                <Bell className={`w-3.5 h-3.5 ${note.reminderTime ? 'text-amber-400' : 'text-slate-400'}`} />
                                {hasValidAlarm ? 'Edit Reminder' : 'Set Reminder'}
                            </span>
                            {hasValidAlarm && (
                                <span className="text-[10px] font-mono text-amber-300">
                                    {new Date(alarmTimestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                            )}
                        </button>

                        {onDuplicate && (
                            <button
                                type="button"
                                onClick={() => {
                                    setShowMoreMenu(false);
                                    onDuplicate(note.id!);
                                }}
                                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-slate-200 hover:text-white transition-colors cursor-pointer"
                            >
                                <span className="flex items-center gap-2">
                                    <Copy className="w-3.5 h-3.5 text-slate-400" />
                                    Duplicate
                                </span>
                                <span className="text-[10px] font-mono text-slate-500">Ctrl+D</span>
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={handleDownloadNotePng}
                            disabled={isExportingPng}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-slate-200 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                        >
                            {exportSuccess ? (
                                <>
                                    <Check className="w-3.5 h-3.5 text-emerald-400 stroke-[2.6]" />
                                    <span className="text-emerald-300 font-semibold">Downloaded!</span>
                                </>
                            ) : (
                                <>
                                    <Download className="w-3.5 h-3.5 text-sky-400" />
                                    <span>Download as PNG</span>
                                </>
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                setShowMoreMenu(false);
                                onUpdateImmediate(note.id!, { isCollapsed: !note.isCollapsed });
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-slate-200 hover:text-white transition-colors cursor-pointer"
                        >
                            {note.isCollapsed ? (
                                <>
                                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                                    <span>Expand Note</span>
                                </>
                            ) : (
                                <>
                                    <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                                    <span>Fold Note</span>
                                </>
                            )}
                        </button>

                        {!note.isPinned && (
                            <>
                                <div className="h-px bg-slate-800 my-1" />
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowMoreMenu(false);
                                        if (note.id !== undefined) onDelete(note.id);
                                    }}
                                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-rose-950/80 text-rose-300 hover:text-rose-200 transition-colors cursor-pointer"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Delete Note</span>
                                </button>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* Inner Content Wrapper (Clips content inside note boundaries) */}
            <div className={`w-full h-full rounded-[5px] flex flex-col overflow-hidden relative ${isLockFeedback ? 'animate-locked-nudge' : ''}`}>

                {/* Top Header Drag Bar */}
                <div
                    onMouseDown={handleDragStart}
                    onTouchStart={handleDragStart}
                    onTouchMove={handleHeaderTouchMove}
                    onTouchEnd={handleHeaderTouchEnd}
                    onTouchCancel={handleHeaderTouchEnd}
                    style={{ backgroundColor: colorProfile.headerHex }}
                    className={`h-9 px-2.5 rounded-t-[5px] flex items-center justify-between gap-1.5 border-b border-black/10 shrink-0 ${readOnly ? 'cursor-default' : note.isPinned ? 'cursor-not-allowed' : 'cursor-move'}`}
                >
                    <div className="flex items-center gap-1.5 opacity-100 min-w-0 flex-1">
                        {note.isPinned ? (
                            <span
                                title="Locked in place — click Pin to unlock"
                                aria-label="Pinned note (dragging locked)"
                                className={`inline-flex items-center justify-center w-5 h-5 rounded-md border shrink-0 self-center transition-all duration-200 ${isLockFeedback
                                    ? 'bg-slate-900 text-amber-300 border-amber-300 ring-2 ring-amber-300/90 shadow-[0_0_12px_rgba(251,191,36,0.9)] scale-110'
                                    : 'bg-black/15 border-black/15 shadow-inner text-slate-900'
                                    }`}
                            >
                                <svg
                                    viewBox="0 0 24 24"
                                    className="w-3.5 h-3.5"
                                    aria-hidden="true"
                                >
                                    <path
                                        d="M7.5 10V7.5a4.5 4.5 0 0 1 9 0V10"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2.6"
                                        strokeLinecap="round"
                                    />
                                    <path
                                        fill="currentColor"
                                        fillRule="evenodd"
                                        clipRule="evenodd"
                                        d="M6.5 10h11A2.5 2.5 0 0 1 20 12.5v6a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18.5v-6A2.5 2.5 0 0 1 6.5 10zm5.5 3.3a1.6 1.6 0 0 0-.8 2.98v1.47a.8.8 0 0 0 1.6 0v-1.47A1.6 1.6 0 0 0 12 13.3z"
                                    />
                                </svg>
                            </span>
                        ) : (
                            <GripHorizontal className="w-4 h-4 text-black/75 stroke-[2.2] shrink-0 self-center" />
                        )}
                        {isEditingTitle && !readOnly ? (
                            <input
                                type="text"
                                value={titleInput}
                                placeholder="POST-IT"
                                onChange={(e) => setTitleInput(e.target.value)}
                                onFocus={(e) => e.currentTarget.select()}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleSaveTitle();
                                    }
                                    if (e.key === 'Escape') {
                                        setTitleInput(note.title || '');
                                        setIsEditingTitle(false);
                                    }
                                }}
                                onBlur={handleSaveTitle}
                                autoFocus
                                onMouseDown={(e) => e.stopPropagation()}
                                onClick={(e) => e.stopPropagation()}
                                className="bg-white/90 border border-black/40 rounded px-1.5 py-0.5 text-xs font-black uppercase tracking-wider text-black placeholder:text-black/40 outline-none w-full min-w-0 shadow-inner leading-tight"
                            />
                        ) : (
                            <span
                                onClick={(e) => {
                                    if (readOnly) return;
                                    e.stopPropagation();
                                    startEditingTitle();
                                }}
                                onDoubleClick={(e) => {
                                    if (readOnly) return;
                                    e.stopPropagation();
                                    startEditingTitle();
                                }}
                                title={readOnly ? (note.title || 'POST-IT') : `${note.title || 'POST-IT'} — click to edit title`}
                                className={`text-xs font-bold uppercase tracking-wider text-slate-900 px-1 py-0.5 rounded transition-colors border border-transparent flex items-center gap-1 min-w-0 max-w-full leading-tight group/title ${readOnly ? '' : 'hover:bg-black/10 cursor-pointer hover:border-black/20'}`}
                            >
                                <span className="truncate">{note.title || 'POST-IT'}</span>
                            </span>
                        )}
                    </div>

                    {/* Action Controls */}
                    <div className="flex items-center gap-0.5 shrink-0">
                        {/* Download Note as PNG Button (also available in read-only shared view) */}
                        {readOnly && (
                            <button
                                type="button"
                                onMouseDown={(e) => e.stopPropagation()}
                                onClick={handleDownloadNotePng}
                                disabled={isExportingPng}
                                title={exportSuccess ? 'Image downloaded!' : 'Download Note as PNG'}
                                aria-label="Download Note as PNG"
                                className="p-1 rounded text-black/80 hover:text-black hover:bg-black/10 transition-colors cursor-pointer disabled:opacity-50"
                            >
                                {exportSuccess ? (
                                    <Check className="w-3.5 h-3.5 stroke-[2.6] text-emerald-900" />
                                ) : (
                                    <Download className="w-3.5 h-3.5 stroke-[2.2]" />
                                )}
                            </button>
                        )}
                    {!readOnly && (
                        <>
                        {/* Active Alarm Indicator Button (only shown when a reminder is set) */}
                        {hasValidAlarm && (
                            <button
                                ref={alarmBtnRef}
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onBringToFront(note.id!);
                                    setShowAlarmPicker(!showAlarmPicker);
                                    setShowMoreMenu(false);
                                    setShowAudioMenu(false);
                                }}
                                title={`Reminder: ${new Date(alarmTimestamp).toLocaleString()}`}
                                aria-label="Edit reminder alarm"
                                className="p-1 rounded hover:bg-black/10 transition-colors relative text-slate-900 cursor-pointer"
                            >
                                <Bell className="w-3.5 h-3.5 stroke-[2.4]" />
                                <span className={`absolute top-0 right-0 w-2 h-2 rounded-full ring-1 ring-white ${isAlarmDue ? 'bg-red-600 animate-ping' : 'bg-amber-500'}`} />
                            </button>
                        )}

                        {/* More Options Overflow Menu Button */}
                        <button
                            ref={moreBtnRef}
                            type="button"
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                                e.stopPropagation();
                                onBringToFront(note.id!);
                                setShowMoreMenu((prev) => !prev);
                                setShowAlarmPicker(false);
                                setShowAudioMenu(false);
                            }}
                            title="More actions (Color, Reminder, Duplicate, Download PNG, Fold)"
                            aria-label="More note actions"
                            aria-expanded={showMoreMenu}
                            className={`p-1 rounded transition-colors cursor-pointer ${showMoreMenu ? 'bg-black/15 text-slate-950' : 'text-slate-900/80 hover:text-slate-950 hover:bg-black/10'}`}
                        >
                            <MoreHorizontal className="w-4 h-4 stroke-[2.4]" />
                        </button>

                        {/* Pin Button */}
                        <div className="relative">
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    const nextPinned = !note.isPinned;
                                    if (lockFeedbackTimerRef.current) clearTimeout(lockFeedbackTimerRef.current);
                                    setIsLockFeedback(false);
                                    if (!nextPinned && note.title === 'PINNED') {
                                        setTitleInput('POST-IT');
                                        onUpdateImmediate(note.id!, { isPinned: false, title: 'POST-IT' });
                                    } else {
                                        onUpdateImmediate(note.id!, { isPinned: nextPinned });
                                    }
                                }}
                                title={note.isPinned ? "Unpin Note" : "Pin Note"}
                                className={`p-1 rounded transition-all duration-200 ${isLockFeedback && note.isPinned
                                    ? 'bg-slate-900 text-amber-300 ring-2 ring-amber-300/90 shadow-[0_0_14px_rgba(251,191,36,0.95)] scale-110'
                                    : note.isPinned
                                        ? 'text-black fill-black/20 bg-black/15 shadow-inner'
                                        : 'text-black/80 hover:text-black hover:bg-black/10'
                                    }`}
                            >
                                <Pin className={`w-3.5 h-3.5 stroke-[2.2] ${note.isPinned ? 'rotate-45' : ''}`} />
                            </button>
                            {isLockFeedback && note.isPinned && (
                                <div className="absolute top-full right-0 mt-1.5 px-2 py-0.5 rounded-md bg-slate-900/95 text-amber-300 border border-amber-400/50 text-[10px] font-bold whitespace-nowrap shadow-xl pointer-events-none z-50 animate-fade-in">
                                    Locked — unpin to move
                                </div>
                            )}
                        </div>
                        </>
                    )}
                    </div>
                </div>

                {/* Floating Delete Confirmation Popover */}
                {showDeleteConfirm && (
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute top-10 right-2 z-50 bg-slate-900 text-slate-100 p-3 rounded-lg shadow-xl border border-slate-700 w-52 animate-fade-in text-xs"
                    >
                        <p className="font-semibold text-slate-200 mb-2">Delete this sticky note?</p>
                        <div className="flex items-center justify-end gap-2">
                            <button
                                onClick={() => setShowDeleteConfirm(false)}
                                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded border border-slate-600 transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={() => {
                                    if (note.id !== undefined) {
                                        onDelete(note.id);
                                    }
                                    setShowDeleteConfirm(false);
                                }}
                                className="px-3 py-1 bg-red-600 hover:bg-red-500 text-white font-bold rounded shadow transition-colors"
                            >
                                Delete
                            </button>
                        </div>
                    </div>
                )}

                {/* Content Editable Body Area (Keep mounted via CSS hidden so folding never loses DOM content) */}
                <div className={note.isCollapsed ? 'hidden' : 'p-3 flex-1 min-h-0 overflow-y-auto custom-scrollbar flex flex-col'}>
                    <div
                        ref={editableRef}
                        contentEditable={!readOnly}
                        suppressContentEditableWarning
                        onKeyDown={readOnly ? undefined : handleEditableKeyDown}
                        onInput={readOnly ? undefined : handleContentInput}
                        onPaste={readOnly ? undefined : handlePaste}
                        onClick={handleEditableClick}
                        data-placeholder={readOnly ? '' : "Write your note here..."}
                        className="note-content-editable flex-1 text-sm leading-relaxed outline-none min-h-full select-text"
                    />
                </div>

                {/* Clickable Links & Alarm Indicator Strip */}
                {!note.isCollapsed && (detectedUrls.length > 0 || hasValidAlarm) && (
                    <div
                        onMouseDown={(e) => e.stopPropagation()}
                        className="px-2.5 pb-1.5 flex flex-wrap items-center gap-1"
                    >
                        {hasValidAlarm && (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onBringToFront(note.id!);
                                    setShowAlarmPicker(true);
                                    setShowMoreMenu(false);
                                    setShowAudioMenu(false);
                                }}
                                title="Edit or clear reminder alarm"
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold border transition-colors cursor-pointer ${isAlarmDue
                                    ? 'bg-rose-500/20 text-rose-900 border-rose-500/40'
                                    : 'bg-black/10 hover:bg-black/20 text-slate-900 border-black/10'
                                    }`}
                            >
                                <Clock className="w-2.5 h-2.5 shrink-0 text-rose-800" />
                                <span>{new Date(alarmTimestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            </button>
                        )}
                        {detectedUrls.map((url) => {
                            let label = url;
                            try {
                                label = new URL(url).hostname.replace(/^www\./, '');
                            } catch {
                                // Keep raw URL
                            }
                            return (
                                <a
                                    key={url}
                                    href={url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    title={`Open ${url}`}
                                    className="inline-flex items-center gap-1 max-w-[160px] px-2 py-0.5 rounded-full bg-black/10 hover:bg-black/20 text-[10px] font-semibold text-slate-900 border border-black/10 transition-colors"
                                >
                                    <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                    <span className="truncate">{label}</span>
                                </a>
                            );
                        })}
                    </div>
                )}

                {/* Rich Text Formatting Mini-Toolbar - Moved to bottom on mobile to avoid native OS text selection overlap */}
                {!readOnly && !note.isCollapsed && (
                <div
                    onMouseDown={(e) => e.preventDefault()}
                    className={`overflow-hidden transition-all duration-200 ease-out bg-black/10 text-black text-xs font-semibold ${isFocused ? 'max-h-24 opacity-100' : 'max-h-0 opacity-0 group-hover:max-h-24 group-hover:opacity-100 focus-within:max-h-24 focus-within:opacity-100'
                        }`}>
                    <div className="pl-1.5 pr-4 py-1 flex flex-wrap items-center gap-0.5 border-t border-black/15">
                        <button
                            type="button"
                            onClick={() => formatText('bold')}
                            title="Bold (Ctrl+B)"
                            aria-label="Bold"
                            aria-pressed={isBold}
                            className={`p-1 rounded font-bold transition-colors ${isBold ? 'bg-black/20 text-black shadow-inner shadow-black/10' : 'hover:bg-black/15 text-black/80 hover:text-black'}`}
                        >
                            <Bold className="w-3.5 h-3.5 stroke-[2.5]" />
                        </button>
                        <button
                            type="button"
                            onClick={() => formatText('italic')}
                            title="Italic (Ctrl+I)"
                            aria-label="Italic"
                            aria-pressed={isItalic}
                            className={`p-1 rounded italic transition-colors ${isItalic ? 'bg-black/20 text-black shadow-inner shadow-black/10' : 'hover:bg-black/15 text-black/80 hover:text-black'}`}
                        >
                            <Italic className="w-3.5 h-3.5 stroke-[2.5]" />
                        </button>
                        <button
                            type="button"
                            onClick={() => formatText('underline')}
                            title="Underline (Ctrl+U)"
                            aria-label="Underline"
                            aria-pressed={isUnderline}
                            className={`p-1 rounded underline transition-colors ${isUnderline ? 'bg-black/20 text-black shadow-inner shadow-black/10' : 'hover:bg-black/15 text-black/80 hover:text-black'}`}
                        >
                            <Underline className="w-3.5 h-3.5 stroke-[2.5]" />
                        </button>
                        <button
                            type="button"
                            onClick={() => formatText('strikeThrough')}
                            title="Strikethrough (Ctrl+Shift+X)"
                            aria-label="Strikethrough"
                            aria-pressed={isStrikethrough}
                            className={`p-1 rounded line-through transition-colors ${isStrikethrough ? 'bg-black/20 text-black shadow-inner shadow-black/10' : 'hover:bg-black/15 text-black/80 hover:text-black'}`}
                        >
                            <Strikethrough className="w-3.5 h-3.5 stroke-[2.5]" />
                        </button>
                        <div className="w-[1px] h-3 bg-black/30 mx-0.5" />
                        <button
                            type="button"
                            onClick={() => formatText('insertUnorderedList')}
                            title="Bullet List"
                            aria-label="Bullet List"
                            className="p-1 rounded hover:bg-black/15 text-black"
                        >
                            <List className="w-3.5 h-3.5 stroke-[2.2]" />
                        </button>
                        <button
                            type="button"
                            onClick={() => formatText('insertOrderedList')}
                            title="Numbered List"
                            aria-label="Numbered List"
                            className="p-1 rounded hover:bg-black/15 text-black"
                        >
                            <ListOrdered className="w-3.5 h-3.5 stroke-[2.2]" />
                        </button>
                        <button
                            type="button"
                            onClick={insertChecklist}
                            title="Circle Tick Checklist"
                            aria-label="Checklist"
                            className="p-1 rounded hover:bg-black/15 text-black"
                        >
                            <CheckSquare className="w-3.5 h-3.5 stroke-[2.2]" />
                        </button>
                        <div className="w-[1px] h-3 bg-black/30 mx-0.5" />
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            title="Insert File or Image"
                            aria-label="Insert Image"
                            className="p-1 rounded hover:bg-black/15 flex items-center justify-center text-black"
                        >
                            <ImageIcon className="w-3.5 h-3.5 stroke-[2.2]" />
                        </button>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleFileUpload}
                            className="hidden"
                        />
                        <input
                            ref={audioInputRef}
                            type="file"
                            accept="audio/*"
                            onChange={handleFileUpload}
                            className="hidden"
                        />
                        <button
                            ref={audioBtnRef}
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                onBringToFront(note.id!);
                                if (isRecording) {
                                    toggleRecording();
                                } else {
                                    setShowAudioMenu(!showAudioMenu);
                                    setShowMoreMenu(false);
                                    setShowAlarmPicker(false);
                                }
                            }}
                            title={isRecording ? "Stop Recording" : "Voice Options"}
                            aria-label={isRecording ? "Stop Recording" : "Voice Options"}
                            className={`p-1 rounded flex items-center justify-center transition-colors ${isRecording ? 'text-rose-600 bg-rose-100/50 hover:bg-rose-100 animate-pulse outline-none ring-2 ring-rose-500/50' : 'hover:bg-black/15 text-black'}`}
                        >
                            <Mic className="w-3.5 h-3.5 stroke-[2.2]" />
                        </button>
                        <div className="w-[1px] h-3 bg-black/30 mx-0.5" />
                        <div ref={highlighterRef} className={`flex items-center h-[26px] outline-none rounded-full transition-colors ${showHighlighter ? 'bg-black/15' : 'hover:bg-black/10'}`}>
                            <button
                                type="button"
                                onClick={(e) => { e.preventDefault(); setShowHighlighter(!showHighlighter); }}
                                className="p-1 px-1.5 text-black flex items-center justify-center shrink-0 w-[26px]"
                                title="Highlight Text"
                                aria-label="Toggle Highlighter"
                            >
                                <Highlighter className="w-3.5 h-3.5 stroke-[2.2]" />
                            </button>
                            <div className={`flex items-center justify-start overflow-hidden h-full transition-all duration-300 ease-out shrink-0 ${showHighlighter ? 'w-[90px] opacity-100' : 'w-0 opacity-0'}`}>
                                <div className="flex items-center gap-1 w-[90px] shrink-0 pr-1">
                                    <button
                                        type="button"
                                        onClick={() => { applyHighlight('#fef08a'); setShowHighlighter(false); }}
                                        title="Yellow Highlight"
                                        className="w-3.5 h-3.5 rounded-full hover:scale-110 shadow-[0_0_2px_rgba(0,0,0,0.3)] border border-black/20 transition-transform shrink-0"
                                        style={{ backgroundColor: '#fef08a' }}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => { applyHighlight('#bbf7d0'); setShowHighlighter(false); }}
                                        title="Green Highlight"
                                        className="w-3.5 h-3.5 rounded-full hover:scale-110 shadow-[0_0_2px_rgba(0,0,0,0.3)] border border-black/20 transition-transform shrink-0"
                                        style={{ backgroundColor: '#bbf7d0' }}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => { applyHighlight('#fbcfe8'); setShowHighlighter(false); }}
                                        title="Pink Highlight"
                                        className="w-3.5 h-3.5 rounded-full hover:scale-110 shadow-[0_0_2px_rgba(0,0,0,0.3)] border border-black/20 transition-transform shrink-0"
                                        style={{ backgroundColor: '#fbcfe8' }}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => { applyHighlight('#bfdbfe'); setShowHighlighter(false); }}
                                        title="Blue Highlight"
                                        className="w-3.5 h-3.5 rounded-full hover:scale-110 shadow-[0_0_2px_rgba(0,0,0,0.3)] border border-black/20 transition-transform shrink-0"
                                        style={{ backgroundColor: '#bfdbfe' }}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => { applyHighlight('transparent'); setShowHighlighter(false); }}
                                        title="Clear Highlight"
                                        className="w-3.5 h-3.5 rounded-full bg-white flex items-center justify-center hover:scale-110 shadow-[0_0_2px_rgba(0,0,0,0.4)] border border-black/20 transition-transform shrink-0"
                                    >
                                        <div className="w-[10px] h-[1px] bg-red-500 rotate-45" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                )}

                {/* Bottom Right Resize Handle */}
                {!readOnly && !note.isCollapsed && (
                <div
                    onMouseDown={handleResizeStart}
                    onTouchStart={handleResizeStart}
                    title="Drag to resize"
                    className={`absolute bottom-0 right-0 w-4 h-4 cursor-se-resize flex items-center justify-center text-black/50 hover:text-black/90 transition-opacity duration-150 z-30 ${isFocused || isResizing ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
                >
                    <svg className="w-3 h-3" viewBox="0 0 10 10">
                        <line x1="7" y1="9" x2="9" y2="7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        <line x1="3" y1="9" x2="9" y2="3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                </div>
                )}
            </div>
        </div>
    );
};
