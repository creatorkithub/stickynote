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

interface TextStyle {
    bold: boolean;
    italic: boolean;
    underline: boolean;
    strike: boolean;
    color?: string;
    bgColor?: string;
    fontSize: number;
}

interface InlineRun {
    kind: 'text';
    text: string;
    style: TextStyle;
}

interface BreakToken {
    kind: 'break';
}

type InlineToken = InlineRun | BreakToken;

type BlockItem =
    | { kind: 'text'; prefix?: 'bullet' | 'check' | 'checked' | string; fontSize: number; tokens: InlineToken[]; marginTop: number; marginBottom: number }
    | { kind: 'image'; src: string; marginTop: number; marginBottom: number }
    | { kind: 'audio'; marginTop: number; marginBottom: number };

function isVisibleBgColor(raw: string): boolean {
    if (!raw) return false;
    const normalized = raw.trim().toLowerCase();
    if (!normalized || normalized === 'transparent' || normalized === 'inherit' || normalized === 'initial') {
        return false;
    }
    if (normalized === 'rgba(0, 0, 0, 0)' || normalized === 'rgba(0,0,0,0)') {
        return false;
    }
    return true;
}

function buildFont(style: TextStyle): string {
    const italicPart = style.italic ? 'italic ' : '';
    const weightPart = style.bold ? '700 ' : '400 ';
    return `${italicPart}${weightPart}${style.fontSize}px Inter, system-ui, -apple-system, sans-serif`;
}

function collectInlineTokens(node: Node, baseStyle: TextStyle, out: InlineToken[]) {
    if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent || '';
        if (text) {
            out.push({ kind: 'text', text, style: baseStyle });
        }
        return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === 'br') {
        out.push({ kind: 'break' });
        return;
    }
    if (el.classList.contains('delete-media-btn') || tag === 'input' || tag === 'button') {
        return;
    }

    const nextStyle: TextStyle = { ...baseStyle };
    if (tag === 'b' || tag === 'strong') nextStyle.bold = true;
    if (tag === 'i' || tag === 'em') nextStyle.italic = true;
    if (tag === 'u') nextStyle.underline = true;
    if (tag === 's' || tag === 'strike' || tag === 'del') nextStyle.strike = true;
    if (tag === 'a') {
        nextStyle.underline = true;
        nextStyle.color = '#1d4ed8';
    }

    const inlineBg = el.style?.backgroundColor;
    if (inlineBg && isVisibleBgColor(inlineBg)) {
        nextStyle.bgColor = inlineBg;
    }
    const inlineDeco = el.style?.textDecoration || el.style?.textDecorationLine || '';
    if (inlineDeco.includes('line-through')) nextStyle.strike = true;
    if (inlineDeco.includes('underline')) nextStyle.underline = true;
    if (el.style?.fontWeight === 'bold' || Number(el.style?.fontWeight) >= 600) nextStyle.bold = true;
    if (el.style?.fontStyle === 'italic') nextStyle.italic = true;

    for (const child of Array.from(el.childNodes)) {
        collectInlineTokens(child, nextStyle, out);
    }
}

