import { GoogleGenAI } from '@google/genai';
import type { GenerateJsonRequest, LlmClient } from './types';

export class GeminiClient implements LlmClient {
  readonly name: string;
  private ai: GoogleGenAI;

  constructor(apiKey: string, private model: string) {
    this.ai = new GoogleGenAI({ apiKey });
    this.name = `gemini:${model}`;
  }

  async generateJson({ system, prompt }: GenerateJsonRequest): Promise<unknown> {
    const res = await this.ai.models.generateContent({
      model: this.model,
      contents: prompt,
      config: { systemInstruction: system, responseMimeType: 'application/json', temperature: 0 },
    });
    const text = res.text;
    if (!text) throw new Error('Gemini returned an empty response');
    return JSON.parse(text);
  }
}
