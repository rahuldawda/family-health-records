/** A random id for something this phone is about to send, so that the same thing sent twice is kept once. Loaded when it is asked for: screens are drawn in tests without the native part. */
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const newId = (): string => (require('expo-crypto') as { randomUUID: () => string }).randomUUID();
