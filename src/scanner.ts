import { promises as fs } from "node:fs";
import path from "node:path";
import fg from "fast-glob";
import ignore from "ignore";
import type { Ignore, Options as IgnoreOptions } from "ignore";

export type ScanOptions = {
  rootDir: string;
  ignorePatterns?: string[];
};

export type ScanResult = {
  fileCount: number;
  lineCount: number;
  byteCount: number;
};

const IGNORE_FILES = [".gitignore", ".ignore", ".npmignore"];

const createIgnore = ignore as unknown as (options?: IgnoreOptions) => Ignore;

const DEFAULT_IGNORE_PATTERNS = [
  ".git/",
  ".svn/",
  ".hg/",
  ".gitignore",
  ".ignore",
  ".npmignore",
  "node_modules/",
  "vendor/",
  ".venv/",
  "venv/",
  "__pycache__/",
  "dist/",
  "build/",
  "coverage/",
  ".next/",
  ".nuxt/",
  ".turbo/",
  ".cache/",
  "target/",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lockb",
  "Cargo.lock",
  "poetry.lock",
  "Pipfile.lock",
  "composer.lock",
  "Gemfile.lock",
  "go.sum",
  "*.png",
  "*.jpg",
  "*.jpeg",
  "*.gif",
  "*.webp",
  "*.avif",
  "*.ico",
  "*.pdf",
  "*.zip",
  "*.tar",
  "*.tgz",
  "*.gz",
  "*.7z",
  "*.rar",
  "*.mp3",
  "*.mp4",
  "*.mov",
  "*.avi",
  "*.woff",
  "*.woff2",
  "*.ttf",
  "*.eot",
  "*.otf",
  "*.wasm",
  "*.exe",
  "*.dll",
  "*.so",
  "*.dylib",
  "*.class",
  "*.jar",
  "*.pyc"
];

export async function scanProject(options: ScanOptions): Promise<ScanResult> {
  const rootDir = path.resolve(options.rootDir);
  const stats = await fs.stat(rootDir).catch(() => undefined);

  if (!stats?.isDirectory()) {
    throw new Error(`Scan target is not a directory: ${rootDir}`);
  }

  const matcher = createIgnore();
  matcher.add(DEFAULT_IGNORE_PATTERNS);
  matcher.add(await readIgnoreFiles(rootDir));
  matcher.add(normalizeUserIgnorePatterns(options.ignorePatterns ?? []));

  const candidates = await fg("**/*", {
    cwd: rootDir,
    dot: true,
    onlyFiles: true,
    followSymbolicLinks: false,
    unique: true
  });

  const result: ScanResult = {
    fileCount: 0,
    lineCount: 0,
    byteCount: 0
  };

  for (const relativePath of candidates) {
    const normalizedPath = toPosixPath(relativePath);

    if (matcher.ignores(normalizedPath)) {
      continue;
    }

    const absolutePath = path.join(rootDir, relativePath);
    const content = await fs.readFile(absolutePath);

    if (isBinary(content)) {
      continue;
    }

    result.fileCount += 1;
    result.byteCount += content.byteLength;
    result.lineCount += countLines(content);
  }

  return result;
}

async function readIgnoreFiles(rootDir: string): Promise<string[]> {
  const patterns: string[] = [];

  for (const fileName of IGNORE_FILES) {
    const filePath = path.join(rootDir, fileName);
    const content = await fs.readFile(filePath, "utf8").catch(() => undefined);

    if (content) {
      patterns.push(content);
    }
  }

  return patterns;
}

function normalizeUserIgnorePatterns(patterns: string[]): string[] {
  return patterns
    .map((pattern) => pattern.trim())
    .filter(Boolean)
    .flatMap((pattern) => {
      const normalized = toPosixPath(pattern.replace(/^\.\/+/, ""));

      if (hasGlobMagic(normalized) || normalized.endsWith("/")) {
        return [normalized];
      }

      return [normalized, `${normalized}/`];
    });
}

function hasGlobMagic(pattern: string): boolean {
  return /[*?[\]{}()!]/.test(pattern);
}

function toPosixPath(value: string): string {
  return value.split(path.sep).join("/");
}

function isBinary(buffer: Buffer): boolean {
  if (buffer.length === 0) {
    return false;
  }

  const sampleSize = Math.min(buffer.length, 8000);
  let suspiciousBytes = 0;

  for (let index = 0; index < sampleSize; index += 1) {
    const byte = buffer[index];

    if (byte === 0) {
      return true;
    }

    const isAllowedControlChar =
      byte === 7 || byte === 8 || byte === 9 || byte === 10 || byte === 12 || byte === 13 || byte === 27;

    if (byte < 32 && !isAllowedControlChar) {
      suspiciousBytes += 1;
    }
  }

  return suspiciousBytes / sampleSize > 0.3;
}

function countLines(buffer: Buffer): number {
  if (buffer.length === 0) {
    return 0;
  }

  let lines = 0;

  for (const byte of buffer) {
    if (byte === 10) {
      lines += 1;
    }
  }

  return buffer[buffer.length - 1] === 10 ? lines : lines + 1;
}
