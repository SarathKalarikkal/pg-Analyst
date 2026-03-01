#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { Command } from "commander";
import type { PGAnalystConfig } from "@pg-analyst/shared";
import { DEFAULT_CONFIG, createApiServer, OllamaProvider, OpenAIProvider, PGAnalystEngine } from "@pg-analyst/core";

const CONFIG_DIR = path.join(homedir(), ".pg-analyst");
const CONFIG_PATH = path.join(CONFIG_DIR, "config.json");

async function loadConfig(): Promise<PGAnalystConfig> {
  try {
    const raw = await readFile(CONFIG_PATH, "utf8");
    const config = JSON.parse(raw) as PGAnalystConfig;
    if (!config.metadataSchema || config.metadataSchema.startsWith("pg_")) {
      config.metadataSchema = "analyst_meta";
      await saveConfig(config);
    }
    return config;
  } catch {
    throw new Error(
      `Config not found at ${CONFIG_PATH}. Run: pg-analyst connect <connection-string> and optionally pg-analyst config set ...`
    );
  }
}

async function saveConfig(config: PGAnalystConfig): Promise<void> {
  await mkdir(CONFIG_DIR, { recursive: true });
  await writeFile(CONFIG_PATH, JSON.stringify(config, null, 2), "utf8");
}

function defaultConfigWithConnection(connectionString: string): PGAnalystConfig {
  return {
    ...DEFAULT_CONFIG,
    connectionString
  };
}

function providerFromConfig(config: PGAnalystConfig) {
  if (config.llm.provider === "ollama") {
    return new OllamaProvider(config.llm.model, config.llm.baseUrl);
  }

  const apiKey = process.env[config.llm.apiKeyEnvVar || "OPENAI_API_KEY"];
  if (!apiKey) {
    throw new Error(`Missing API key env var: ${config.llm.apiKeyEnvVar || "OPENAI_API_KEY"}`);
  }

  return new OpenAIProvider(apiKey, config.llm.model);
}

function printAskResult(result: Awaited<ReturnType<PGAnalystEngine["ask"]>>): void {
  console.log("Generated SQL:");
  console.log(result.sql);
  console.log("\nResult:");
  console.table(result.execution.rows);
  console.log("\nExplanation:");
  console.log(result.reasoning);
  console.log("\nAssumptions:");
  console.log(result.assumptions);
  console.log(`\nExecution Time: ${result.execution.executionMs}ms`);

  if (result.performanceNotes.length > 0) {
    console.log("\nPerformance Notes:");
    for (const note of result.performanceNotes) {
      console.log(`- [${note.severity}] ${note.message}`);
    }
  }
}

const program = new Command();
program
  .name("pg-analyst")
  .description("Secure, schema-aware conversational analytics engine for PostgreSQL")
  .version("0.1.0");

program
  .command("connect")
  .argument("<connection-string>")
  .action(async (connectionString: string) => {
    const config = defaultConfigWithConnection(connectionString);
    await saveConfig(config);
    console.log(`Connection saved at ${CONFIG_PATH}`);
  });

program.command("init").action(async () => {
  const config = await loadConfig();
  const engine = new PGAnalystEngine(config, providerFromConfig(config));
  try {
    const result = await engine.init();
    console.log(`Initialized schema embeddings: ${result.chunkCount} chunks`);
  } finally {
    await engine.close();
  }
});

program
  .command("ask")
  .argument("<question>")
  .action(async (question: string) => {
    const config = await loadConfig();
    const engine = new PGAnalystEngine(config, providerFromConfig(config));
    try {
      const result = await engine.ask(question);
      printAskResult(result);
    } finally {
      await engine.close();
    }
  });

program
  .command("config")
  .description("Set config values")
  .command("set")
  .argument("<entry>")
  .argument("[value]")
  .action(async (entry: string, explicitValue?: string) => {
    const config = await loadConfig();
    const [inlineKey, inlineValue] = entry.split("=", 2);
    const key = inlineKey;
    const value = explicitValue ?? inlineValue;

    if (!value) {
      throw new Error("Provide config as '<key>=<value>' or '<key> <value>'");
    }

    switch (key) {
      case "llm.provider":
        if (value !== "openai" && value !== "ollama") {
          throw new Error("llm.provider must be openai or ollama");
        }
        config.llm.provider = value;
        break;
      case "llm.model":
        config.llm.model = value;
        break;
      case "llm.baseUrl":
        config.llm.baseUrl = value;
        break;
      case "limits.maxRows":
        config.limits.maxRows = Number(value);
        break;
      case "limits.timeoutMs":
        config.limits.timeoutMs = Number(value);
        break;
      case "debug":
        config.debug = value === "true";
        break;
      case "metadataSchema":
        if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(value)) {
          throw new Error("metadataSchema must be a valid SQL identifier");
        }
        if (value.startsWith("pg_")) {
          throw new Error("metadataSchema cannot start with 'pg_' (reserved by PostgreSQL)");
        }
        config.metadataSchema = value;
        break;
      default:
        throw new Error(`Unsupported key: ${key}`);
    }

    await saveConfig(config);
    console.log(`Updated ${key}`);
  });

program
  .command("serve")
  .option("--port <port>", "API port", "4010")
  .action(async (options: { port: string }) => {
    const config = await loadConfig();
    const engine = new PGAnalystEngine(config, providerFromConfig(config));
    const app = createApiServer(engine);
    const port = Number(options.port);

    app.listen(port, () => {
      console.log(`pg-analyst API listening at http://localhost:${port}`);
    });
  });

program.parseAsync(process.argv).catch((error) => {
  console.error(error.message);
  process.exit(1);
});
