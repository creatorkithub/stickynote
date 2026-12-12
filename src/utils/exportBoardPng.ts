import type { StickyNote } from '../types/note';
import type { CanvasSticker } from '../types/sticker';
import { COLOR_PROFILES } from '../constants/palettes';
import { BADGE_DEFINITIONS } from '../types/sticker';

function roundRectPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
}

function wrapTextLines(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number
): string[] {
    const rawLines = text.replace(/\r\n/g, '\n').split('\n');
    const lines: string[] = [];

    for (const rawLine of rawLines) {
        if (!rawLine.trim()) {
            lines.push('');
            continue;
        }
        const words = rawLine.split(/\s+/);
        let current = '';
        for (const word of words) {
            const candidate = current ? `${current} ${word}` : word;
            if (ctx.measureText(candidate).width <= maxWidth) {
                current = candidate;
            } else {
                if (current) lines.push(current);
                // Break long unbroken tokens (such as URLs)
                if (ctx.measureText(word).width > maxWidth) {
                    let chunk = '';
                    for (const ch of word) {
                        if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
                            lines.push(chunk);
                            chunk = ch;
                        } else {
                            chunk += ch;
                        }
                    }
                    current = chunk;
                } else {
                    current = word;
                }
            }
        }
        if (current) lines.push(current);
    }

    return lines;
}

