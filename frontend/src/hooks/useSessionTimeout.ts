'use client';

import { useEffect, useState, useCallback, useRef } from 'react';

interface UseSessionTimeoutOptions {
  /**
   * Session timeout duration in milliseconds (default: 30 minutes)
   */
  timeoutDuration?: number;

  /**
   * Warning time before timeout in milliseconds (default: 5 minutes)
   */
  warningDuration?: number;

  /**
   * Callback when session expires
   */
  onTimeout: () => void;

  /**
   * Whether the session timeout is enabled
   */
  enabled?: boolean;
}

interface UseSessionTimeoutReturn {
  /** Whether the warning dialog should be shown */
  showWarning: boolean;
  /** Remaining seconds until logout */
  remainingSeconds: number;
  /** Reset the session timer (call on user activity) */
  resetTimer: () => void;
  /** Stay logged in (extends session) */
  stayLoggedIn: () => void;
  /** Manually trigger logout */
  logout: () => void;
}

/**
 * Hook to manage session timeout with inactivity detection
 */
export function useSessionTimeout({
  timeoutDuration = 30 * 60 * 1000, // 30 minutes
  warningDuration = 5 * 60 * 1000,  // 5 minutes
  onTimeout,
  enabled = true,
}: UseSessionTimeoutOptions): UseSessionTimeoutReturn {
  const [showWarning, setShowWarning] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(
    Math.floor(warningDuration / 1000)
  );

  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const warningTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastActivityRef = useRef<number>(Date.now());

  const clearTimers = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (warningTimeoutRef.current) {
      clearTimeout(warningTimeoutRef.current);
      warningTimeoutRef.current = null;
    }
  }, []);

  const logout = useCallback(() => {
    clearTimers();
    setShowWarning(false);
    onTimeout();
  }, [clearTimers, onTimeout]);

  const resetTimer = useCallback(() => {
    if (!enabled) return;

    lastActivityRef.current = Date.now();
    clearTimers();
    setShowWarning(false);

    // Set warning timer
    warningTimeoutRef.current = setTimeout(() => {
      setShowWarning(true);
      setRemainingSeconds(Math.floor(warningDuration / 1000));

      // Set final timeout
      timeoutRef.current = setTimeout(() => {
        logout();
      }, warningDuration);
    }, timeoutDuration - warningDuration);
  }, [enabled, timeoutDuration, warningDuration, clearTimers, logout]);

  const stayLoggedIn = useCallback(() => {
    console.log('🔄 Session extended by user');
    resetTimer();
  }, [resetTimer]);

  // Track user activity
  useEffect(() => {
    if (!enabled) return;

    const activityEvents = [
      'mousedown',
      'mousemove',
      'keydown',
      'scroll',
      'touchstart',
      'click',
    ];

    let activityTimeout: NodeJS.Timeout | null = null;

    const handleActivity = () => {
      // Debounce activity tracking to avoid excessive resets
      if (activityTimeout) clearTimeout(activityTimeout);

      activityTimeout = setTimeout(() => {
        const timeSinceLastActivity = Date.now() - lastActivityRef.current;

        // Only reset if more than 1 minute has passed since last reset
        if (timeSinceLastActivity > 60 * 1000) {
          console.log('👤 User activity detected, resetting session timer');
          resetTimer();
        }
      }, 1000); // 1 second debounce
    };

    activityEvents.forEach((event) => {
      window.addEventListener(event, handleActivity);
    });

    // Initial timer setup
    resetTimer();

    return () => {
      activityEvents.forEach((event) => {
        window.removeEventListener(event, handleActivity);
      });
      if (activityTimeout) clearTimeout(activityTimeout);
      clearTimers();
    };
  }, [enabled, resetTimer, clearTimers]);

  return {
    showWarning,
    remainingSeconds,
    resetTimer,
    stayLoggedIn,
    logout,
  };
}
