import { useEffect, useRef, useCallback, useState } from 'react';
import { db } from '../db/database';
import type { StickyNote, BroadcastMessageType } from '../types/note';

const CHANNEL_NAME = 'screenstickynote_sync_channel';
const MIN_SAVING_DISPLAY_MS = 500;
const MIN_LOADING_DISPLAY_MS = 350;

export type SaveStatus = 'loading' | 'saving' | 'saved' | 'error';

export function useAutoSaveSync(onExternalChange?: () => void) {
    const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
    const positionTimerRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
    const textTimerRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

    const [saveStatus, setSaveStatus] = useState<SaveStatus>('loading');
    const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);

    const inFlightWritesRef = useRef(0);
    const savingStartedAtRef = useRef<number | null>(null);
    const mountedAtRef = useRef<number>(Date.now());
    const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const initialReadyRef = useRef(false);

    const clearSettleTimer = useCallback(() => {
        if (settleTimerRef.current) {
            clearTimeout(settleTimerRef.current);
            settleTimerRef.current = null;
        }
    }, []);

    const beginSaving = useCallback(() => {
        clearSettleTimer();
        initialReadyRef.current = true;
        if (savingStartedAtRef.current === null) {
            savingStartedAtRef.current = Date.now();
        }
        setSaveStatus('saving');
    }, [clearSettleTimer]);

    const tryFinishSaving = useCallback((hadError = false) => {
        if (hadError) {
            clearSettleTimer();
            savingStartedAtRef.current = null;
            setSaveStatus('error');
            return;
        }

        const hasPendingTimers =
            Object.keys(positionTimerRef.current).length > 0 ||
            Object.keys(textTimerRef.current).length > 0;

        if (hasPendingTimers || inFlightWritesRef.current > 0) {
            return;
        }

        const elapsed = Date.now() - (savingStartedAtRef.current ?? Date.now());
        const remaining = Math.max(0, MIN_SAVING_DISPLAY_MS - elapsed);

        clearSettleTimer();
        settleTimerRef.current = setTimeout(() => {
            savingStartedAtRef.current = null;
            setSaveStatus('saved');
            setLastSavedAt(Date.now());
            settleTimerRef.current = null;
        }, remaining);
    }, [clearSettleTimer]);

    const markInitialLoaded = useCallback(() => {
        if (initialReadyRef.current) return;
        initialReadyRef.current = true;

        const elapsed = Date.now() - mountedAtRef.current;
        const remaining = Math.max(0, MIN_LOADING_DISPLAY_MS - elapsed);

        clearSettleTimer();
        settleTimerRef.current = setTimeout(() => {
            setSaveStatus((prev) => (prev === 'loading' ? 'saved' : prev));
            setLastSavedAt((prev) => prev ?? Date.now());
            settleTimerRef.current = null;
        }, remaining);
    }, [clearSettleTimer]);

    const trackAsyncSave = useCallback(async <T,>(operation: () => Promise<T>): Promise<T> => {
        beginSaving();
        inFlightWritesRef.current += 1;
        let hadError = false;
        try {
            return await operation();
        } catch (err) {
            hadError = true;
            throw err;
        } finally {
            inFlightWritesRef.current = Math.max(0, inFlightWritesRef.current - 1);
            tryFinishSaving(hadError);
        }
    }, [beginSaving, tryFinishSaving]);

    useEffect(() => {
        return () => {
            clearSettleTimer();
        };
    }, [clearSettleTimer]);

    // Initialize BroadcastChannel
    useEffect(() => {
        if ('BroadcastChannel' in window) {
            const channel = new BroadcastChannel(CHANNEL_NAME);
            broadcastChannelRef.current = channel;

            channel.onmessage = (event: MessageEvent<BroadcastMessageType>) => {
                const msg = event.data;
                if (msg.type === 'NOTE_UPDATED' || msg.type === 'NOTE_DELETED' || msg.type === 'NOTES_RELOAD') {
                    setLastSavedAt(Date.now());
                    if (onExternalChange) {
                        onExternalChange();
                    }
                }
            };

            return () => {
                channel.close();
            };
        }
    }, [onExternalChange]);

    // Broadcast helper
    const postBroadcast = useCallback((msg: BroadcastMessageType) => {
        if (broadcastChannelRef.current) {
            try {
                broadcastChannelRef.current.postMessage(msg);
            } catch (err) {
                console.warn('BroadcastChannel error:', err);
            }
        }
    }, []);

    // Debounced save for Spatial coordinates / sizing (150ms)
    const saveSpatialDebounced = useCallback((noteId: number, spatialData: Partial<StickyNote>) => {
        if (positionTimerRef.current[noteId]) {
            clearTimeout(positionTimerRef.current[noteId]);
        }

        beginSaving();

        positionTimerRef.current[noteId] = setTimeout(async () => {
            inFlightWritesRef.current += 1;
            let hadError = false;
            try {
                const now = Date.now();
                await db.stickynotes.update(noteId, {
                    ...spatialData,
                    updatedAt: now,
                });

                const updatedNote = await db.stickynotes.get(noteId);
                if (updatedNote) {
                    postBroadcast({ type: 'NOTE_UPDATED', note: updatedNote });
                }
            } catch (err) {
                hadError = true;
                console.error('Error saving spatial data:', err);
            } finally {
                delete positionTimerRef.current[noteId];
                inFlightWritesRef.current = Math.max(0, inFlightWritesRef.current - 1);
                tryFinishSaving(hadError);
            }
        }, 150); // 150ms spatial debounce requirement
    }, [beginSaving, postBroadcast, tryFinishSaving]);

    // Debounced save for Text / Content updates (300ms)
    const saveTextDebounced = useCallback((noteId: number, contentData: { text?: string; richTextHtml?: string }) => {
        if (textTimerRef.current[noteId]) {
            clearTimeout(textTimerRef.current[noteId]);
        }

        beginSaving();

        textTimerRef.current[noteId] = setTimeout(async () => {
            inFlightWritesRef.current += 1;
            let hadError = false;
            try {
                const now = Date.now();
                await db.stickynotes.update(noteId, {
                    ...contentData,
                    updatedAt: now,
                });

                const updatedNote = await db.stickynotes.get(noteId);
                if (updatedNote) {
                    postBroadcast({ type: 'NOTE_UPDATED', note: updatedNote });
                }
            } catch (err) {
                hadError = true;
                console.error('Error saving text content:', err);
            } finally {
                delete textTimerRef.current[noteId];
                inFlightWritesRef.current = Math.max(0, inFlightWritesRef.current - 1);
                tryFinishSaving(hadError);
            }
        }, 300); // 300ms text debounce requirement
    }, [beginSaving, postBroadcast, tryFinishSaving]);

    // Immediate save for properties like color, pinned state, reminder time
    const saveImmediate = useCallback(async (noteId: number, changes: Partial<StickyNote>) => {
        beginSaving();
        inFlightWritesRef.current += 1;
        let hadError = false;
        try {
            const now = Date.now();
            await db.stickynotes.update(noteId, {
                ...changes,
                updatedAt: now,
            });

            const updatedNote = await db.stickynotes.get(noteId);
            if (updatedNote) {
                postBroadcast({ type: 'NOTE_UPDATED', note: updatedNote });
            }
        } catch (err) {
            hadError = true;
            console.error('Error saving immediate change:', err);
        } finally {
            inFlightWritesRef.current = Math.max(0, inFlightWritesRef.current - 1);
            tryFinishSaving(hadError);
        }
    }, [beginSaving, postBroadcast, tryFinishSaving]);

    const notifyReload = useCallback(() => {
        postBroadcast({ type: 'NOTES_RELOAD' });
    }, [postBroadcast]);

    const notifyDelete = useCallback((noteId: number) => {
        postBroadcast({ type: 'NOTE_DELETED', noteId });
    }, [postBroadcast]);

    return {
        saveStatus,
        lastSavedAt,
        markInitialLoaded,
        trackAsyncSave,
        saveSpatialDebounced,
        saveTextDebounced,
        saveImmediate,
        notifyReload,
        notifyDelete,
    };
}
