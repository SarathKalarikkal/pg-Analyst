import OpenAI from "openai";
import type { GeneratedSQL } from "@pg-analyst/shared";
import { GeneratedSQLSchema } from "@pg-analyst/shared";

export interface LLMProvider {
  name: string;
  generateStructured(prompt: string): Promise<GeneratedSQL>;
}

export class OpenAIProvider implements LLMProvider {
  public readonly name = "openai";
  private readonly client: OpenAI;

  constructor(apiKey: string, private readonly model: string) {
    this.client = new OpenAI({ apiKey });
  }

  public async generateStructured(prompt: string): Promise<GeneratedSQL> {
    const response = await this.client.responses.create({
      model: this.model,
      input: [
        {
          role: "system",
          content: [
            {
              type: "input_text",
              text: "Generate strictly valid PostgreSQL SELECT SQL. Return JSON with sql, reasoning, assumptions."
            }
          ]
        },
        {
          role: "user",
          content: [{ type: "input_text", text: prompt }]
        }
      ],
      text: {
        format: {
          type: "json_schema",
          name: "sql_response",
          strict: true,
          schema: {
            type: "object",
            properties: {
              sql: { type: "string" },
              reasoning: { type: "string" },
              assumptions: { type: "string" }
            },
            required: ["sql", "reasoning", "assumptions"],
            additionalProperties: false
          }
        }
      }
    });

    const output = response.output_text;
    const parsed = JSON.parse(output);
    return GeneratedSQLSchema.parse(parsed);
  }
}

export class OllamaProvider implements LLMProvider {
  public readonly name = "ollama";

  constructor(
    private readonly model: string,
    private readonly baseUrl = "http://localhost:11434"
  ) {}

  public async generateStructured(prompt: string): Promise<GeneratedSQL> {
    const response = await fetch(`${this.baseUrl}/api/generate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: this.model,
        stream: false,
        format: {
          type: "object",
          properties: {
            sql: { type: "string" },
            reasoning: { type: "string" },
            assumptions: { type: "string" }
          },
          required: ["sql", "reasoning", "assumptions"]
        },
        prompt: [
          "Generate strictly valid PostgreSQL SELECT SQL.",
          "Return JSON with keys sql, reasoning, assumptions.",
          prompt
        ].join("\n\n")
      })
    });

    if (!response.ok) {
      throw new Error(`Ollama request failed: ${response.status}`);
    }

    const data = (await response.json()) as { response: string };
    const parsed = JSON.parse(data.response);
    return GeneratedSQLSchema.parse(parsed);
  }
}
