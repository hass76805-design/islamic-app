import {useEffect} from 'react';

const SCROLL_CONTAINER_ID = 'app-main-scroll';

/**
 * Automatically remembers and restores the last scroll position of a section
 * inside `#app-main-scroll` using localStorage—silently and without prompts.
 */
export function useSectionScrollResume(storageKey: string | null) {
  useEffect(() => {
    if (!storageKey || typeof window === 'undefined') return;
    const el = document.getElementById(SCROLL_CONTAINER_ID);
    if (!el) return;

    // Restore saved scroll offset after child content renders
    try {
      const raw = window.localStorage.getItem(storageKey);
      const savedTop = raw ? Number(raw) : 0;
      if (Number.isFinite(savedTop) && savedTop > 0) {
        const raf1 = window.requestAnimationFrame(() => {
          const target = document.getElementById(SCROLL_CONTAINER_ID);
          if (target) target.scrollTop = savedTop;
        });
        const t = window.setTimeout(() => {
          const target = document.getElementById(SCROLL_CONTAINER_ID);
          if (target && Math.abs(target.scrollTop - savedTop) > 12) {
            target.scrollTop = savedTop;
          }
        }, 70);

        let saveTimer = 0;
        const onScroll = () => {
          if (saveTimer) window.clearTimeout(saveTimer);
          saveTimer = window.setTimeout(() => {
            try {
              window.localStorage.setItem(
                storageKey,
                String(Math.round(el.scrollTop)),
              );
            } catch {
              // ignore quota errors
            }
          }, 120);
        };
        el.addEventListener('scroll', onScroll, {passive: true});

        return () => {
          window.cancelAnimationFrame(raf1);
          window.clearTimeout(t);
          if (saveTimer) window.clearTimeout(saveTimer);
          try {
            window.localStorage.setItem(
              storageKey,
              String(Math.round(el.scrollTop)),
            );
          } catch {
            // ignore
          }
          el.removeEventListener('scroll', onScroll);
        };
      }
    } catch {
      // ignore storage errors
    }

    let saveTimer = 0;
    const onScroll = () => {
      if (saveTimer) window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(() => {
        try {
          window.localStorage.setItem(
            storageKey,
            String(Math.round(el.scrollTop)),
          );
        } catch {
          // ignore quota errors
        }
      }, 120);
    };
    el.addEventListener('scroll', onScroll, {passive: true});

    return () => {
      if (saveTimer) window.clearTimeout(saveTimer);
      try {
        window.localStorage.setItem(
          storageKey,
          String(Math.round(el.scrollTop)),
        );
      } catch {
        // ignore
      }
      el.removeEventListener('scroll', onScroll);
    };
  }, [storageKey]);
}
