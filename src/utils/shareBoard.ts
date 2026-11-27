import type { StickyNote, ColorPaletteId } from '../types/note';
import type { CanvasSticker, StickerBadgeType } from '../types/sticker';
import { COLOR_PROFILES } from '../constants/palettes';
import { BADGE_DEFINITIONS } from '../types/sticker';

interface CompactNote {
    tt?: string;
    t: string;
    h?: string;
    x: number;
    y: number;
    w: number;
    ht: number;
    z: number;
    c: ColorPaletteId;
    r: number;
    p?: 1;
}

interface CompactSticker {
    b: StickerBadgeType;
    x: number;
    y: number;
    s: number;
    r: number;
    z: number;
}

interface CompactSharePayload {
    v: 1;
    n: CompactNote[];
    s?: CompactSticker[];
}

export interface ShareEncodeResult {
    url: string;
    hashLength: number;
    omittedMediaCount: number;
    tooLarge: boolean;
}

export interface DecodedSharedBoard {
    notes: StickyNote[];
    stickers: CanvasSticker[];
}

const SHARE_HASH_PREFIX = '#share=';
const SAFE_URL_LIMIT = 16000;

function toBase64Url(bytes: Uint8Array): string {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        const chunk = bytes.subarray(i, i + chunkSize);
        binary += String.fromCharCode(...chunk);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
    const base64 = str.replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (base64.length % 4)) % 4;
    const padded = base64 + '='.repeat(padLength);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

async function compressString(input: string): Promise<{ mode: 'g' | 'r'; bytes: Uint8Array }> {
    const rawBytes = new TextEncoder().encode(input);
    if (typeof CompressionStream === 'undefined') {
        return { mode: 'r', bytes: rawBytes };
    }

    const stream = new Blob([rawBytes]).stream().pipeThrough(new CompressionStream('gzip'));
    const compressedBuffer = await new Response(stream).arrayBuffer();
    return { mode: 'g', bytes: new Uint8Array(compressedBuffer) };
}

async function decompressBytes(mode: string, bytes: Uint8Array): Promise<string> {
    if (mode === 'r') {
        return new TextDecoder().decode(bytes);
    }
    if (mode === 'g') {
        if (typeof DecompressionStream === 'undefined') {
            throw new Error('This browser cannot decompress gzipped share links.');
        }
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('gzip'));
        const text = await new Response(stream).text();
        return text;
    }
    throw new Error('Unsupported share link format.');
}

function stripEmbeddedMediaFromHtml(html: string): { html: string; omittedCount: number } {
    if (!html) return { html: '', omittedCount: 0 };

    let omittedCount = 0;
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    const mediaWrappers = doc.body.querySelectorAll('.media-wrapper');
    mediaWrappers.forEach((wrapper) => {
        const hasAudio = !!wrapper.querySelector('audio');
        const hasImg = !!wrapper.querySelector('img');
        if (hasAudio || hasImg) {
            omittedCount += 1;
            const placeholder = doc.createElement('span');
            placeholder.textContent = hasAudio ? ' [Audio omitted in share link] ' : ' [Image omitted in share link] ';
            placeholder.setAttribute('style', 'opacity:0.7;font-style:italic;font-size:12px;');
            wrapper.replaceWith(placeholder);
        }
    });

    // Catch any standalone base64 img/audio tags not wrapped in .media-wrapper
    doc.body.querySelectorAll('img, audio').forEach((el) => {
        const src = el.getAttribute('src') || '';
        if (src.startsWith('data:')) {
            omittedCount += 1;
            const placeholder = doc.createElement('span');
            placeholder.textContent = el.tagName === 'AUDIO' ? ' [Audio omitted in share link] ' : ' [Image omitted in share link] ';
            placeholder.setAttribute('style', 'opacity:0.7;font-style:italic;font-size:12px;');
            el.replaceWith(placeholder);
        }
    });

    return { html: doc.body.innerHTML, omittedCount };
}

function sanitizeSharedHtml(html: string): string {
    if (!html) return '';
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    doc.body.querySelectorAll('script, iframe, object, embed, link, meta, style').forEach((el) => el.remove());
    doc.body.querySelectorAll('*').forEach((el) => {
        for (const attr of Array.from(el.attributes)) {
            const name = attr.name.toLowerCase();
            const val = attr.value.trim().toLowerCase();
            if (name.startsWith('on')) {
                el.removeAttribute(attr.name);
            } else if ((name === 'href' || name === 'src') && val.startsWith('javascript:')) {
                el.removeAttribute(attr.name);
            }
        }
    });

    return doc.body.innerHTML;
}

