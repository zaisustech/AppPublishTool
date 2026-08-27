#!/usr/bin/env node
import { buildCli } from "../src/cli/index.js";

buildCli().parseAsync(process.argv);
