import React, { useEffect, useState } from 'react';
import {
    ArrowLeft,
    ArrowUpRight,
    BellRing,
    CheckCircle2,
    Code2,
    Download,
    Globe,
    Grid,
    Image as ImageIcon,
    Info,
    LayoutTemplate,
    Link2,
    Monitor,
    Palette,
    Pin,
    ShieldCheck,
    WifiOff,
    Zap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageLayout } from '../components/PageLayout';
import { useSEO } from '../hooks/useSEO';

const WINDOWS_APP_SCHEMA = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Screen Stickynote',
    operatingSystem: 'Windows 10, Windows 11',
    applicationCategory: 'ProductivityApplication',
    softwareVersion: '1.2',
    fileSize: '49MB',
    isAccessibleForFree: true,
    url: 'https://screenstickynote.com/download/',
    downloadUrl: 'https://pub-8faf7ac3f9aa408e9e6bac3c218957da.r2.dev/ScreenStickyNote_Setup.exe',
    installUrl: 'https://apps.microsoft.com/store/detail/9PL2QLTGZD9V?cid=DevShareMCLPCB',
    description:
        'Download Screen Stickynote for Windows 10 & 11. Floating desktop sticky notes with rich text, reminders, system tray integration, and 100% offline storage.',
    publisher: {
        '@type': 'Organization',
        name: 'Kamaksi',
    },
    offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
    },
});

const SETUP_DOWNLOAD_URL =
    'https://pub-8faf7ac3f9aa408e9e6bac3c218957da.r2.dev/ScreenStickyNote_Setup.exe';
const MS_STORE_URL =
    'https://apps.microsoft.com/store/detail/9PL2QLTGZD9V?cid=DevShareMCLPCB';

const MicrosoftStoreIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
    <svg
        viewBox="0 0 24 24"
        className={className}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
    >
        <path
            d="M8.5 6V5a3.5 3.5 0 0 1 7 0v1"
            stroke="#CBD5E1"
            strokeWidth="1.6"
            strokeLinecap="round"
        />
        <rect x="3" y="6" width="18" height="15" rx="3" fill="#F8FAFC" fillOpacity="0.12" stroke="#E2E8F0" strokeWidth="1.2" />
        <rect x="7" y="9.5" width="4.4" height="4.4" rx="0.5" fill="#F25022" />
        <rect x="12.6" y="9.5" width="4.4" height="4.4" rx="0.5" fill="#7FBA00" />
        <rect x="7" y="15.1" width="4.4" height="4.4" rx="0.5" fill="#00A4EF" />
        <rect x="12.6" y="15.1" width="4.4" height="4.4" rx="0.5" fill="#FFB900" />
    </svg>
);

