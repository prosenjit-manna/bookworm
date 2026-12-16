import { createContext } from 'react';
import type { StoreConfig } from '../types';

export const StoreConfigContext = createContext<StoreConfig | null>(null);
