import React from 'react';
import { Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import type { SaveStatus } from '../hooks/useAutoSaveSync';

interface SaveStatusBadgeProps {
    status: SaveStatus;
    lastSavedAt: number | null;
    isIdleHidden?: boolean;
    variant?: 'floating' | 'inline';
}

export const SaveStatusBadge: React.FC<SaveStatusBadgeProps> = ({
    status,
    lastSavedAt,
    isIdleHidden = false,
    variant = 'floating',
}) => {
    const isInline = variant === 'inline';
    const shouldHide = !isInline && isIdleHidden && status === 'saved';

    const formattedTime = lastSavedAt
        ? new Date(lastSavedAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
        })
        : null;

    const iconSize = isInline ? 'w-2.5 h-2.5' : 'w-3.5 h-3.5';

    const statusConfig = {
        loading: {
            icon: <Loader2 className={`${iconSize} text-amber-400 animate-spin shrink-0`} />,
            label: 'Loading...',
            floatingClass: 'bg-slate-900/90 border-slate-700/80 text-slate-300',
            inlineClass: 'text-slate-300',
            title: 'Loading saved notes from local browser storage',
        },
        saving: {
            icon: <Loader2 className={`${iconSize} text-amber-400 animate-spin shrink-0`} />,
            label: 'Saving...',
            floatingClass: 'bg-slate-900/95 border-amber-500/50 text-amber-200 shadow-amber-500/10',
            inlineClass: 'text-amber-300',
            title: 'Saving your changes locally...',
        },
        saved: {
            icon: <CheckCircle2 className={`${iconSize} text-emerald-400 shrink-0`} />,
            label: 'All changes saved',
            floatingClass: 'bg-slate-900/90 border-slate-700/80 text-slate-300',
            inlineClass: 'text-emerald-300/90',
            title: formattedTime
                ? `All changes saved locally at ${formattedTime}`
                : 'All changes saved locally in browser storage',
        },
        error: {
            icon: <AlertCircle className={`${iconSize} text-rose-400 shrink-0`} />,
            label: 'Save failed',
            floatingClass: 'bg-rose-950/90 border-rose-500/50 text-rose-200',
            inlineClass: 'text-rose-300',
            title: 'Could not save changes to local browser storage',
        },
    }[status];

    if (isInline) {
        return (
            <div
                role="status"
                aria-live="polite"
                title={statusConfig.title}
                className={`sm:hidden flex items-center justify-center gap-1 text-[10px] font-medium leading-none select-none ${statusConfig.inlineClass}`}
            >
                {statusConfig.icon}
                <span className="whitespace-nowrap">{statusConfig.label}</span>
            </div>
        );
    }

    return (
        <div
            role="status"
            aria-live="polite"
            title={statusConfig.title}
            onMouseDown={(e) => e.stopPropagation()}
            className={`hidden sm:flex absolute bottom-4 left-[68px] z-40 pointer-events-auto items-center gap-2 h-[42px] px-3.5 rounded-2xl border backdrop-blur-md shadow-lg text-xs font-medium select-none transition-all duration-500 ease-out ${statusConfig.floatingClass} ${shouldHide ? 'opacity-0 translate-y-4 pointer-events-none' : 'opacity-100 translate-y-0'}`}
        >
            {statusConfig.icon}
            <span className="whitespace-nowrap">{statusConfig.label}</span>
        </div>
    );
};
