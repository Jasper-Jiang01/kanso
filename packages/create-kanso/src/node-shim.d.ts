declare module 'node:fs' {
  export function existsSync(p: string): boolean;
  export function mkdirSync(p: string, opts?: { recursive?: boolean }): void;
  export function readdirSync(p: string): string[];
  export function writeFileSync(p: string, data: string, enc?: string): void;
}

declare module 'node:path' {
  export function resolve(...segments: string[]): string;
  export function join(...segments: string[]): string;
  export function dirname(p: string): string;
  export function basename(p: string): string;
}

declare const process: {
  argv: string[];
  cwd(): string;
  exit(code?: number): never;
};
