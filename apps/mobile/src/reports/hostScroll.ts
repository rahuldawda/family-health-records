import { createContext, type ComponentRef, type RefObject } from 'react';
import type { ScrollView } from 'react-native';

/** For a list drawn inside someone else's scroll area (Calm): that area, and where the list's container starts in its content (null until it has been laid out). */
export interface HostScroll { ref: RefObject<ComponentRef<typeof ScrollView> | null>; top: number | null }
export const HostScrollContext = createContext<HostScroll | null>(null);
