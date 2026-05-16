#!/usr/bin/env node
import { Command } from "commander";
import ora from "ora";
import pc from "picocolors";
import { scanProject } from "./scanner.js";

const program = new Command();

program
  .name("code-count-report")
  .description("Scan a project and report total code files, lines, and bytes.")
  .argument("[dir]", "project directory to scan", ".")
  .option("--ignore <pattern...>", "additional ignore patterns; accepts files, directories, or globs", [])
  .version("0.1.0")
  .action(async (dir: string, options: { ignore: string[] }) => {
    const spinner = ora(`Scanning ${pc.cyan(dir)}...`).start();

    try {
      const result = await scanProject({
        rootDir: dir,
        ignorePatterns: options.ignore
      });

      spinner.succeed("Scan complete");
      printResult(result);
    } catch (error) {
      spinner.fail("Scan failed");
      const message = error instanceof Error ? error.message : String(error);
      console.error(pc.red(message));
      process.exitCode = 1;
    }
  });

await program.parseAsync();

function printResult(result: { fileCount: number; lineCount: number; byteCount: number }): void {
  const rows = [
    ["Files", formatNumber(result.fileCount)],
    ["Lines", formatNumber(result.lineCount)],
    ["Bytes", formatNumber(result.byteCount)]
  ];

  const labelWidth = Math.max(...rows.map(([label]) => label.length));
  const valueWidth = Math.max(...rows.map(([, value]) => value.length));
  const border = `${"─".repeat(labelWidth + 2)}┬${"─".repeat(valueWidth + 2)}`;

  console.log("");
  console.log(pc.bold("Code Count Report"));
  console.log(` ${pc.dim(border)}`);

  for (const [label, value] of rows) {
    console.log(` ${label.padEnd(labelWidth)} ${pc.dim("│")} ${pc.green(value.padStart(valueWidth))}`);
  }
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}
