import 'server-only';
import { settingsStore } from './settings-store';
import { defaultDisplay, validDisplay } from './display-settings-schema';

export const { read: readDisplay, save: saveDisplay } = settingsStore(
  'display.json', defaultDisplay, validDisplay,
);