export async function exportBoardToPng(
    notes: StickyNote[],
    stickers: CanvasSticker[]
): Promise<void> {
    if (notes.length === 0 && stickers.length === 0) {
        throw new Error('Board is empty — add a note or sticker before exporting PNG.');
    }

    const padding = 56;
    const itemBounds = [
        ...notes.map((n) => ({
            x: n.x,
            y: n.y,
            w: n.width || 300,
            h: n.isCollapsed ? 42 : (n.height || 250),
        })),
        ...stickers.map((s) => ({
            x: s.x,
            y: s.y,
            w: s.size || 58,
            h: s.size || 58,
        })),
    ];

    const minX = Math.min(...itemBounds.map((b) => b.x)) - padding;
    const minY = Math.min(...itemBounds.map((b) => b.y)) - padding;
    const maxX = Math.max(...itemBounds.map((b) => b.x + b.w)) + padding;
    const maxY = Math.max(...itemBounds.map((b) => b.y + b.h)) + padding;

    const width = Math.max(400, Math.min(4800, Math.ceil(maxX - minX)));
    const height = Math.max(300, Math.min(4800, Math.ceil(maxY - minY)));
    const pixelRatio = width * height > 4_000_000 ? 1 : 2;

    const canvas = document.createElement('canvas');
    canvas.width = width * pixelRatio;
    canvas.height = height * pixelRatio;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        throw new Error('Canvas 2D context is not available in this browser.');
    }

    ctx.scale(pixelRatio, pixelRatio);

    // Background & dot grid matching notice-board theme
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    const grid = 24;
    const startGx = ((-minX % grid) + grid) % grid;
    const startGy = ((-minY % grid) + grid) % grid;
    for (let gx = startGx; gx < width; gx += grid) {
        for (let gy = startGy; gy < height; gy += grid) {
            ctx.beginPath();
            ctx.arc(gx, gy, 1.1, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    type DrawItem =
        | { kind: 'note'; z: number; note: StickyNote }
        | { kind: 'sticker'; z: number; sticker: CanvasSticker };

    const items: DrawItem[] = [
        ...notes.map((note) => ({ kind: 'note' as const, z: note.zIndex || 0, note })),
        ...stickers.map((sticker) => ({ kind: 'sticker' as const, z: sticker.zIndex || 0, sticker })),
    ].sort((a, b) => a.z - b.z);

    for (const item of items) {
        if (item.kind === 'note') {
            const n = item.note;
            const profile = COLOR_PROFILES[n.color] || COLOR_PROFILES.canary;
            const w = n.width || 300;
            const h = n.isCollapsed ? 40 : (n.height || 250);
            const cx = n.x - minX + w / 2;
            const cy = n.y - minY + h / 2;

            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(((n.rotation || 0) * Math.PI) / 180);
            ctx.translate(-w / 2, -h / 2);

            // Drop shadow
            ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
            ctx.shadowBlur = 16;
            ctx.shadowOffsetX = 4;
            ctx.shadowOffsetY = 6;

            // Note body
            ctx.fillStyle = profile.bgHex;
            roundRectPath(ctx, 0, 0, w, h, 6);
            ctx.fill();

            // Clear shadow for crisp inner elements
            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 0;

            // Header bar
            ctx.save();
            roundRectPath(ctx, 0, 0, w, h, 6);
            ctx.clip();

            const headerH = 36;
            ctx.fillStyle = profile.headerHex;
            ctx.fillRect(0, 0, w, headerH);
            ctx.fillStyle = 'rgba(0,0,0,0.1)';
            ctx.fillRect(0, headerH - 1, w, 1);

            // Header badge (lock or grip) + title
            ctx.fillStyle = '#0f172a';
            ctx.font = '700 11px Inter, system-ui, sans-serif';
            ctx.textBaseline = 'middle';
            const titleText = (n.title || 'POST-IT').toUpperCase();
            const titleStartX = n.isPinned ? 30 : 14;
            if (n.isPinned) {
                ctx.fillStyle = 'rgba(0,0,0,0.14)';
                roundRectPath(ctx, 10, 9, 16, 18, 4);
                ctx.fill();
                ctx.fillStyle = '#0f172a';
                ctx.font = '700 10px Inter, system-ui, sans-serif';
                ctx.fillText('🔒', 12, 19);
                ctx.font = '700 11px Inter, system-ui, sans-serif';
            }
            ctx.fillText(titleText, titleStartX, headerH / 2, w - titleStartX - 16);

            // Body text
            if (!n.isCollapsed && n.text) {
                ctx.fillStyle = profile.textHex;
                ctx.font = '400 13px Inter, system-ui, sans-serif';
                ctx.textBaseline = 'top';
                const lines = wrapTextLines(ctx, n.text, w - 28);
                let cursorY = headerH + 12;
                const lineHeight = 19;
                for (const line of lines) {
                    if (cursorY + lineHeight > h - 10) break;
                    ctx.fillText(line, 14, cursorY);
                    cursorY += lineHeight;
                }
            }

            ctx.restore();
            ctx.restore();
        } else {
            const s = item.sticker;
            const def = BADGE_DEFINITIONS[s.badgeType] || BADGE_DEFINITIONS.check;
            const size = s.size || 58;
            const cx = s.x - minX + size / 2;
            const cy = s.y - minY + size / 2;

            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(((s.rotation || 0) * Math.PI) / 180);

            ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
            ctx.shadowBlur = 10;
            ctx.shadowOffsetY = 4;

            if (!def.isArrow) {
                ctx.fillStyle = def.bgHex;
                ctx.beginPath();
                ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
                ctx.fill();
                ctx.lineWidth = 2;
                ctx.strokeStyle = 'rgba(255,255,255,0.65)';
                ctx.stroke();
            }

            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;

            const iconScale = (size * 0.56) / 24;
            ctx.save();
            ctx.scale(iconScale, iconScale);
            ctx.translate(-12, -12);
            ctx.fillStyle = def.isArrow ? def.bgHex : def.textHex;
            try {
                const p = new Path2D(def.iconSvg);
                ctx.fill(p);
            } catch {
                // Fallback dot if Path2D fails
                ctx.beginPath();
                ctx.arc(12, 12, 5, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
            ctx.restore();
        }
    }

    const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!blob) {
        throw new Error('Could not encode board image as PNG.');
    }

    const url = URL.createObjectURL(blob);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const a = document.createElement('a');
    a.href = url;
    a.download = `screen-stickynote-${timestamp}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