function parseNoteHtmlToBlocks(note: StickyNote): BlockItem[] {
    const blocks: BlockItem[] = [];
    const html = note.richTextHtml?.trim();

    if (!html) {
        const plain = note.text || '';
        if (!plain) return blocks;
        const lines = plain.replace(/\r\n/g, '\n').split('\n');
        for (const line of lines) {
            blocks.push({
                kind: 'text',
                fontSize: 14,
                tokens: [{ kind: 'text', text: line, style: { bold: false, italic: false, underline: false, strike: false, fontSize: 14 } }],
                marginTop: 0,
                marginBottom: line ? 4 : 6,
            });
        }
        return blocks;
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    const pushInlineBuffer = (tokens: InlineToken[], fontSize: number, marginBottom = 4) => {
        if (tokens.length === 0) return;
        const hasVisibleContent = tokens.some((t) => t.kind === 'break' || t.text.trim().length > 0);
        if (!hasVisibleContent) return;
        blocks.push({
            kind: 'text',
            fontSize,
            tokens,
            marginTop: 0,
            marginBottom,
        });
    };

    const visitChildren = (parent: Node) => {
        let inlineBuf: InlineToken[] = [];
        const flushInline = () => {
            if (inlineBuf.length > 0) {
                pushInlineBuffer(inlineBuf, 14, 4);
                inlineBuf = [];
            }
        };

        for (const child of Array.from(parent.childNodes)) {
            if (child.nodeType === Node.TEXT_NODE) {
                const text = child.textContent || '';
                if (text) {
                    inlineBuf.push({
                        kind: 'text',
                        text,
                        style: { bold: false, italic: false, underline: false, strike: false, fontSize: 14 },
                    });
                }
                continue;
            }
            if (child.nodeType !== Node.ELEMENT_NODE) continue;
            const el = child as HTMLElement;
            const tag = el.tagName.toLowerCase();

            if (el.classList.contains('media-wrapper')) {
                flushInline();
                const img = el.querySelector('img');
                const audio = el.querySelector('audio');
                if (img && img.src) {
                    blocks.push({ kind: 'image', src: img.src, marginTop: 6, marginBottom: 6 });
                } else if (audio) {
                    blocks.push({ kind: 'audio', marginTop: 6, marginBottom: 6 });
                }
                continue;
            }

            if (tag === 'img' && (el as HTMLImageElement).src) {
                flushInline();
                blocks.push({ kind: 'image', src: (el as HTMLImageElement).src, marginTop: 6, marginBottom: 6 });
                continue;
            }

            if (tag === 'audio') {
                flushInline();
                blocks.push({ kind: 'audio', marginTop: 6, marginBottom: 6 });
                continue;
            }

            if (tag === 'ul' || tag === 'ol') {
                flushInline();
                const isChecklist = tag === 'ul' && el.classList.contains('checklist-list');
                const isOrdered = tag === 'ol';
                const listItems = Array.from(el.children).filter((c) => c.tagName.toLowerCase() === 'li') as HTMLElement[];
                listItems.forEach((li, idx) => {
                    const isChecked = isChecklist && li.classList.contains('checked');
                    const tokens: InlineToken[] = [];
                    collectInlineTokens(
                        li,
                        { bold: false, italic: false, underline: false, strike: isChecked, fontSize: 14 },
                        tokens
                    );
                    blocks.push({
                        kind: 'text',
                        prefix: isChecklist ? (isChecked ? 'checked' : 'check') : isOrdered ? `${idx + 1}.` : 'bullet',
                        fontSize: 14,
                        tokens,
                        marginTop: 2,
                        marginBottom: 4,
                    });
                });
                continue;
            }

            if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
                flushInline();
                const fontSize = tag === 'h1' ? 19 : tag === 'h2' ? 17 : 15.5;
                const tokens: InlineToken[] = [];
                collectInlineTokens(
                    el,
                    { bold: true, italic: false, underline: false, strike: false, fontSize },
                    tokens
                );
                blocks.push({
                    kind: 'text',
                    fontSize,
                    tokens,
                    marginTop: blocks.length > 0 ? 6 : 0,
                    marginBottom: 6,
                });
                continue;
            }

            if (tag === 'p' || tag === 'div' || tag === 'blockquote') {
                const hasNestedBlock = Array.from(el.children).some((c) => {
                    const ct = c.tagName.toLowerCase();
                    return ct === 'div' || ct === 'p' || ct === 'ul' || ct === 'ol' || ct === 'h1' || ct === 'h2' || ct === 'h3' || ct === 'h4' || ct === 'img' || ct === 'audio' || c.classList.contains('media-wrapper');
                });
                flushInline();
                if (hasNestedBlock) {
                    visitChildren(el);
                } else {
                    const tokens: InlineToken[] = [];
                    collectInlineTokens(
                        el,
                        { bold: false, italic: false, underline: false, strike: false, fontSize: 14 },
                        tokens
                    );
                    if (tokens.length === 0) {
                        blocks.push({
                            kind: 'text',
                            fontSize: 14,
                            tokens: [],
                            marginTop: 0,
                            marginBottom: 8,
                        });
                    } else {
                        pushInlineBuffer(tokens, 14, 4);
                    }
                }
                continue;
            }

            if (tag === 'br') {
                inlineBuf.push({ kind: 'break' });
                continue;
            }

            collectInlineTokens(
                el,
                { bold: false, italic: false, underline: false, strike: false, fontSize: 14 },
                inlineBuf
            );
        }

        flushInline();
    };

    visitChildren(doc.body);
    return blocks;
}

interface LayoutSegment {
    text: string;
    style: TextStyle;
    width: number;
}

