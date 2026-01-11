#!/usr/bin/env node
import React from "react";
import { render } from "ink";
import { Command } from "commander";
import App from "./ui/App.js";

const program = new Command();

program
  .name("glia")
  .description("TUI to manage moon dev servers (web, bff)")
  .option("--root <path>", "workspace root directory", process.cwd());

const options = program.parse(process.argv).opts() as {
  root?: string;
};

render(<App rootDir={options.root} />, {
  exitOnCtrlC: false,
});

