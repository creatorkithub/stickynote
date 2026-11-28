import React, { useEffect, useState, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import confetti from 'canvas-confetti';
import {
    Sparkles,
    CheckCircle2,
    Circle,
    ChevronRight,
    ChevronLeft,
    X,
    Compass,
    HardDrive,
} from 'lucide-react';
import type { OnboardingStepsState, OnboardingStepKey } from '../hooks/useOnboarding';

interface OnboardingGuideProps {
    steps: OnboardingStepsState;
    completedCount: number;
    totalCount: number;
    allStepsDone: boolean;
    justCompletedAll: boolean;
    isVisible: boolean;
    isTourOpen: boolean;
    tourStepIndex: number;
    onSetTourStepIndex: React.Dispatch<React.SetStateAction<number>>;
    onDismiss: () => void;
    onStartTour: (initialStep?: number) => void;
    onCloseTour: () => void;
    onCompleteTour: () => void;
}

interface TourStepConfig {
    id: string;
    title: string;
    description: string;
    desktopSelector: string;
    mobileSelector?: string;
    mobileNote?: string;
}

const TOUR_STEPS: TourStepConfig[] = [
    {
        id: 'create',
        title: 'Create Notes & Templates',
        description:
            'Click New Note for blank notes, checklists, or quick ideas — or double-click anywhere on the infinite canvas to drop a note right at your cursor.',
        desktopSelector: '[data-ftue="new-note"]',
        mobileSelector: '[data-ftue="mobile-add-note"]',
        mobileNote: 'Tap + in the top bar (or double-tap the canvas) to create a note.',
    },
    {
        id: 'stickers',
        title: 'Rich Editing & 3D Stickers',
        description:
            'Open Stickers to drop 3D badges onto your board. Inside any note, you can format text, add checklists, attach images or audio, pick colors, and set alarms.',
        desktopSelector: '[data-ftue="stickers"]',
        mobileSelector: '[data-ftue="mobile-menu-btn"]',
        mobileNote: 'Open the Menu drawer to access Stickers, Search, Color Filters, and Alarms.',
    },
    {
        id: 'backup',
        title: 'Saved Locally — Export or Share',
        description:
            'No account needed: notes auto-save in this browser. Use Export (JSON) to back up across devices, or Share to copy a read-only link.',
        desktopSelector: '[data-ftue="backup-share"]',
        mobileSelector: '[data-ftue="mobile-menu-btn"]',
        mobileNote: 'Open the Menu drawer to Export a JSON backup or copy a Share link.',
    },
    {
        id: 'canvas',
        title: 'Navigate the Infinite Canvas',
        description:
            'Left-drag to pan, scroll to zoom, and right-click drag to multi-select notes. Use the MiniMap or ? button anytime to jump around or view shortcuts.',
        desktopSelector: '[data-ftue="minimap"]',
        mobileSelector: '[data-ftue="help-btn"]',
        mobileNote: 'Drag with one finger to pan, pinch to zoom, and tap ? anytime for controls.',
    },
];

interface ChecklistItem {
    key: OnboardingStepKey;
    label: string;
    desktopHint: string;
    mobileHint: string;
    tourIndex: number;
}

const CHECKLIST_ITEMS: ChecklistItem[] = [
    {
        key: 'createNote',
        label: 'Add a sticky note',
        desktopHint: 'Double-click canvas or click + New Note',
        mobileHint: 'Tap + above or double-tap canvas',
        tourIndex: 0,
    },
    {
        key: 'moveOrStyleNote',
        label: 'Drag, edit, or recolor a note',
        desktopHint: 'Move a note, edit text, or pick a color',
        mobileHint: 'Drag a note, tap to edit, or pick a color',
        tourIndex: 1,
    },
    {
        key: 'tryStickersOrAlarm',
        label: 'Try a Sticker or Alarm',
        desktopHint: 'Open 🏷️ Stickers or tap 🔔 on a note',
        mobileHint: 'Open Stickers in Menu or tap 🔔 on a note',
        tourIndex: 1,
    },
    {
        key: 'backupOrShare',
        label: 'Back up or share your board',
        desktopHint: 'Click Export (JSON) or Share link',
        mobileHint: 'Use Export or Share in the Menu drawer',
        tourIndex: 2,
    },
];

interface TargetRect {
    top: number;
    left: number;
    width: number;
    height: number;
}

export const OnboardingGuide: React.FC<OnboardingGuideProps> = ({
    steps,
    completedCount,
    totalCount,
    allStepsDone,
    justCompletedAll,
    isVisible,
    isTourOpen,
    tourStepIndex,
    onSetTourStepIndex,
    onDismiss,
    onStartTour,
    onCloseTour,
    onCompleteTour,
}) => {
    const [isMobileLayout, setIsMobileLayout] = useState<boolean>(() =>
        typeof window !== 'undefined' ? window.innerWidth < 1024 : false
    );
    const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
    const hasCelebratedRef = useRef(false);

    useEffect(() => {
        const handleResize = () => {
            setIsMobileLayout(window.innerWidth < 1024);
        };
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    // Celebrate once when all checklist items are completed
    useEffect(() => {
        if (justCompletedAll && !hasCelebratedRef.current) {
            hasCelebratedRef.current = true;
            try {
                confetti({
                    particleCount: 55,
                    spread: 65,
                    origin: { x: 0.18, y: 0.25 },
                    disableForReducedMotion: true,
                });
            } catch {
                // Ignore confetti canvas failures in headless/restricted environments
            }
        }
    }, [justCompletedAll]);

    // Measure spotlight target rect for current tour step
    const updateSpotlightRect = useCallback(() => {
        if (!isTourOpen) {
            setTargetRect(null);
            return;
        }
        const currentStep = TOUR_STEPS[tourStepIndex];
        if (!currentStep) {
            setTargetRect(null);
            return;
        }

        const isDesktop = window.innerWidth >= 1024;
        const selector = isDesktop
            ? currentStep.desktopSelector
            : currentStep.mobileSelector || currentStep.desktopSelector;

        const el = document.querySelector(selector);
        if (!el) {
            setTargetRect(null);
            return;
        }

        const rect = el.getBoundingClientRect();
        const isOnScreen =
            rect.width > 0 &&
            rect.height > 0 &&
            rect.right > 0 &&
            rect.left < window.innerWidth &&
            rect.bottom > 0 &&
            rect.top < window.innerHeight;

        if (!isOnScreen) {
            setTargetRect(null);
            return;
        }

        setTargetRect({
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
        });
    }, [isTourOpen, tourStepIndex]);

    useEffect(() => {
        updateSpotlightRect();
        if (!isTourOpen) return;

        window.addEventListener('resize', updateSpotlightRect);
        window.addEventListener('scroll', updateSpotlightRect, true);
        return () => {
            window.removeEventListener('resize', updateSpotlightRect);
            window.removeEventListener('scroll', updateSpotlightRect, true);
        };
    }, [isTourOpen, updateSpotlightRect]);

    // Keyboard navigation during Spotlight Tour
    useEffect(() => {
        if (!isTourOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                onCloseTour();
            } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                if (tourStepIndex < TOUR_STEPS.length - 1) {
                    onSetTourStepIndex((prev) => prev + 1);
                } else {
                    onCompleteTour();
                }
            } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                if (tourStepIndex > 0) {
                    onSetTourStepIndex((prev) => prev - 1);
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isTourOpen, tourStepIndex, onSetTourStepIndex, onCloseTour, onCompleteTour]);

    if (!isVisible && !isTourOpen) return null;

    const progressPercent = Math.round((completedCount / totalCount) * 100);
    const activeTourStep = TOUR_STEPS[tourStepIndex];

    // Compute spotlight card coordinates safely inside viewport
    const getPopoverStyle = (): React.CSSProperties => {
        if (typeof window === 'undefined') {
            return {
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                width: 300,
            };
        }

        const cardWidth = Math.min(320, window.innerWidth - 24);

        if (!targetRect) {
            return {
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                width: cardWidth,
            };
        }

        const estimatedCardHeight = 205;
        const margin = 14;

        // Prefer placing below target; flip above if near bottom
        const spaceBelow = window.innerHeight - (targetRect.top + targetRect.height);
        const placeAbove = spaceBelow < estimatedCardHeight + margin && targetRect.top > estimatedCardHeight + margin;

        const top = placeAbove
            ? Math.max(12, targetRect.top - estimatedCardHeight - margin)
            : Math.min(window.innerHeight - estimatedCardHeight - 12, targetRect.top + targetRect.height + margin);

        const centeredLeft = targetRect.left + targetRect.width / 2 - cardWidth / 2;
        const left = Math.max(12, Math.min(window.innerWidth - cardWidth - 12, centeredLeft));

        return { top, left, width: cardWidth };
    };

    return (
        <>
            {/* Compact Non-Blocking Quick-Start Checklist Card */}
            {isVisible && (
                <div
                    onMouseDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    className="fixed lg:absolute top-16 sm:top-20 left-3 sm:left-4 z-40 pointer-events-auto"
                >
                    <div className="w-[calc(100vw-1.5rem)] max-w-[295px] max-h-[calc(100dvh-5rem)] overflow-y-auto custom-scrollbar bg-slate-900/95 backdrop-blur-xl border border-slate-700/80 rounded-2xl shadow-2xl text-slate-100 animate-in fade-in slide-in-from-top-3 duration-200">
                            {/* Header */}
                            <div className="px-3.5 py-2.5 border-b border-slate-800/90 flex items-center justify-between bg-slate-950/50">
                                <div className="flex items-center gap-2 min-w-0">
                                    <div className="w-6 h-6 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                                        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-xs font-bold text-white leading-tight truncate">
                                            {allStepsDone ? "You're all set!" : 'Quick Start Guide'}
                                        </h3>
                                        <p className="text-[10px] text-slate-400 leading-tight">
                                            {completedCount} of {totalCount} completed
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={onDismiss}
                                    title="Close Quick Start"
                                    aria-label="Close Quick Start"
                                    className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            </div>

                            {/* Progress Bar */}
                            <div className="h-1 w-full bg-slate-800">
                                <div
                                    className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-500"
                                    style={{ width: `${progressPercent}%` }}
                                />
                            </div>

                            {/* Checklist Body */}
                            <div className="p-3 space-y-1.5">
                                {CHECKLIST_ITEMS.map((item) => {
                                    const done = steps[item.key];
                                    return (
                                        <button
                                            key={item.key}
                                            onClick={() => onStartTour(item.tourIndex)}
                                            className={`w-full text-left flex items-start gap-2.5 p-2 rounded-xl border transition-all cursor-pointer ${
                                                done
                                                    ? 'bg-emerald-950/30 border-emerald-500/25 text-slate-300'
                                                    : 'bg-slate-800/50 hover:bg-slate-800 border-slate-700/50 hover:border-amber-500/40 text-slate-100'
                                            }`}
                                        >
                                            {done ? (
                                                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                                            ) : (
                                                <Circle className="w-4 h-4 text-amber-400/80 shrink-0 mt-0.5" />
                                            )}
                                            <div className="min-w-0 flex-1">
                                                <div className={`text-xs font-semibold leading-snug ${done ? 'line-through text-slate-400' : 'text-slate-100'}`}>
                                                    {item.label}
                                                </div>
                                                <div className="text-[10px] text-slate-400 leading-snug mt-0.5">
                                                    {isMobileLayout ? item.mobileHint : item.desktopHint}
                                                </div>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Local-first assurance note */}
                            <div className="mx-3 mb-2.5 px-2.5 py-1.5 rounded-xl bg-slate-800/70 border border-slate-700/50 flex items-center gap-2 text-[10px] text-slate-300">
                                <HardDrive className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                                <span className="leading-snug">
                                    No account needed — auto-saved in this browser. Use <strong className="text-amber-300">Export</strong> to back up.
                                </span>
                            </div>

                            {/* Footer Actions */}
                            <div className="px-3 pb-3 flex items-center gap-2">
                                <button
                                    onClick={() => onStartTour(0)}
                                    className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow transition-transform active:scale-95 cursor-pointer"
                                >
                                    <Compass className="w-3.5 h-3.5 stroke-[2.5]" />
                                    <span>{allStepsDone ? 'Replay Quick Guide' : 'Start Quick Guide'}</span>
                                </button>
                                <button
                                    onClick={onDismiss}
                                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs font-medium transition-colors cursor-pointer"
                                >
                                    {allStepsDone ? 'Done' : 'Hide'}
                                </button>
                            </div>
                        </div>
                </div>
            )}

            {/* Optional 4-Step Spotlight Tour Portal */}
            {isTourOpen && activeTourStep && createPortal(
                <div
                    className="fixed inset-0 z-[9998]"
                    onMouseDown={(e) => {
                        e.stopPropagation();
                        onCloseTour();
                    }}
                    onTouchStart={(e) => {
                        e.stopPropagation();
                        onCloseTour();
                    }}
                >
                    {/* Spotlight Ring around target (or soft dimmed backdrop when no target is visible) */}
                    {targetRect ? (
                        <div
                            className="fixed pointer-events-none rounded-2xl ring-2 ring-amber-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.72)] transition-all duration-300"
                            style={{
                                top: targetRect.top - 6,
                                left: targetRect.left - 6,
                                width: targetRect.width + 12,
                                height: targetRect.height + 12,
                            }}
                        />
                    ) : (
                        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-[1px] pointer-events-none" />
                    )}

                    {/* Floating Coachmark Card */}
                    <div
                        onMouseDown={(e) => e.stopPropagation()}
                        onTouchStart={(e) => e.stopPropagation()}
                        style={getPopoverStyle()}
                        className="fixed z-[9999] bg-slate-900/95 backdrop-blur-xl border border-amber-500/50 rounded-2xl p-4 shadow-2xl text-slate-100 animate-in fade-in zoom-in-95 duration-200"
                    >
                        <div className="flex items-start justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-mono text-[10px] font-bold border border-amber-500/30">
                                    Step {tourStepIndex + 1} / {TOUR_STEPS.length}
                                </span>
                            </div>
                            <button
                                onClick={onCloseTour}
                                aria-label="Close tour"
                                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <h4 className="text-sm font-bold text-white mb-1">{activeTourStep.title}</h4>
                        <p className="text-xs text-slate-300 leading-relaxed mb-3">
                            {isMobileLayout && activeTourStep.mobileNote
                                ? activeTourStep.mobileNote
                                : activeTourStep.description}
                        </p>

                        {/* Step Dots + Controls */}
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
                            <div className="flex items-center gap-1.5">
                                {TOUR_STEPS.map((step, idx) => (
                                    <button
                                        key={step.id}
                                        onClick={() => onSetTourStepIndex(idx)}
                                        aria-label={`Go to step ${idx + 1}`}
                                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                                            idx === tourStepIndex
                                                ? 'w-4 bg-amber-400'
                                                : 'w-1.5 bg-slate-700 hover:bg-slate-500'
                                        }`}
                                    />
                                ))}
                            </div>

                            <div className="flex items-center gap-1.5">
                                {tourStepIndex > 0 && (
                                    <button
                                        onClick={() => onSetTourStepIndex((prev) => prev - 1)}
                                        className="flex items-center gap-0.5 px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition-colors cursor-pointer"
                                    >
                                        <ChevronLeft className="w-3.5 h-3.5" />
                                        <span>Back</span>
                                    </button>
                                )}
                                <button
                                    onClick={() => {
                                        if (tourStepIndex < TOUR_STEPS.length - 1) {
                                            onSetTourStepIndex((prev) => prev + 1);
                                        } else {
                                            onCompleteTour();
                                        }
                                    }}
                                    className="flex items-center gap-0.5 px-3 py-1 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shadow transition-transform active:scale-95 cursor-pointer"
                                >
                                    <span>{tourStepIndex < TOUR_STEPS.length - 1 ? 'Next' : 'Finish'}</span>
                                    {tourStepIndex < TOUR_STEPS.length - 1 && <ChevronRight className="w-3.5 h-3.5" />}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </>
    );
};
