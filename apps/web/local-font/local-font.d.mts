export declare const FONTS_CONF: string;
export declare const NO_DEJAVU: string;
export declare function applyCiFont(
  env?: Record<string, string | undefined>,
  options?: { platform?: string; list?: () => string; warn?: (message: string) => void },
): void;
