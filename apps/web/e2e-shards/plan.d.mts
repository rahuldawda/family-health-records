export type Project = 'chromium' | 'firefox' | 'webkit';
export interface Shard { seconds: number; files: Record<Project, string[]> }
export type Timings = Partial<Record<Project, Record<string, number>>>;
export declare const PROJECTS: Project[];
export declare function specFiles(dir: string): string[];
export declare function readTimings(): Timings;
export declare function plan(files: string[], timings: Timings, total: number): Shard[];
export declare function shardOf(spec: string, files: string[], timings: Timings): Shard;
