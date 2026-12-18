export const VERSION_ONLY: Record<string, RegExp>;
export function parseList(text: string): RegExp[];
export function isGuarded(file: string, patterns: RegExp[]): boolean;
export function onlyVersionChanged(diff: string, versionLine: RegExp): boolean;
export function guardedFiles(files: string[], patterns: RegExp[], diffOf?: (file: string) => string | undefined): string[];
