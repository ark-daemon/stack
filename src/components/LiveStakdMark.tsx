import React, {useEffect, useState} from 'react';
import {usePrivacyMode} from '../context/FinanceContext';
import {StakdMark, type StakdMarkMood} from './StakdMark';

/**
 * Reactive header wrapper around StakdMark that subscribes only to privacyMode
 * and browser online/offline status so toggling Privacy Mode puts sunglasses on
 * the puppy without re-rendering the entire AppShell or DesktopSidebar.
 */
export const LiveStakdMark: React.FC<{className?: string}> = React.memo(({className}) => {
  const {privacyMode} = usePrivacyMode();
  const [isOnline, setIsOnline] = useState(
    () => (typeof navigator === 'undefined' ? true : navigator.onLine)
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const mood: StakdMarkMood = !isOnline ? 'offline' : privacyMode ? 'privacy' : 'default';
  return <StakdMark className={className} mood={mood} />;
});

LiveStakdMark.displayName = 'LiveStakdMark';
