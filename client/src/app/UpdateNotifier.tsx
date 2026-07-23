import { useEffect, useRef } from 'react';
import { useToast } from '../shared/ui';
import { hasPromptedUpdate, showUpdateReadyToast } from '../shared/updateToast';

const updatePollIntervalMs = 30 * 60 * 1000;

function UpdateNotifier() {
  const { showToast } = useToast();
  const updateCheckingRef = useRef(false);

  useEffect(() => {
    let disposed = false;

    const checkUpdate = async () => {
      if (updateCheckingRef.current) return;
      updateCheckingRef.current = true;
      try {
        const result = await window.citichic?.checkUpdate();
        if (!result?.enabled || disposed || !result.updateAvailable || !result.downloaded || !result.version) return;
        if (hasPromptedUpdate(result.version)) return;
        showUpdateReadyToast(showToast, result.version);
      } catch {
        // Automatic update failures stay silent; manual checks report detailed errors.
      } finally {
        updateCheckingRef.current = false;
      }
    };

    void checkUpdate();
    const timer = window.setInterval(() => void checkUpdate(), updatePollIntervalMs);
    return () => {
      disposed = true;
      window.clearInterval(timer);
    };
  }, [showToast]);

  return null;
}

export default UpdateNotifier;