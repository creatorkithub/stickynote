import { useState, useEffect, useCallback } from 'react';

export type OnboardingStepKey =
    | 'createNote'
    | 'moveOrStyleNote'
    | 'tryStickersOrAlarm'
    | 'backupOrShare';

export interface OnboardingStepsState {
    createNote: boolean;
    moveOrStyleNote: boolean;
    tryStickersOrAlarm: boolean;
    backupOrShare: boolean;
}

export type OnboardingStatus = 'active' | 'completed' | 'dismissed';

interface PersistedOnboardingState {
    status: OnboardingStatus;
    steps: OnboardingStepsState;
}

const STORAGE_KEY = 'screenstickynote_ftue_v1';

const DEFAULT_STEPS: OnboardingStepsState = {
    createNote: false,
    moveOrStyleNote: false,
    tryStickersOrAlarm: false,
    backupOrShare: false,
};

function readInitialState(): PersistedOnboardingState {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) {
            return { status: 'active', steps: { ...DEFAULT_STEPS } };
        }
        const parsed = JSON.parse(raw) as Partial<PersistedOnboardingState>;
        const steps: OnboardingStepsState = {
            createNote: Boolean(parsed.steps?.createNote),
            moveOrStyleNote: Boolean(parsed.steps?.moveOrStyleNote),
            tryStickersOrAlarm: Boolean(parsed.steps?.tryStickersOrAlarm),
            backupOrShare: Boolean(parsed.steps?.backupOrShare),
        };
        const status: OnboardingStatus =
            parsed.status === 'active' ||
            parsed.status === 'completed' ||
            parsed.status === 'dismissed'
                ? parsed.status
                : parsed.status === 'minimized'
                    ? 'dismissed'
                    : 'active';
        return { status, steps };
    } catch {
        return { status: 'active', steps: { ...DEFAULT_STEPS } };
    }
}

export function useOnboarding(isReadOnly: boolean) {
    const [state, setState] = useState<PersistedOnboardingState>(readInitialState);
    const [isTourOpen, setIsTourOpen] = useState(false);
    const [tourStepIndex, setTourStepIndex] = useState(0);
    const [justCompletedAll, setJustCompletedAll] = useState(false);

    // Persist state changes
    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch {
            // Ignore storage quota / privacy mode errors
        }
    }, [state]);

    // Close spotlight tour if entering read-only shared view
    useEffect(() => {
        if (isReadOnly && isTourOpen) {
            setIsTourOpen(false);
        }
    }, [isReadOnly, isTourOpen]);

    const completedCount = Object.values(state.steps).filter(Boolean).length;
    const totalCount = 4;
    const allStepsDone = completedCount === totalCount;

    const completeStep = useCallback((key: OnboardingStepKey) => {
        if (isReadOnly) return;
        setState((prev) => {
            if (prev.steps[key]) return prev;
            const nextSteps = { ...prev.steps, [key]: true };
            const nowAllDone = Object.values(nextSteps).every(Boolean);
            if (nowAllDone) {
                setJustCompletedAll(true);
            }
            return {
                ...prev,
                status: nowAllDone ? 'completed' : prev.status,
                steps: nextSteps,
            };
        });
    }, [isReadOnly]);

    const dismiss = useCallback(() => {
        setIsTourOpen(false);
        setJustCompletedAll(false);
        setState((prev) => ({
            ...prev,
            status: 'dismissed',
        }));
    }, []);

    const startTour = useCallback((initialStep = 0) => {
        if (isReadOnly) return;
        setTourStepIndex(initialStep);
        setIsTourOpen(true);
    }, [isReadOnly]);

    const closeTour = useCallback(() => {
        dismiss();
    }, [dismiss]);

    const completeTour = useCallback(() => {
        dismiss();
    }, [dismiss]);

    const replayOnboarding = useCallback(() => {
        if (isReadOnly) return;
        setJustCompletedAll(false);
        setState((prev) => ({
            ...prev,
            status: 'active',
        }));
        setTourStepIndex(0);
        setIsTourOpen(true);
    }, [isReadOnly]);

    const isVisible = !isReadOnly && (state.status === 'active' || (state.status === 'completed' && justCompletedAll));
    const isZenPaused = isVisible || (!isReadOnly && isTourOpen);

    return {
        status: state.status,
        steps: state.steps,
        completedCount,
        totalCount,
        allStepsDone,
        justCompletedAll,
        isVisible,
        isZenPaused,
        isTourOpen,
        tourStepIndex,
        setTourStepIndex,
        completeStep,
        dismiss,
        startTour,
        closeTour,
        completeTour,
        replayOnboarding,
    };
}
