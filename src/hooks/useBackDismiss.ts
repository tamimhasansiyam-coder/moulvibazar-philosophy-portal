import { useCallback, useEffect, useRef } from 'react';

/**
 * Adds a same-URL history entry while an in-page dialog is open.
 * Android/browser Back closes the dialog first; the close button removes
 * that temporary history state without navigating away from the page.
 */
export function useBackDismiss(isOpen: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;

    window.history.pushState({ portalOverlay: true }, '');

    const beforeBack = (event: Event) => event.preventDefault();
    const handleBack = () => onCloseRef.current();

    window.addEventListener('portal:beforeback', beforeBack);
    window.addEventListener('popstate', handleBack);
    return () => {
      window.removeEventListener('portal:beforeback', beforeBack);
      window.removeEventListener('popstate', handleBack);
    };
  }, [isOpen]);

  return useCallback(() => {
    if (window.history.state?.portalOverlay) {
      window.history.replaceState({ portalNavigation: true }, '');
    }
    onCloseRef.current();
  }, []);
}