function wrapTokensIntoLines(
    ctx: CanvasRenderingContext2D,
    tokens: InlineToken[],
    maxWidth: number
): LayoutSegment[][] {
    const lines: LayoutSegment[][] = [[]];
    let currentLineWidth = 0;

    const pushSegment = (text: string, style: TextStyle) => {
        if (!text) return;
        ctx.font = buildFont(style);
        const w = ctx.measureText(text).width;
        const line = lines[lines.length - 1];
        line.push({ text, style, width: w });
        currentLineWidth += w;
    };

    const startNewLine = () => {
        lines.push([]);
        currentLineWidth = 0;
    };

    for (const token of tokens) {
        if (token.kind === 'break') {
            startNewLine();
            continue;
        }

        const normalized = token.text.replace(/\r\n/g, '\n');
        const subLines = normalized.split('\n');

        subLines.forEach((sub, sIdx) => {
            if (sIdx > 0) startNewLine();
            if (!sub) return;

            ctx.font = buildFont(token.style);
            // Split preserving whitespace so spacing between bold/normal words stays faithful
            const pieces = sub.match(/\S+|\s+/g) || [];
            for (const piece of pieces) {
                const isSpace = /^\s+$/.test(piece);
                if (isSpace) {
                    // Avoid leading whitespace right after wrap
                    if (currentLineWidth === 0) continue;
                    const spaceW = ctx.measureText(piece).width;
                    if (currentLineWidth + spaceW <= maxWidth) {
                        pushSegment(piece, token.style);
                    } else {
                        startNewLine();
                    }
                    continue;
                }

                const wordW = ctx.measureText(piece).width;
                if (currentLineWidth + wordW <= maxWidth) {
                    pushSegment(piece, token.style);
                } else if (wordW <= maxWidth) {
                    startNewLine();
                    pushSegment(piece, token.style);
                } else {
                    // Break long unbroken words / URLs
                    if (currentLineWidth > 0) startNewLine();
                    let chunk = '';
                    let chunkW = 0;
                    for (const ch of piece) {
                        const chW = ctx.measureText(ch).width;
                        if (chunkW + chW > maxWidth && chunk) {
                            pushSegment(chunk, token.style);
                            startNewLine();
                            chunk = ch;
                            chunkW = chW;
                        } else {
                            chunk += ch;
                            chunkW += chW;
                        }
                    }
                    if (chunk) pushSegment(chunk, token.style);
                }
            }
        });
    }

    return lines;
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
        const img = new Image();
        if (!src.startsWith('data:')) {
            img.crossOrigin = 'anonymous';
        }
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
    });
}

function slugifyFileName(raw: string): string {
    const cleaned = raw
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40);
    return cleaned || 'sticky-note';
}

