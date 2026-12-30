import 'server-only';
import { settingsStore } from './settings-store';
import { defaultHome, validHome } from './home-settings-schema';

export const { read: readHome, save: saveHome } = settingsStore(
  'home.json', defaultHome, validHome,
);
