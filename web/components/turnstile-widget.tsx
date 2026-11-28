'use client';

import {
  useEffect,
  useRef,
  useCallback,
  forwardRef,
  useImperativeHandle,
} from 'react';

// ---------------------------------------------------------------------------
// Global type augmentation for Turnstile
// ---------------------------------------------------------------------------
declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: Record<string, unknown>) => string;
      reset: (widgetId: string) => void;
      remove: (widgetId: string) => void;
    };
    onloadTurnstileCallback?: () => void;
  }
}

// ---------------------------------------------------------------------------
// Props & ref handle
// ---------------------------------------------------------------------------
interface TurnstileWidgetProps {
  onVerify: (token: string) => void;
  onExpire?: () => void;
}

export interface TurnstileRef {
  reset: () => void;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
const TurnstileWidget = forwardRef<TurnstileRef, TurnstileWidgetProps>(
  ({ onVerify, onExpire }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const widgetIdRef = useRef<string | null>(null);
    const scriptLoaded = useRef(false);

    const renderWidget = useCallback(() => {
      if (!containerRef.current || !window.turnstile) return;

      // Clean up previous widget
      if (widgetIdRef.current) {
        try { window.turnstile.remove(widgetIdRef.current); } catch { /* ignore */ }
      }

      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '1x00000000000000000000AA', // test key fallback
        callback: onVerify,
        'expired-callback': onExpire,
        theme: 'auto',
        size: 'normal',
      });
    }, [onVerify, onExpire]);

    useImperativeHandle(ref, () => ({
      reset() {
        if (widgetIdRef.current && window.turnstile) {
          window.turnstile.reset(widgetIdRef.current);
        }
      },
    }));

    useEffect(() => {
      if (window.turnstile) {
        renderWidget();
        return;
      }

      if (scriptLoaded.current) return;
      scriptLoaded.current = true;

      window.onloadTurnstileCallback = renderWidget;

      const script = document.createElement('script');
      script.src =
        'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onloadTurnstileCallback';
      script.async = true;
      document.head.appendChild(script);

      return () => {
        if (widgetIdRef.current && window.turnstile) {
          try { window.turnstile.remove(widgetIdRef.current); } catch { /* ignore */ }
        }
      };
    }, [renderWidget]);

    return <div ref={containerRef} className="flex justify-center" />;
  },
);

TurnstileWidget.displayName = 'TurnstileWidget';
export default TurnstileWidget;
