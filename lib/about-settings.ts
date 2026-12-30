import 'server-only';
import { settingsStore } from './settings-store';
import { defaultAbout, validAbout } from './about-settings-schema';

export const { read: readAbout, save: saveAbout } = settingsStore(
  'about.json', defaultAbout, validAbout,
);
