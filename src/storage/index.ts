export * from './types';
export {
  DEFAULT_SETTINGS,
  DEFAULT_SHORTCUTS,
  localStorageRepository,
} from './localAdapter';

import { localStorageRepository } from './localAdapter';
export const storage = localStorageRepository;
