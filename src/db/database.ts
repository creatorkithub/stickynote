import Dexie, { type Table } from 'dexie';
import type { StickyNote } from '../types/note';
import type { CanvasSticker } from '../types/sticker';

export class StickyNotesDatabase extends Dexie {
    stickynotes!: Table<StickyNote, number>;
    stickers!: Table<CanvasSticker, number>;

    constructor() {
        super('SaaSStickyNotesDB');

        // Schema definitions
        this.version(1).stores({
            stickynotes: '++id, text, richTextHtml, x, y, width, height, zIndex, color, isPinned, reminderTime, isReminderTriggered, updatedAt'
        });

        this.version(2).stores({
            stickynotes: '++id, text, richTextHtml, x, y, width, height, zIndex, color, isPinned, reminderTime, isReminderTriggered, updatedAt',
            stickers: '++id, badgeType, x, y, size, rotation, zIndex, updatedAt'
        });
    }
}

export const db = new StickyNotesDatabase();

export async function seedDefaultNotesIfEmpty() {
    const hasLaunchedBefore = localStorage.getItem('screenstickynote_has_launched');
    if (hasLaunchedBefore) return;

    localStorage.setItem('screenstickynote_has_launched', 'true');

    const count = await db.stickynotes.count();
    if (count === 0) {
        const now = Date.now();

        // Calculate dynamic layout based on user's current viewport display size
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1366;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
        const isMobile = vw < 640;

        const cx = vw / 2;
        const cy = vh / 2;

        const mobileNoteWidth = Math.min(300, Math.max(240, vw - 44));
        const mobileCenterX = Math.round((vw - mobileNoteWidth) / 2);
        const mobileStartY = 76;
        const isWideShortDesktop = vw >= 1024 && vh < 720;
        const desktopStartY = Math.max(76, Math.round(cy - (vh <= 800 ? 285 : 275)));
        const rowY = Math.max(88, Math.round(cy - 140));

        await db.stickynotes.bulkAdd([
            {
                text: "👋 Welcome to Screen Stickynote!\n\n• Drag notes anywhere on the infinite canvas\n• Left-click & hold to pan the canvas\n• Scroll mouse wheel to zoom in & out\n• PWA offline ready & tabs auto-synced!",
                richTextHtml: "<h2><b>👋 Welcome to Screen Stickynote!</b></h2><ul><li>Drag notes anywhere on the infinite canvas</li><li><b>Left-click &amp; hold</b> to pan the canvas</li><li>Scroll mouse wheel to zoom in &amp; out</li><li>PWA offline ready &amp; tabs auto-synced!</li></ul>",
                x: isMobile ? mobileCenterX : isWideShortDesktop ? Math.round(cx - 475) : Math.round(cx - 350),
                y: isMobile ? mobileStartY : isWideShortDesktop ? rowY - 8 : desktopStartY,
                width: isMobile ? mobileNoteWidth : 310,
                height: isMobile ? 275 : 275,
                zIndex: 1,
                color: 'canary',
                rotation: isMobile ? 0.8 : 1.0,
                isPinned: true,
                reminderTime: null,
                updatedAt: now
            },
            {
                text: "⚡ Real-time Matrix & Alarms\n\n• Debounced 150ms position auto-save\n• 6 Vibrant SaaS color profiles\n• Set alarm reminders with desktop push alerts\n• Export/Import JSON backups in utility bar",
                richTextHtml: "<h3><b>⚡ Real-time Matrix & Alarms</b></h3><ul><li>Debounced 150ms position auto-save</li><li>6 Vibrant SaaS color profiles</li><li>Set alarm reminders with desktop push alerts</li><li>Export/Import JSON backups in utility bar</li></ul>",
                x: isMobile ? mobileCenterX : isWideShortDesktop ? Math.round(cx - 138) : Math.round(cx + 35),
                y: isMobile ? mobileStartY + 295 : isWideShortDesktop ? rowY + 12 : desktopStartY + 18,
                width: isMobile ? mobileNoteWidth : 300,
                height: isMobile ? 265 : 265,
                zIndex: 2,
                color: 'mint',
                rotation: isMobile ? -0.8 : -1.2,
                isPinned: false,
                reminderTime: null,
                updatedAt: now + 1
            },
            {
                text: "🚀 Feature Checklist:\n\n[x] 3D Post-It Curl Shadow\n[x] Rich-text Formatting\n[x] Multi-tab Sync\n[x] JSON Data Portability",
                richTextHtml: "<h3><b>🚀 Feature Checklist</b></h3><ul class=\"checklist-list\"><li class=\"checked\"><b>3D Post-It Curl Shadow</b></li><li class=\"checked\"><b>Rich-text Formatting</b></li><li class=\"checked\"><b>Multi-tab Sync</b></li><li class=\"checked\"><b>JSON Data Portability</b></li></ul>",
                x: isMobile ? mobileCenterX : isWideShortDesktop ? Math.round(cx + 190) : Math.round(cx - 145),
                y: isMobile ? mobileStartY + 580 : isWideShortDesktop ? rowY - 4 : desktopStartY + 312,
                width: isMobile ? mobileNoteWidth : 285,
                height: isMobile ? 235 : 236,
                zIndex: 3,
                color: 'magenta',
                rotation: isMobile ? 0.6 : 0.7,
                isPinned: false,
                reminderTime: null,
                updatedAt: now + 2
            }
        ]);
    }
}