export async function exportNoteToPng(note: StickyNote): Promise<void> {
    const profile = COLOR_PROFILES[note.color] || COLOR_PROFILES.canary;
    const noteW = Math.max(260, Math.round(note.width || 300));
    const minNoteH = Math.max(180, Math.round(note.height || 240));
    const headerH = 40;
    const bodyPadX = 16;
    const bodyPadTop = 14;
    const bodyPadBottom = 16;
    const outerPad = 32;
    const contentW = noteW - bodyPadX * 2;

    const blocks = parseNoteHtmlToBlocks(note);

    // Preload any embedded images before measuring height
    const loadedImages = new Map<string, HTMLImageElement | null>();
    await Promise.all(
        blocks
            .filter((b): b is Extract<BlockItem, { kind: 'image' }> => b.kind === 'image')
            .map(async (b) => {
                if (!loadedImages.has(b.src)) {
                    loadedImages.set(b.src, await loadImageSafe(b.src));
                }
            })
    );

    // Use a scratch context for accurate font measurement
    const measureCanvas = document.createElement('canvas');
    const mCtx = measureCanvas.getContext('2d');
    if (!mCtx) {
        throw new Error('Canvas 2D context is not available in this browser.');
    }

    type PreparedBlock =
        | { kind: 'text'; prefix?: string; fontSize: number; lineHeight: number; indent: number; lines: LayoutSegment[][]; marginTop: number; marginBottom: number }
        | { kind: 'image'; img: HTMLImageElement; drawW: number; drawH: number; marginTop: number; marginBottom: number }
        | { kind: 'audio'; drawH: number; marginTop: number; marginBottom: number };

    const prepared: PreparedBlock[] = [];
    let bodyHeight = bodyPadTop + bodyPadBottom;

    for (const block of blocks) {
        if (block.kind === 'image') {
            const img = loadedImages.get(block.src);
            if (!img || !img.naturalWidth || !img.naturalHeight) continue;
            const scale = Math.min(1, contentW / img.naturalWidth, 320 / img.naturalHeight);
            const drawW = Math.round(img.naturalWidth * scale);
            const drawH = Math.round(img.naturalHeight * scale);
            bodyHeight += block.marginTop + drawH + block.marginBottom;
            prepared.push({ kind: 'image', img, drawW, drawH, marginTop: block.marginTop, marginBottom: block.marginBottom });
            continue;
        }

        if (block.kind === 'audio') {
            const drawH = 34;
            bodyHeight += block.marginTop + drawH + block.marginBottom;
            prepared.push({ kind: 'audio', drawH, marginTop: block.marginTop, marginBottom: block.marginBottom });
            continue;
        }

        const indent = block.prefix === 'check' || block.prefix === 'checked'
            ? 24
            : block.prefix === 'bullet'
                ? 18
                : block.prefix
                    ? 22
                    : 0;
        const lineHeight = Math.round(block.fontSize * 1.48);
        const lines = block.tokens.length > 0
            ? wrapTokensIntoLines(mCtx, block.tokens, Math.max(80, contentW - indent))
            : [[]];
        const blockH = lines.length * lineHeight;
        bodyHeight += block.marginTop + blockH + block.marginBottom;
        prepared.push({
            kind: 'text',
            prefix: block.prefix,
            fontSize: block.fontSize,
            lineHeight,
            indent,
            lines,
            marginTop: block.marginTop,
            marginBottom: block.marginBottom,
        });
    }

    const alarmTimestamp = note.reminderTime ? new Date(note.reminderTime).getTime() : NaN;
    const hasValidAlarm = !Number.isNaN(alarmTimestamp);
    const footerH = hasValidAlarm ? 28 : 0;

    const noteH = Math.min(3000, Math.max(minNoteH, headerH + bodyHeight + footerH));
    const canvasW = noteW + outerPad * 2;
    const canvasH = noteH + outerPad * 2;
    const pixelRatio = canvasW * canvasH > 4_000_000 ? 1 : 2;

    const canvas = document.createElement('canvas');
    canvas.width = canvasW * pixelRatio;
    canvas.height = canvasH * pixelRatio;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        throw new Error('Canvas 2D context is not available in this browser.');
    }

    ctx.scale(pixelRatio, pixelRatio);
    ctx.translate(outerPad, outerPad);

    // Floating note shadow
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetX = 4;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = profile.bgHex;
    roundRectPath(ctx, 0, 0, noteW, noteH, 8);
    ctx.fill();
    ctx.restore();

    // Clip inner note contents
    ctx.save();
    roundRectPath(ctx, 0, 0, noteW, noteH, 8);
    ctx.clip();

    // Header bar
    ctx.fillStyle = profile.headerHex;
    ctx.fillRect(0, 0, noteW, headerH);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
    ctx.fillRect(0, headerH - 1, noteW, 1);

    // Header icon (lock if pinned, subtle 6-dot grip otherwise)
    if (note.isPinned) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
        roundRectPath(ctx, 12, 10, 20, 20, 5);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(22, 18.2, 3.2, Math.PI, 0, false);
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        roundRectPath(ctx, 17.5, 18.2, 9, 7.2, 1.5);
        ctx.fill();
    } else {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
        for (let r = 0; r < 2; r++) {
            for (let c = 0; c < 3; c++) {
                ctx.beginPath();
                ctx.arc(14 + c * 4.5, 17.5 + r * 5, 1.3, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }

    // Header title
    const titleText = (note.title || 'POST-IT').toUpperCase();
    const titleX = note.isPinned ? 39 : 34;
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 12px Inter, system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(titleText, titleX, headerH / 2, noteW - titleX - 16);

    // Render body blocks
    let cursorY = headerH + bodyPadTop;
    const maxBodyY = noteH - footerH - 8;

    for (const block of prepared) {
        cursorY += block.marginTop;
        if (cursorY > maxBodyY) break;

        if (block.kind === 'image') {
            ctx.save();
            roundRectPath(ctx, bodyPadX, cursorY, block.drawW, block.drawH, 6);
            ctx.clip();
            ctx.drawImage(block.img, bodyPadX, cursorY, block.drawW, block.drawH);
            ctx.restore();
            ctx.strokeStyle = 'rgba(0,0,0,0.12)';
            ctx.lineWidth = 1;
            roundRectPath(ctx, bodyPadX, cursorY, block.drawW, block.drawH, 6);
            ctx.stroke();
            cursorY += block.drawH + block.marginBottom;
            continue;
        }

        if (block.kind === 'audio') {
            ctx.fillStyle = 'rgba(0,0,0,0.08)';
            roundRectPath(ctx, bodyPadX, cursorY, Math.min(contentW, 200), block.drawH, 8);
            ctx.fill();
            ctx.fillStyle = profile.textHex;
            ctx.font = '600 12px Inter, system-ui, sans-serif';
            ctx.textBaseline = 'middle';
            ctx.fillText('▶  Audio attachment', bodyPadX + 12, cursorY + block.drawH / 2);
            cursorY += block.drawH + block.marginBottom;
            continue;
        }

        // Prefix (bullet, number, or circle-tick checkbox)
        if (block.prefix === 'bullet') {
            ctx.fillStyle = profile.textHex;
            ctx.beginPath();
            ctx.arc(bodyPadX + 6, cursorY + block.lineHeight / 2, 2.5, 0, Math.PI * 2);
            ctx.fill();
        } else if (block.prefix === 'check' || block.prefix === 'checked') {
            const cx = bodyPadX + 8.5;
            const cy = cursorY + block.lineHeight / 2;
            const radius = 8;
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            if (block.prefix === 'checked') {
                ctx.fillStyle = '#10b981';
                ctx.fill();
                ctx.strokeStyle = '#059669';
                ctx.lineWidth = 1.6;
                ctx.stroke();
                // Vector checkmark
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 2;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.beginPath();
                ctx.moveTo(cx - 3.6, cy + 0.2);
                ctx.lineTo(cx - 1.1, cy + 2.8);
                ctx.lineTo(cx + 3.8, cy - 2.6);
                ctx.stroke();
            } else {
                ctx.fillStyle = 'rgba(255,255,255,0.6)';
                ctx.fill();
                ctx.strokeStyle = 'rgba(0,0,0,0.4)';
                ctx.lineWidth = 1.8;
                ctx.stroke();
            }
        } else if (block.prefix) {
            ctx.fillStyle = profile.textHex;
            ctx.font = `600 ${block.fontSize}px Inter, system-ui, sans-serif`;
            ctx.textBaseline = 'middle';
            ctx.fillText(block.prefix, bodyPadX, cursorY + block.lineHeight / 2);
        }

        // Draw wrapped styled lines
        for (const line of block.lines) {
            if (cursorY + block.lineHeight > maxBodyY + 4) break;
            let cursorX = bodyPadX + block.indent;
            const midY = cursorY + block.lineHeight / 2;

            for (const seg of line) {
                if (seg.style.bgColor) {
                    ctx.fillStyle = seg.style.bgColor;
                    const padY = Math.round((block.lineHeight - seg.style.fontSize) / 2) - 1;
                    ctx.fillRect(cursorX, cursorY + Math.max(0, padY), seg.width, seg.style.fontSize + 3);
                }

                ctx.font = buildFont(seg.style);
                ctx.fillStyle = seg.style.color || profile.textHex;
                ctx.textBaseline = 'middle';
                ctx.fillText(seg.text, cursorX, midY);

                if (seg.style.underline) {
                    ctx.strokeStyle = seg.style.color || profile.textHex;
                    ctx.lineWidth = 1.1;
                    const uy = midY + seg.style.fontSize * 0.44;
                    ctx.beginPath();
                    ctx.moveTo(cursorX, uy);
                    ctx.lineTo(cursorX + seg.width, uy);
                    ctx.stroke();
                }

                if (seg.style.strike) {
                    ctx.strokeStyle = seg.style.color || profile.textHex;
                    ctx.lineWidth = 1.4;
                    ctx.beginPath();
                    ctx.moveTo(cursorX, midY + 0.5);
                    ctx.lineTo(cursorX + seg.width, midY + 0.5);
                    ctx.stroke();
                }

                cursorX += seg.width;
            }

            cursorY += block.lineHeight;
        }

        cursorY += block.marginBottom;
    }

    // Optional reminder timestamp strip at bottom
    if (hasValidAlarm) {
        ctx.fillStyle = 'rgba(0,0,0,0.06)';
        ctx.fillRect(0, noteH - footerH, noteW, footerH);
        ctx.fillStyle = profile.textHex;
        ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
        ctx.textBaseline = 'middle';
        const alarmLabel = new Date(alarmTimestamp).toLocaleString([], {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
        ctx.fillText(`Reminder: ${alarmLabel}`, bodyPadX, noteH - footerH / 2);
    }

    ctx.restore();

    // Crisp subtle border around card
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, 0, 0, noteW, noteH, 8);
    ctx.stroke();

    const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!blob) {
        throw new Error('Could not encode sticky note image as PNG.');
    }

    const url = URL.createObjectURL(blob);
    const slug = slugifyFileName(note.title || note.text.split('\n')[0] || 'sticky-note');
    const datePart = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-${datePart}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
