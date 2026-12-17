export interface GenerateJsonRequest {
  system: string;
  prompt: string;
}

/** Minimal LLM port: returns parsed JSON. Validation against Zod happens in the caller. */
export interface LlmClient {
  readonly name: string;
  generateJson(req: GenerateJsonRequest): Promise<unknown>;
}
