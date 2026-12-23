// STORY-087: the name of an export file that may be half written, kept on the phone from before its first byte until the file is whole or removed.
// If Android ends the app during an export, or the file cannot be removed, the next start says so. The name holds the scope and the day: no name of a person, no health data.
export interface LeftoverNote { read(): Promise<string | null>; write(name: string): Promise<void>; clear(): Promise<void> }
/** Noted when the file's name cannot be read. */
export const NO_NAME = '-';