const FEATURES = [
    {
        icon: LayoutTemplate,
        title: 'Floating Notes',
        description: 'Create standalone, borderless sticky notes placed anywhere on your desktop screen.',
        iconColor: 'text-emerald-400',
        iconBg: 'bg-emerald-500/10',
        hoverBorder: 'hover:border-emerald-500/30',
    },
    {
        icon: Grid,
        title: 'Central Dashboard',
        description: 'Sleek management UI to sort, view, and search through all active and hidden notes.',
        iconColor: 'text-sky-400',
        iconBg: 'bg-sky-500/10',
        hoverBorder: 'hover:border-sky-500/30',
    },
    {
        icon: Code2,
        title: 'Rich Text Editing',
        description: 'Supports keyboard shortcuts, bold, italics, bulleted lists, and numbered lists.',
        iconColor: 'text-indigo-400',
        iconBg: 'bg-indigo-500/10',
        hoverBorder: 'hover:border-indigo-500/30',
    },
    {
        icon: ImageIcon,
        title: 'Image Handling',
        description: 'Intuitive paste or drag-and-drop support for images with automatic scaling.',
        iconColor: 'text-amber-400',
        iconBg: 'bg-amber-500/10',
        hoverBorder: 'hover:border-amber-500/30',
    },
    {
        icon: Link2,
        title: 'Smart URLs',
        description: 'Web links are automatically recognized, highlighted, and directly clickable.',
        iconColor: 'text-blue-400',
        iconBg: 'bg-blue-500/10',
        hoverBorder: 'hover:border-blue-500/30',
    },
    {
        icon: Palette,
        title: 'Beautiful Themes',
        description: 'Dynamic predefined palettes mapped cleanly for headers, backgrounds, and borders.',
        iconColor: 'text-rose-400',
        iconBg: 'bg-rose-500/10',
        hoverBorder: 'hover:border-rose-500/30',
    },
    {
        icon: Pin,
        title: 'Always on Top',
        description: 'Pin important notes over active windows or hide them out of sight with one click.',
        iconColor: 'text-fuchsia-400',
        iconBg: 'bg-fuchsia-500/10',
        hoverBorder: 'hover:border-fuchsia-500/30',
    },
    {
        icon: BellRing,
        title: 'Reminders & Alarms',
        description: 'Organize notes with tags and attach active reminder alarms so nothing slips past you.',
        iconColor: 'text-orange-400',
        iconBg: 'bg-orange-500/10',
        hoverBorder: 'hover:border-orange-500/30',
    },
    {
        icon: Monitor,
        title: 'System Tray & Startup',
        description: 'Runs quietly in your Windows tray with quick access and optional launch at startup.',
        iconColor: 'text-teal-400',
        iconBg: 'bg-teal-500/10',
        hoverBorder: 'hover:border-teal-500/30',
    },
];

