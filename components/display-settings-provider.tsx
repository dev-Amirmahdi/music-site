'use client';
import { createContext, useContext } from 'react';
import { defaultDisplay, type DisplaySettings } from '@/lib/display-settings-schema';
const DisplayContext = createContext<DisplaySettings>(defaultDisplay);
export function DisplaySettingsProvider({ settings, children }: { settings: DisplaySettings; children: React.ReactNode }) {
  return <DisplayContext.Provider value={settings}>{children}</DisplayContext.Provider>;
}
export function useDisplaySettings() { return useContext(DisplayContext); }
