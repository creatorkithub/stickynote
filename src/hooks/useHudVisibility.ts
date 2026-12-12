import { useState, useEffect, useRef, useCallback } from 'react';

interface UseHudVisibilityOptions {
    idleTimeoutMs?: number;
    pauseMenuBar?: boolean;
    pauseMiniMap?: boolean;
    pauseSaveAndInfo?: boolean;
    hasToast?: boolean;
}

export interface HudVisibilityState {
    isTypingInNote: boolean;
    isMenuBarHidden: boolean;
    isMiniMapHidden: boolean;
    isSaveAndInfoHidden: boolean;
    isScrollInfoHidden: boolean;
    isScrollInfoHighlighted: boolean;
    wakeMenuBar: () => void;
    wakeMiniMap: () => void;
    wakeSaveAndInfo: () => void;
    notifyNoteTyping: () => void;
}

function isTargetInsideNoteEditor(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    if (!target.closest('[data-sticky-note="true"]')) return false;
    return Boolean(
        target.closest('.note-content-editable') ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'INPUT' ||
        target.isContentEditable
    );
}

/**
 * Keeps all HUD chrome faded by default (notice-board first) and only reveals
 * each region on its own intentional trigger or edge proximity.
 */
export function useHudVisibility({
    idleTimeoutMs = 1600,
    pauseMenuBar = false,
    pauseMiniMap = false,
    pauseSaveAndInfo = false,
    hasToast = false,
}: UseHudVisibilityOptions = {}): HudVisibilityState {
    const [isTypingInNote, setIsTypingInNote] = useState(false);

    // Notice-board first on desktop: HUD regions start faded until summoned;
    // on mobile (< 640px), brief initial peek for touch discoverability before fading out.
    const [menuBarActive, setMenuBarActive] = useState(false);
    const [miniMapActive, setMiniMapActive] = useState(() =>
        typeof window !== 'undefined' ? window.innerWidth < 640 : false
    );
    const [saveAndInfoActive, setSaveAndInfoActive] = useState(() =>
        typeof window !== 'undefined' ? window.innerWidth < 640 : false
    );
    const [scrollInfoActive, setScrollInfoActive] = useState(false);
    const [isAtTopOfPage, setIsAtTopOfPage] = useState(() =>
        typeof window !== 'undefined' ? window.scrollY < 40 : true
    );

    const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const menuTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const mapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const saveInfoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const scrollInfoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const isTypingRef = useRef(false);
    const pauseMenuBarRef = useRef(pauseMenuBar);
    const pauseMiniMapRef = useRef(pauseMiniMap);
    const pauseSaveAndInfoRef = useRef(pauseSaveAndInfo);

    pauseMenuBarRef.current = pauseMenuBar;
    pauseMiniMapRef.current = pauseMiniMap;
    pauseSaveAndInfoRef.current = pauseSaveAndInfo;

    const scheduleMenuHide = useCallback(() => {
        if (menuTimerRef.current) clearTimeout(menuTimerRef.current);
        if (pauseMenuBarRef.current) return;
        menuTimerRef.current = setTimeout(() => {
            setMenuBarActive(false);
        }, idleTimeoutMs);
    }, [idleTimeoutMs]);

    const scheduleMapHide = useCallback(() => {
        if (mapTimerRef.current) clearTimeout(mapTimerRef.current);
        if (pauseMiniMapRef.current) return;
        mapTimerRef.current = setTimeout(() => {
            setMiniMapActive(false);
        }, idleTimeoutMs);
    }, [idleTimeoutMs]);

    const scheduleSaveInfoHide = useCallback(() => {
        if (saveInfoTimerRef.current) clearTimeout(saveInfoTimerRef.current);
        if (pauseSaveAndInfoRef.current) return;
        saveInfoTimerRef.current = setTimeout(() => {
            setSaveAndInfoActive(false);
        }, idleTimeoutMs);
    }, [idleTimeoutMs]);

    const scheduleScrollInfoHide = useCallback((delayMs = 1400) => {
        if (scrollInfoTimerRef.current) clearTimeout(scrollInfoTimerRef.current);
        scrollInfoTimerRef.current = setTimeout(() => {
            setScrollInfoActive(false);
        }, delayMs);
    }, []);

    const wakeMenuBar = useCallback(() => {
        setMenuBarActive(true);
        scheduleMenuHide();
    }, [scheduleMenuHide]);

    const wakeMiniMap = useCallback(() => {
        setMiniMapActive(true);
        scheduleMapHide();
    }, [scheduleMapHide]);

    const wakeSaveAndInfo = useCallback(() => {
        setSaveAndInfoActive(true);
        scheduleSaveInfoHide();
    }, [scheduleSaveInfoHide]);

    const notifyNoteTyping = useCallback(() => {
        isTypingRef.current = true;
        setIsTypingInNote(true);

        // Only Info (?) + Save status appear when typing; keep Menu Bar, Map, and Scroll for Info faded
        setSaveAndInfoActive(true);
        scheduleSaveInfoHide();

        if (!pauseMenuBarRef.current) {
            if (menuTimerRef.current) clearTimeout(menuTimerRef.current);
            setMenuBarActive(false);
        }
        if (!pauseMiniMapRef.current) {
            if (mapTimerRef.current) clearTimeout(mapTimerRef.current);
            setMiniMapActive(false);
        }
        if (scrollInfoTimerRef.current) clearTimeout(scrollInfoTimerRef.current);
        setScrollInfoActive(false);

        if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
        typingTimerRef.current = setTimeout(() => {
            isTypingRef.current = false;
            setIsTypingInNote(false);
        }, 2000);
    }, [scheduleSaveInfoHide]);

    useEffect(() => {
        if (pauseMenuBar) {
            if (menuTimerRef.current) clearTimeout(menuTimerRef.current);
            setMenuBarActive(true);
        } else {
            scheduleMenuHide();
        }
    }, [pauseMenuBar, scheduleMenuHide]);

    useEffect(() => {
        if (pauseMiniMap) {
            if (mapTimerRef.current) clearTimeout(mapTimerRef.current);
            setMiniMapActive(true);
        } else {
            scheduleMapHide();
        }
    }, [pauseMiniMap, scheduleMapHide]);

    useEffect(() => {
        if (pauseSaveAndInfo) {
            if (saveInfoTimerRef.current) clearTimeout(saveInfoTimerRef.current);
            setSaveAndInfoActive(true);
        } else {
            scheduleSaveInfoHide();
        }
    }, [pauseSaveAndInfo, scheduleSaveInfoHide]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const target = e.target || document.activeElement;
            if (isTargetInsideNoteEditor(target)) {
                if (e.key === 'Escape') {
                    isTypingRef.current = false;
                    setIsTypingInNote(false);
                    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
                    return;
                }
                notifyNoteTyping();
                return;
            }

            // Typing inside search bar keeps menu bar active
            if (target instanceof HTMLElement && target.closest('[data-utility-bar="true"]')) {
                wakeMenuBar();
            }
        };

        const handleInput = (e: Event) => {
            if (isTargetInsideNoteEditor(e.target)) {
                notifyNoteTyping();
            }
        };

        // Edge-only hover reveal: general mouse movement over the notice board keeps everything faded
        const handleMouseMove = (e: MouseEvent) => {
            const vw = window.innerWidth;
            const vh = window.innerHeight;

            const inTopZone = e.clientY <= 84 && e.clientX >= vw * 0.08 && e.clientX <= vw * 0.92;
            const inBottomLeftZone = e.clientY >= vh - 96 && e.clientX <= 260;
            const inBottomRightZone = e.clientY >= vh - 210 && e.clientX >= vw - 240;
            const inBottomCenterZone =
                e.clientY >= vh - 72 && e.clientX >= vw * 0.34 && e.clientX <= vw * 0.66;

            if (inTopZone) {
                wakeMenuBar();
            }
            if (inBottomLeftZone) {
                wakeSaveAndInfo();
            }
            if (inBottomRightZone) {
                wakeMiniMap();
            }
            if (inBottomCenterZone && !isTypingRef.current && window.scrollY < 40) {
                setScrollInfoActive(true);
                scheduleScrollInfoHide(1400);
            }
        };

        const handlePointerDown = (e: MouseEvent | TouchEvent) => {
            const target = e.target as HTMLElement | null;
            if (isTargetInsideNoteEditor(target)) {
                return;
            }

            if (isTypingRef.current) {
                isTypingRef.current = false;
                setIsTypingInNote(false);
                if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
            }

            // Keep mobile touch behavior for Help (?) and compact Zoom/Reset buttons
            if (window.innerWidth < 640) {
                wakeSaveAndInfo();
                wakeMiniMap();
            }

            // Only wake a specific control if the user interacted inside it
            if (target?.closest('[data-utility-bar="true"]')) {
                wakeMenuBar();
            } else if (target?.closest('[data-ftue="minimap"]') || target?.closest('[data-mobile-zoom="true"]')) {
                wakeMiniMap();
            } else if (target?.closest('[data-ftue="help-btn"]')) {
                wakeSaveAndInfo();
            }
        };

        const handleWheel = (e: WheelEvent) => {
            const target = e.target as HTMLElement | null;
            if (target?.closest('.note-content-editable') || target?.closest('.custom-scrollbar')) {
                if (!e.ctrlKey && !e.metaKey) return;
            }
            // Zooming on the board briefly reveals Canvas Map only
            wakeMiniMap();
        };

        const handleScroll = () => {
            const atTop = window.scrollY < 40;
            setIsAtTopOfPage(atTop);
            if (!atTop) {
                setScrollInfoActive(false);
            }
        };

        window.addEventListener('keydown', handleKeyDown, { passive: true });
        window.addEventListener('input', handleInput, { passive: true });
        window.addEventListener('mousemove', handleMouseMove, { passive: true });
        window.addEventListener('mousedown', handlePointerDown, { passive: true });
        window.addEventListener('touchstart', handlePointerDown, { passive: true });
        window.addEventListener('wheel', handleWheel, { passive: true });
        window.addEventListener('scroll', handleScroll, { passive: true });

        return () => {
            if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
            if (menuTimerRef.current) clearTimeout(menuTimerRef.current);
            if (mapTimerRef.current) clearTimeout(mapTimerRef.current);
            if (saveInfoTimerRef.current) clearTimeout(saveInfoTimerRef.current);
            if (scrollInfoTimerRef.current) clearTimeout(scrollInfoTimerRef.current);
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('input', handleInput);
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mousedown', handlePointerDown);
            window.removeEventListener('touchstart', handlePointerDown);
            window.removeEventListener('wheel', handleWheel);
            window.removeEventListener('scroll', handleScroll);
        };
    }, [
        notifyNoteTyping,
        scheduleMapHide,
        scheduleMenuHide,
        scheduleSaveInfoHide,
        scheduleScrollInfoHide,
        wakeMenuBar,
        wakeMiniMap,
        wakeSaveAndInfo,
    ]);

    return {
        isTypingInNote,
        isMenuBarHidden: !pauseMenuBar && !menuBarActive,
        isMiniMapHidden: !pauseMiniMap && !miniMapActive,
        isSaveAndInfoHidden: !pauseSaveAndInfo && !saveAndInfoActive,
        isScrollInfoHidden: hasToast || !isAtTopOfPage,
        isScrollInfoHighlighted: !isTypingInNote && scrollInfoActive,
        wakeMenuBar,
        wakeMiniMap,
        wakeSaveAndInfo,
        notifyNoteTyping,
    };
}
