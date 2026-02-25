import { useEffect, useRef, useCallback } from 'react';

interface BehaviorEvent {
    type: string;
    timestamp: number;
    data?: Record<string, unknown>;
}

interface BehaviorMetrics {
    avgTypingSpeed: number;
    peakTypingSpeed: number;
    idleTimeSeconds: number;
    keystrokeCount: number;
    copyPasteEvents: number;
    backspaceCount: number;
    focusLostCount: number;
    burstTypingIntervals: number;
    rawEvents: BehaviorEvent[];
}

export function useBehaviorTracker() {
    const metrics = useRef<BehaviorMetrics>({
        avgTypingSpeed: 0,
        peakTypingSpeed: 0,
        idleTimeSeconds: 0,
        keystrokeCount: 0,
        copyPasteEvents: 0,
        backspaceCount: 0,
        focusLostCount: 0,
        burstTypingIntervals: 0,
        rawEvents: [],
    });

    const keystrokeTimes = useRef<number[]>([]);
    const lastKeystrokeTime = useRef<number>(Date.now());
    const idleTimer = useRef<ReturnType<typeof setInterval> | null>(null);
    const idleStart = useRef<number | null>(null);
    const burstStart = useRef<number | null>(null);
    const burstCount = useRef<number>(0);

    const logEvent = useCallback((type: string, data?: Record<string, unknown>) => {
        metrics.current.rawEvents.push({ type, timestamp: Date.now(), data });
    }, []);

    // ── Keyboard ──────────────────────────────────────────────
    const handleKeyDown = useCallback((e: KeyboardEvent) => {
        const now = Date.now();
        const timeSinceLast = now - lastKeystrokeTime.current;

        metrics.current.keystrokeCount++;
        if (e.key === 'Backspace') metrics.current.backspaceCount++;
        keystrokeTimes.current.push(now);
        lastKeystrokeTime.current = now;

        // Detect burst typing (> 5 keystrokes in < 500ms)
        if (burstStart.current === null) {
            burstStart.current = now;
            burstCount.current = 1;
        } else if (timeSinceLast < 100) {
            burstCount.current++;
            if (burstCount.current > 5) {
                metrics.current.burstTypingIntervals++;
                burstStart.current = null;
                burstCount.current = 0;
                logEvent('burst_typing_detected');
            }
        } else {
            burstStart.current = null;
            burstCount.current = 0;
        }

        // Track typing speed
        const recentKeystrokes = keystrokeTimes.current.filter(t => now - t < 60000);
        keystrokeTimes.current = recentKeystrokes;
        const wpm = (recentKeystrokes.length / 5) / Math.max((now - (recentKeystrokes[0] || now)) / 60000, 0.01);
        metrics.current.avgTypingSpeed = Math.round(wpm);
        if (wpm > metrics.current.peakTypingSpeed) {
            metrics.current.peakTypingSpeed = Math.round(wpm);
        }
    }, [logEvent]);

    // ── Paste detection ───────────────────────────────────────
    const handlePaste = useCallback((e: ClipboardEvent) => {
        const pastedLength = e.clipboardData?.getData('text').length || 0;
        metrics.current.copyPasteEvents++;
        logEvent('paste', { pastedLength });
    }, [logEvent]);

    // ── Focus / Tab switch detection ──────────────────────────
    const handleVisibilityChange = useCallback(() => {
        if (document.hidden) {
            metrics.current.focusLostCount++;
            idleStart.current = Date.now();
            logEvent('tab_hidden');
        } else {
            if (idleStart.current) {
                metrics.current.idleTimeSeconds += Math.round((Date.now() - idleStart.current) / 1000);
                idleStart.current = null;
            }
            logEvent('tab_visible');
        }
    }, [logEvent]);

    // ── Idle tracking ─────────────────────────────────────────
    const handleIdle = useCallback(() => {
        idleStart.current = Date.now();
    }, []);

    const handleActive = useCallback(() => {
        if (idleStart.current) {
            metrics.current.idleTimeSeconds += Math.round((Date.now() - idleStart.current) / 1000);
            idleStart.current = null;
        }
    }, []);

    useEffect(() => {
        document.addEventListener('keydown', handleKeyDown);
        document.addEventListener('paste', handlePaste);
        document.addEventListener('visibilitychange', handleVisibilityChange);

        // Idle detection (no keystroke for 30s)
        let idleTimeout: ReturnType<typeof setTimeout>;
        const resetIdleTimeout = () => {
            clearTimeout(idleTimeout);
            handleActive();
            idleTimeout = setTimeout(handleIdle, 30000);
        };
        document.addEventListener('keydown', resetIdleTimeout);
        document.addEventListener('mousemove', resetIdleTimeout);

        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            document.removeEventListener('paste', handlePaste);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            document.removeEventListener('keydown', resetIdleTimeout);
            document.removeEventListener('mousemove', resetIdleTimeout);
            clearTimeout(idleTimeout);
            if (idleTimer.current) clearInterval(idleTimer.current);
        };
    }, [handleKeyDown, handlePaste, handleVisibilityChange, handleIdle, handleActive]);

    const getMetrics = useCallback((): BehaviorMetrics => {
        return { ...metrics.current, rawEvents: [...metrics.current.rawEvents] };
    }, []);

    const reset = useCallback(() => {
        metrics.current = {
            avgTypingSpeed: 0, peakTypingSpeed: 0, idleTimeSeconds: 0,
            keystrokeCount: 0, copyPasteEvents: 0, backspaceCount: 0,
            focusLostCount: 0, burstTypingIntervals: 0, rawEvents: [],
        };
        keystrokeTimes.current = [];
        lastKeystrokeTime.current = Date.now();
    }, []);

    return { getMetrics, reset };
}
