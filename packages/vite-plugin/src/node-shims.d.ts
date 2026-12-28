declare module 'node:fs' {
  export function existsSync(path: string): boolean;
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function statSync(path: string): { mtimeMs: number };
  const fs: {
    existsSync: typeof existsSync;
    readFileSync: typeof readFileSync;
    statSync: typeof statSync;
  };
  export default fs;
}

declare module 'node:path' {
  export function dirname(p: string): string;
  export function resolve(...paths: string[]): string;
  const path: {
    dirname: typeof dirname;
    resolve: typeof resolve;
  };
  export default path;
}