export async function encodeSharedBoard(
    notes: StickyNote[],
    stickers: CanvasSticker[]
): Promise<ShareEncodeResult> {
    let omittedMediaCount = 0;

    const compactNotes: CompactNote[] = notes.map((n) => {
        const stripped = n.richTextHtml
            ? stripEmbeddedMediaFromHtml(n.richTextHtml)
            : { html: '', omittedCount: 0 };
        omittedMediaCount += stripped.omittedCount;

        const compact: CompactNote = {
            t: n.text || '',
            x: Math.round(n.x),
            y: Math.round(n.y),
            w: Math.round(n.width || 300),
            ht: Math.round(n.height || 250),
            z: Math.round(n.zIndex || 1),
            c: n.color in COLOR_PROFILES ? n.color : 'canary',
            r: Number((n.rotation || 0).toFixed(1)),
        };

        if (n.title) compact.tt = n.title;
        if (stripped.html) compact.h = stripped.html;
        if (n.isPinned) compact.p = 1;

        return compact;
    });

    const compactStickers: CompactSticker[] = stickers.map((s) => ({
        b: s.badgeType in BADGE_DEFINITIONS ? s.badgeType : 'check',
        x: Math.round(s.x),
        y: Math.round(s.y),
        s: Math.round(s.size || 58),
        r: Number((s.rotation || 0).toFixed(1)),
        z: Math.round(s.zIndex || 1),
    }));

    const payload: CompactSharePayload = {
        v: 1,
        n: compactNotes,
        ...(compactStickers.length > 0 ? { s: compactStickers } : {}),
    };

    const json = JSON.stringify(payload);
    const { mode, bytes } = await compressString(json);
    const encoded = toBase64Url(bytes);
    const hash = `${SHARE_HASH_PREFIX}${mode}.${encoded}`;
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    const url = `${baseUrl}${hash}`;

    return {
        url,
        hashLength: hash.length,
        omittedMediaCount,
        tooLarge: url.length > SAFE_URL_LIMIT,
    };
}

export async function decodeSharedBoardFromHash(hash: string): Promise<DecodedSharedBoard | null> {
    if (!hash || !hash.startsWith(SHARE_HASH_PREFIX)) return null;

    const raw = hash.slice(SHARE_HASH_PREFIX.length);
    const dotIdx = raw.indexOf('.');
    if (dotIdx <= 0) return null;

    const mode = raw.slice(0, dotIdx);
    const payloadStr = raw.slice(dotIdx + 1);
    if (!payloadStr) return null;

    const bytes = fromBase64Url(payloadStr);
    const json = await decompressBytes(mode, bytes);
    const parsed = JSON.parse(json) as CompactSharePayload;

    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.n)) {
        throw new Error('Invalid shared board payload.');
    }

    const now = Date.now();

    const notes: StickyNote[] = parsed.n.map((item, idx) => ({
        id: idx + 1,
        title: typeof item.tt === 'string' ? item.tt : undefined,
        text: typeof item.t === 'string' ? item.t : '',
        richTextHtml: typeof item.h === 'string' ? sanitizeSharedHtml(item.h) : undefined,
        x: typeof item.x === 'number' && Number.isFinite(item.x) ? item.x : 100 + idx * 24,
        y: typeof item.y === 'number' && Number.isFinite(item.y) ? item.y : 100 + idx * 24,
        width: typeof item.w === 'number' && Number.isFinite(item.w) ? Math.max(180, item.w) : 300,
        height: typeof item.ht === 'number' && Number.isFinite(item.ht) ? Math.max(140, item.ht) : 250,
        zIndex: typeof item.z === 'number' && Number.isFinite(item.z) ? item.z : idx + 1,
        color: item.c in COLOR_PROFILES ? item.c : 'canary',
        rotation: typeof item.r === 'number' && Number.isFinite(item.r) ? item.r : 0,
        isPinned: item.p === 1,
        reminderTime: null,
        isReminderTriggered: false,
        updatedAt: now + idx,
    }));

    const stickers: CanvasSticker[] = Array.isArray(parsed.s)
        ? parsed.s.map((item, idx) => ({
            id: idx + 1,
            badgeType: item.b in BADGE_DEFINITIONS ? item.b : 'check',
            x: typeof item.x === 'number' && Number.isFinite(item.x) ? item.x : 120 + idx * 20,
            y: typeof item.y === 'number' && Number.isFinite(item.y) ? item.y : 120 + idx * 20,
            size: typeof item.s === 'number' && Number.isFinite(item.s) ? Math.max(32, item.s) : 58,
            rotation: typeof item.r === 'number' && Number.isFinite(item.r) ? item.r : 0,
            zIndex: typeof item.z === 'number' && Number.isFinite(item.z) ? item.z : idx + 1,
            updatedAt: now + idx,
        }))
        : [];

    return { notes, stickers };
}
