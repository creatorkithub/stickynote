import React from 'react';
import { Map, Eye, RotateCcw, ZoomIn, ZoomOut, ChevronDown, ChevronUp, Magnet } from 'lucide-react';
import type { StickyNote as StickyNoteType, CanvasTransform } from '../types/note';
import type { CanvasSticker } from '../types/sticker';
import { COLOR_PROFILES } from '../constants/palettes';

const MINIMAP_COLLAPSED_KEY = 'screenstickynote_minimap_collapsed';

interface MiniMapProps {
    notes: StickyNoteType[];
    stickers?: CanvasSticker[];
    transform: CanvasTransform;
    onNavigate: (x: number, y: number) => void;
    onResetView: () => void;
    onZoomIn?: () => void;
    onZoomOut?: () => void;
    isSnapToGrid?: boolean;
    onToggleSnapToGrid?: () => void;
    isIdleHidden?: boolean;
    onHoverChange?: (hovered: boolean) => void;
}

export const MiniMap: React.FC<MiniMapProps> = ({
    notes,
    stickers = [],
    transform,
    onNavigate,
    onResetView,
    onZoomIn,
    onZoomOut,
    isSnapToGrid = false,
    onToggleSnapToGrid,
    isIdleHidden = false,
    onHoverChange,
}) => {
    const isDraggingRef = React.useRef(false);
    const mapRef = React.useRef<HTMLDivElement>(null);
    const [isCollapsed, setIsCollapsed] = React.useState<boolean>(() => {
        try {
            return localStorage.getItem(MINIMAP_COLLAPSED_KEY) === 'true';
        } catch {
            return false;
        }
    });

    const toggleCollapsed = () => {
        setIsCollapsed((prev) => {
            const next = !prev;
            try {
                localStorage.setItem(MINIMAP_COLLAPSED_KEY, String(next));
            } catch {
                // Ignore storage errors
            }
            return next;
        });
    };

    const [viewportSize, setViewportSize] = React.useState<{ w: number; h: number }>(() => ({
        w: typeof window !== 'undefined' ? window.innerWidth : 1000,
        h: typeof window !== 'undefined' ? window.innerHeight : 1000,
    }));

    React.useEffect(() => {
        const handleResize = () => {
            setViewportSize({ w: window.innerWidth, h: window.innerHeight });
        };
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    const viewportWpx = viewportSize.w;
    const viewportHpx = viewportSize.h;
    const defaultCenterX = viewportWpx / 2;
    const defaultCenterY = viewportHpx / 2;

    const boundsItems = [
        ...notes.map((n) => ({ x: n.x, y: n.y, w: n.width || 300, h: n.height || 250 })),
        ...stickers.map((s) => ({ x: s.x, y: s.y, w: s.size || 58, h: s.size || 58 })),
    ];

    const notesMinX = boundsItems.length > 0 ? Math.min(...boundsItems.map((i) => i.x)) : defaultCenterX;
    const notesMaxX = boundsItems.length > 0 ? Math.max(...boundsItems.map((i) => i.x + i.w)) : defaultCenterX;
    const notesMinY = boundsItems.length > 0 ? Math.min(...boundsItems.map((i) => i.y)) : defaultCenterY;
    const notesMaxY = boundsItems.length > 0 ? Math.max(...boundsItems.map((i) => i.y + i.h)) : defaultCenterY;

    const notesCenterX = (notesMinX + notesMaxX) / 2;
    const notesCenterY = (notesMinY + notesMaxY) / 2;

    // Include current visible viewport center bounds slightly expanded so panning stays intuitive
    const halfSpanX = Math.max(1500, (notesMaxX - notesMinX) / 2 + 450);
    const halfSpanY = Math.max(1000, (notesMaxY - notesMinY) / 2 + 450);

    const minX = notesCenterX - halfSpanX;
    const maxX = notesCenterX + halfSpanX;
    const minY = notesCenterY - halfSpanY;
    const maxY = notesCenterY + halfSpanY;

    const mapWidth = Math.max(1, maxX - minX);
    const mapHeight = Math.max(1, maxY - minY);

    const MINI_WIDTH = 180;
    const MINI_HEIGHT = 120;

    // Uniform scale preserves real spatial proportions instead of stretching wide/tall boards
    const scale = Math.min(MINI_WIDTH / mapWidth, MINI_HEIGHT / mapHeight);
    const offsetX = (MINI_WIDTH - mapWidth * scale) / 2;
    const offsetY = (MINI_HEIGHT - mapHeight * scale) / 2;

    // Convert screen viewport to canvas space (divide translation by current zoom scale)
    const viewCanvasLeft = -transform.x / transform.scale;
    const viewCanvasTop = -transform.y / transform.scale;
    const viewCanvasW = viewportWpx / transform.scale;
    const viewCanvasH = viewportHpx / transform.scale;

    const rawViewportX = offsetX + (viewCanvasLeft - minX) * scale;
    const rawViewportY = offsetY + (viewCanvasTop - minY) * scale;
    const rawViewportW = Math.max(10, viewCanvasW * scale);
    const rawViewportH = Math.max(8, viewCanvasH * scale);

    // Clamp viewport frame inside minimap bounds so off-center pans stay visible at edges
    const clampedLeft = Math.max(0, Math.min(MINI_WIDTH - 10, rawViewportX));
    const clampedTop = Math.max(0, Math.min(MINI_HEIGHT - 8, rawViewportY));
    const clampedRight = Math.max(clampedLeft + 10, Math.min(MINI_WIDTH, rawViewportX + rawViewportW));
    const clampedBottom = Math.max(clampedTop + 8, Math.min(MINI_HEIGHT, rawViewportY + rawViewportH));
    const viewportW = clampedRight - clampedLeft;
    const viewportH = clampedBottom - clampedTop;

    const navigateToMapClientPos = React.useCallback((clientX: number, clientY: number) => {
        if (!mapRef.current) return;
        const rect = mapRef.current.getBoundingClientRect();
        const clickX = Math.max(0, Math.min(MINI_WIDTH, clientX - rect.left));
        const clickY = Math.max(0, Math.min(MINI_HEIGHT, clientY - rect.top));

        const targetCanvasX = (clickX - offsetX) / scale + minX;
        const targetCanvasY = (clickY - offsetY) / scale + minY;

        const newX = Math.round((viewportWpx / 2) - targetCanvasX * transform.scale);
        const newY = Math.round((viewportHpx / 2) - targetCanvasY * transform.scale);

        onNavigate(newX, newY);
    }, [MINI_WIDTH, MINI_HEIGHT, offsetX, offsetY, scale, minX, minY, viewportWpx, viewportHpx, transform.scale, onNavigate]);

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        isDraggingRef.current = true;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        navigateToMapClientPos(e.clientX, e.clientY);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!isDraggingRef.current) return;
        e.preventDefault();
        navigateToMapClientPos(e.clientX, e.clientY);
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        if (isDraggingRef.current) {
            isDraggingRef.current = false;
            try {
                (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
            } catch {
                // Ignore if capture released automatically
            }
        }
    };

    const renderZoomControls = (compact = false, includeMapExpand = false) => (
        <div
            className={`flex items-center bg-slate-900/90 backdrop-blur-md rounded-xl border border-slate-700/80 shadow-2xl touch-manipulation ${compact ? 'gap-0.5 px-1.5 py-1' : 'gap-1 px-2 py-1'
                }`}
        >
            {onZoomOut && (
                <button
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                        e.stopPropagation();
                        onZoomOut();
                    }}
                    title="Zoom Out (-)"
                    aria-label="Zoom Out"
                    className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors active:scale-95"
                >
                    <ZoomOut className="w-3.5 h-3.5" />
                </button>
            )}
            <span
                className={`font-mono font-bold text-center text-amber-400 select-none ${compact ? 'text-[11px] w-9' : 'text-xs w-10'
                    }`}
            >
                {Math.round(transform.scale * 100)}%
            </span>
            {onZoomIn && (
                <button
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                        e.stopPropagation();
                        onZoomIn();
                    }}
                    title="Zoom In (+)"
                    aria-label="Zoom In"
                    className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors active:scale-95"
                >
                    <ZoomIn className="w-3.5 h-3.5" />
                </button>
            )}
            <button
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                    e.stopPropagation();
                    onResetView();
                }}
                title="Reset View (Center & 100% Zoom)"
                aria-label="Reset Frame"
                className="p-1 rounded-lg text-slate-300 hover:text-amber-400 hover:bg-slate-800 transition-colors ml-0.5 active:scale-95"
            >
                <RotateCcw className="w-3.5 h-3.5" />
            </button>
            {!compact && onToggleSnapToGrid && (
                <div className="flex items-center border-l border-slate-700/70 pl-1 ml-0.5">
                    <button
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                            e.stopPropagation();
                            onToggleSnapToGrid();
                        }}
                        title={isSnapToGrid ? 'Snap to 24px Grid: ON' : 'Snap to 24px Grid: OFF'}
                        aria-pressed={isSnapToGrid}
                        className={`p-1 rounded-lg transition-colors active:scale-95 ${isSnapToGrid
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'text-slate-300 hover:text-white hover:bg-slate-800 border border-transparent'
                            }`}
                    >
                        <Magnet className="w-3.5 h-3.5" />
                    </button>
                </div>
            )}
            {includeMapExpand && isCollapsed && (
                <button
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                        e.stopPropagation();
                        toggleCollapsed();
                    }}
                    title="Expand Canvas Map"
                    className="p-1 rounded-lg text-slate-300 hover:text-amber-400 hover:bg-slate-800 transition-colors border-l border-slate-700/70 pl-1.5 ml-0.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider"
                >
                    <Map className="w-3.5 h-3.5 text-amber-400" />
                    <ChevronUp className="w-3 h-3" />
                </button>
            )}
        </div>
    );

    return (
        <>
            {/* Mobile Compact Zoom & Reset Frame Pill (fades out when idle; keeps mobile Canvas Map hidden) */}
            <div
                data-mobile-zoom="true"
                className={`sm:hidden absolute bottom-4 right-4 z-40 flex items-center text-slate-100 touch-manipulation transition-all duration-500 ease-out ${isIdleHidden ? 'opacity-35 hover:opacity-100 translate-y-0' : 'opacity-90 translate-y-0'}`}
            >
                {renderZoomControls(true, false)}
            </div>

            {/* Desktop MiniMap + Zoom Pill */}
            <div
                data-ftue="minimap"
                onMouseEnter={() => onHoverChange?.(true)}
                onMouseLeave={() => onHoverChange?.(false)}
                className={`absolute bottom-4 right-4 z-40 flex-col items-end gap-1.5 text-slate-100 hidden sm:flex transition-all duration-500 ease-out ${isIdleHidden ? 'opacity-30 hover:opacity-100 translate-y-0' : 'opacity-100 translate-y-0'}`}
            >
                {/* Bottom Right Floating Zoom Pill Bar */}
                {renderZoomControls(false, true)}

            {/* MiniMap Container */}
            {!isCollapsed && (
                <div className="bg-slate-900/90 backdrop-blur-md p-1.5 rounded-xl border border-slate-700/80 shadow-2xl">
                    {/* Header: Compact Title, Note Count & Collapse Button */}
                    <div className="flex items-center justify-between px-1 mb-1 text-[9px] font-bold text-slate-400 uppercase tracking-wider gap-2">
                        <span className="flex items-center gap-1">
                            <Map className="w-3 h-3 text-amber-400" /> Canvas Map
                        </span>
                        <div className="flex items-center gap-1.5">
                            <span className="font-mono text-slate-500">{notes.length} notes</span>
                            <button
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    toggleCollapsed();
                                }}
                                title="Minimize Canvas Map"
                                className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                            >
                                <ChevronDown className="w-3 h-3" />
                            </button>
                        </div>
                    </div>

                    {/* MiniMap Viewport Box */}
                    <div
                        ref={mapRef}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        style={{ width: `${MINI_WIDTH}px`, height: `${MINI_HEIGHT}px` }}
                        className="relative bg-slate-950 rounded-lg border border-slate-800 overflow-hidden cursor-crosshair group touch-none select-none"
                    >
                        {notes.map((note) => {
                            const profile = COLOR_PROFILES[note.color] || COLOR_PROFILES.canary;
                            const nx = offsetX + (note.x - minX) * scale;
                            const ny = offsetY + (note.y - minY) * scale;
                            const nw = Math.max(4, note.width * scale);
                            const nh = Math.max(3, note.height * scale);

                            return (
                                <div
                                    key={note.id}
                                    style={{
                                        transform: `translate3d(${Math.round(nx)}px, ${Math.round(ny)}px, 0)`,
                                        width: `${nw}px`,
                                        height: `${nh}px`,
                                        backgroundColor: profile.bgHex,
                                        borderColor: profile.borderHex,
                                    }}
                                    className="absolute top-0 left-0 rounded-[1px] border opacity-80 group-hover:opacity-100 transition-opacity pointer-events-none"
                                />
                            );
                        })}

                        {stickers.map((sticker) => {
                            const sx = offsetX + (sticker.x - minX) * scale;
                            const sy = offsetY + (sticker.y - minY) * scale;
                            return (
                                <div
                                    key={`st-${sticker.id}`}
                                    style={{
                                        transform: `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0)`,
                                    }}
                                    className="absolute top-0 left-0 w-1.5 h-1.5 rounded-full bg-amber-300/80 pointer-events-none"
                                />
                            );
                        })}

                        {/* Current Viewport Focus Box (GPU Accelerated translate3d) */}
                        <div
                            style={{
                                transform: `translate3d(${Math.round(clampedLeft)}px, ${Math.round(clampedTop)}px, 0)`,
                                width: `${Math.round(viewportW)}px`,
                                height: `${Math.round(viewportH)}px`,
                                willChange: 'transform',
                            }}
                            className="absolute top-0 left-0 border-2 border-amber-400/90 bg-amber-400/10 rounded shadow-sm pointer-events-none transition-transform duration-75 ease-out"
                        >
                            <Eye className="w-2.5 h-2.5 text-amber-400 absolute top-0.5 left-0.5 opacity-60" />
                        </div>
                    </div>
                </div>
            )}
            </div>
        </>
    );
};