export const DownloadPage: React.FC = () => {
    const [downloadStarted, setDownloadStarted] = useState(false);

    const seoElement = useSEO({
        title: 'Download Screen Stickynote for Windows | Offline Desktop App',
        description:
            'Download Screen Stickynote for Windows 10 & 11. Floating desktop sticky notes with rich text, reminders, system tray integration, and 100% offline storage.',
        canonicalUrl: 'https://screenstickynote.com/download/',
        imageUrl: 'https://screenstickynote.com/og-image.jpg',
        schemaData: WINDOWS_APP_SCHEMA,
    });

    useEffect(() => {
        // If the user navigated here client-side from a page where Adsterra was already injected,
        // perform a clean one-time reload so /download/ loads completely ad-free.
        if (document.querySelector('script[src*="bauval.org"]')) {
            window.location.replace(window.location.href);
        }
    }, []);

    const handleDirectDownload = () => {
        setDownloadStarted(true);
    };

    const renderCtaGroup = (showSubtitles = true) => (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-4 w-full max-w-xl mx-auto">
            {/* Direct Setup Installer */}
            <a
                href={SETUP_DOWNLOAD_URL}
                download="ScreenStickyNote_Setup.exe"
                onClick={handleDirectDownload}
                className="group relative inline-flex items-center justify-center gap-3 bg-amber-500 hover:bg-amber-400 text-slate-950 px-6 rounded-2xl font-bold shadow-[0_0_24px_rgba(245,158,11,0.28)] hover:shadow-[0_0_32px_rgba(251,191,36,0.42)] transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 w-full sm:flex-1 h-[62px]"
            >
                <Download className="w-5 h-5 stroke-[2.5] shrink-0 transition-transform duration-200 group-hover:translate-y-0.5" aria-hidden="true" />
                <span className="flex flex-col items-start leading-tight text-left">
                    <span className="text-[15px] font-extrabold">Download Setup (.exe)</span>
                    {showSubtitles && (
                        <span className="text-[11px] font-semibold text-slate-950/75">
                            Direct installer &bull; ~49 MB
                        </span>
                    )}
                </span>
            </a>

            {/* Divider */}
            <div className="hidden sm:flex items-center justify-center shrink-0" aria-hidden="true">
                <span className="h-9 w-px bg-slate-800" />
            </div>
            <div className="sm:hidden text-slate-500 font-bold text-[11px] uppercase tracking-widest flex items-center gap-3 w-full">
                <span className="h-px bg-slate-800 flex-1" />
                OR
                <span className="h-px bg-slate-800 flex-1" />
            </div>

            {/* Microsoft Store */}
            <a
                href={MS_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Download Screen Stickynote from the Microsoft Store (opens in a new tab)"
                className="group inline-flex items-center justify-center gap-3 bg-slate-900/90 hover:bg-slate-800/90 text-slate-100 px-6 rounded-2xl border border-slate-700/80 hover:border-slate-500 shadow-lg shadow-black/30 transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 w-full sm:flex-1 h-[62px]"
            >
                <MicrosoftStoreIcon className="w-6 h-6 shrink-0" />
                <span className="flex flex-col items-start leading-tight text-left">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                        Get it from
                    </span>
                    <span className="text-[15px] font-bold text-slate-100 flex items-center gap-1">
                        Microsoft Store
                        <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                    </span>
                </span>
            </a>
        </div>
    );

    return (
        <PageLayout>
            {seoElement}
            <main className="flex-1 max-w-6xl mx-auto w-full px-6 py-8 md:py-12 flex flex-col items-center animate-in fade-in duration-500">
                {/* Top Navigation Bar */}
                <div className="w-full mb-8 md:mb-10 flex items-center justify-between gap-4">
                    <Link
                        to="/"
                        className="inline-flex items-center gap-2 text-slate-300 hover:text-amber-400 font-semibold text-sm transition-colors bg-slate-900/80 hover:bg-slate-900 px-4 py-2 rounded-full border border-slate-800 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                    >
                        <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Back to Home
                    </Link>

                    <Link
                        to="/"
                        className="hidden sm:inline-flex items-center gap-1.5 text-slate-400 hover:text-amber-400 text-sm font-medium transition-colors"
                    >
                        <Globe className="w-4 h-4" aria-hidden="true" /> Try Web Canvas
                    </Link>
                </div>

                {/* Hero Section */}
                <section aria-labelledby="download-hero-title" className="text-center w-full mb-12 md:mb-16 relative">
                    <div
                        className="absolute top-12 left-1/2 -translate-x-1/2 w-64 h-40 bg-amber-500/15 blur-[110px] rounded-full pointer-events-none"
                        aria-hidden="true"
                    />

                    {/* Branded App Icon */}
                    <div className="inline-flex items-center justify-center p-2 bg-slate-900/80 rounded-[1.5rem] shadow-2xl mb-5 relative border border-slate-700/60">
                        <img
                            src="/sticky-note-icon.svg"
                            alt="Screen Stickynote app icon"
                            className="w-16 h-16 rounded-2xl"
                            width={64}
                            height={64}
                        />
                    </div>

                    {/* Version Pill */}
                    <div className="mb-4">
                        <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-semibold tracking-wide bg-slate-900/90 text-amber-300 border border-amber-500/25">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                            Windows 10 &amp; 11 &bull; Version 1.2 &bull; Free
                        </span>
                    </div>

                    <h1
                        id="download-hero-title"
                        className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-slate-100 mb-5 tracking-tight leading-[1.1]"
                    >
                        Download{' '}
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-amber-400 to-amber-600">
                            Screen Stickynote
                        </span>
                    </h1>

                    <p className="text-base md:text-lg text-slate-400 font-medium leading-relaxed max-w-2xl mx-auto mb-8">
                        Lightweight floating sticky notes for your Windows desktop. Rich text,
                        reminders, themes, and system tray access &mdash;{' '}
                        <span className="text-slate-200 font-semibold">100% offline</span> so your
                        notes stay on your PC.
                    </p>

                    {renderCtaGroup(true)}

                    {/* Download Started Feedback Banner */}
                    {downloadStarted && (
                        <div
                            role="status"
                            className="mt-5 max-w-xl mx-auto flex items-start gap-3 text-left px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-sm animate-in fade-in slide-in-from-top-2 duration-300"
                        >
                            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                            <div>
                                <p className="font-semibold text-emerald-300">Download started!</p>
                                <p className="text-xs text-emerald-200/80 mt-0.5">
                                    Open <code className="px-1.5 py-0.5 rounded bg-slate-950/60 text-emerald-300 font-mono">ScreenStickyNote_Setup.exe</code> once it finishes. If Windows shows SmartScreen, click <strong>More info &rarr; Run anyway</strong>.
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Trust Metadata Row */}
                    <div className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-slate-400">
                        <span className="inline-flex items-center gap-1.5">
                            <WifiOff className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                            100% Offline &amp; Local
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                            <Link
                                to="/windows-app-privacy/"
                                className="hover:text-amber-400 underline underline-offset-4 decoration-slate-700 hover:decoration-amber-400/60 transition-colors"
                            >
                                Windows Privacy Policy
                            </Link>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <Monitor className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                            No account required
                        </span>
                    </div>

                    {/* SmartScreen & Install Tip */}
                    <div className="mt-6 max-w-2xl mx-auto px-4 py-3 rounded-2xl bg-slate-900/50 border border-slate-800/80 text-xs text-slate-400 leading-relaxed flex items-start sm:items-center justify-center gap-2.5 text-left sm:text-center">
                        <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
                        <span>
                            Using the direct <strong className="text-slate-200">.exe</strong>? If Windows Defender SmartScreen prompts, click{' '}
                            <strong className="text-slate-200">More info &rarr; Run anyway</strong>. Prefer automatic updates? Choose the{' '}
                            <a
                                href={MS_STORE_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-amber-400 hover:underline font-medium"
                            >
                                Microsoft Store
                            </a>{' '}
                            option above.
                        </span>
                    </div>
                </section>

                {/* Key Features Section */}
                <section aria-labelledby="features-title" className="flex flex-col w-full">
                    <div className="text-center mb-10 w-full border-t border-slate-800/70 pt-12 md:pt-14">
                        <p className="text-xs font-bold text-emerald-400 uppercase tracking-widest flex items-center justify-center gap-2 mb-2.5">
                            <Zap className="w-4 h-4" aria-hidden="true" /> Core Capabilities
                        </p>
                        <h2 id="features-title" className="text-2xl sm:text-3xl font-bold text-slate-100">
                            Everything you need, nothing you don&rsquo;t.
                        </h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 w-full pb-12">
                        {FEATURES.map(({ icon: Icon, title, description, iconColor, iconBg, hoverBorder }) => (
                            <div
                                key={title}
                                className={`flex flex-col gap-3.5 p-6 md:p-7 rounded-3xl bg-slate-900/45 border border-slate-800/80 ${hoverBorder} hover:bg-slate-900/70 transition-all duration-300 shadow-[0_8px_30px_rgb(0,0,0,0.12)] group`}
                            >
                                <div className={`p-3 ${iconBg} rounded-2xl w-max group-hover:scale-110 transition-transform duration-300`}>
                                    <Icon className={`w-6 h-6 ${iconColor}`} aria-hidden="true" />
                                </div>
                                <h3 className="text-lg font-bold text-slate-100">{title}</h3>
                                <p className="text-sm text-slate-400 leading-relaxed">{description}</p>
                            </div>
                        ))}
                    </div>
                </section>

                {/* Bottom CTA */}
                <section
                    aria-label="Download Screen Stickynote"
                    className="w-full rounded-3xl bg-gradient-to-br from-slate-900/90 via-slate-900/70 to-slate-950/90 border border-slate-800 p-8 md:p-10 text-center shadow-2xl mb-4"
                >
                    <h2 className="text-2xl md:text-3xl font-bold text-slate-100 mb-2">
                        Ready to declutter your desktop?
                    </h2>
                    <p className="text-sm md:text-base text-slate-400 max-w-xl mx-auto mb-7">
                        Install Screen Stickynote for Windows in seconds, or jump straight into our{' '}
                        <Link to="/" className="text-amber-400 hover:underline font-medium">
                            web-based infinite canvas
                        </Link>
                        .
                    </p>
                    {renderCtaGroup(true)}
                </section>
            </main>
        </PageLayout>
    );
};
