import React from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  // PWA install functionality remains fully active and wired internally
  usePWAInstall();
  return null;
};
