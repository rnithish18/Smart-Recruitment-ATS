import { env } from '../config/env.js';

export interface AiCompletionRequest {
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
}

export interface AiCompletionResult {
  text: string;
  provider: 'openai' | 'gemini';
  model: string;
}

export interface AiTextModelAdapter {
  readonly provider: 'openai' | 'gemini';
  generateText(input: AiCompletionRequest): Promise<AiCompletionResult>;
}

export class AiAdapterError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(message: string, statusCode = 502, code = 'AI_PROVIDER_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class OpenAiHttpAdapter implements AiTextModelAdapter {
  readonly provider = 'openai' as const;
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;

  constructor(opts: { apiKey: string; model?: string; baseUrl?: string }) {
    this.apiKey = opts.apiKey;
    this.model = opts.model?.trim() || 'gpt-4o-mini';
    this.baseUrl = (opts.baseUrl?.trim() || 'https://api.openai.com/v1').replace(/\/+$/, '');
  }

  async generateText(input: AiCompletionRequest): Promise<AiCompletionResult> {
    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: 0.4,
        max_tokens: input.maxTokens ?? 650,
        messages: [
          { role: 'system', content: input.systemPrompt },
          { role: 'user', content: input.userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(20_000),
    });

    if (!res.ok) {
      throw new AiAdapterError(`AI provider request failed (${res.status})`, 502);
    }
    const payload = (await res.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    const text = payload.choices?.[0]?.message?.content?.trim();
    if (!text) {
      throw new AiAdapterError('AI provider returned an empty response', 502);
    }
    return { text, provider: 'openai', model: this.model };
  }
}

export class GeminiHttpAdapter implements AiTextModelAdapter {
  readonly provider = 'gemini' as const;
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;

  constructor(opts: { apiKey: string; model?: string; baseUrl?: string }) {
    this.apiKey = opts.apiKey;
    this.model = opts.model?.trim() || 'gemini-2.5-flash';
    this.baseUrl = (opts.baseUrl?.trim() || 'https://generativelanguage.googleapis.com').replace(
      /\/+$/,
      '',
    );
  }

  async generateText(input: AiCompletionRequest): Promise<AiCompletionResult> {
    const endpoint = `${this.baseUrl}/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': this.apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: input.systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: input.userPrompt }] }],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: input.maxTokens ?? 650,
        },
      }),
      signal: AbortSignal.timeout(20_000),
    });

    if (!res.ok) {
      throw new AiAdapterError(`AI provider request failed (${res.status})`, 502);
    }
    const payload = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = payload.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim();
    if (!text) {
      throw new AiAdapterError('AI provider returned an empty response', 502);
    }
    return { text, provider: 'gemini', model: this.model };
  }
}

let testOverride: { provider: 'openai' | 'gemini'; adapter: AiTextModelAdapter } | null = null;

export function setAiAdapterOverrideForTest(
  override: { provider: 'openai' | 'gemini'; adapter: AiTextModelAdapter } | null,
): void {
  testOverride = override;
}

export function getActiveAiState():
  | { enabled: true; provider: 'openai' | 'gemini'; adapter: AiTextModelAdapter }
  | { enabled: false; provider: 'none'; adapter: null } {
  if (testOverride) {
    return {
      enabled: true,
      provider: testOverride.provider,
      adapter: testOverride.adapter,
    };
  }
  if (!env.AI_ENABLED || env.AI_PROVIDER === 'none' || !env.AI_API_KEY) {
    return { enabled: false, provider: 'none', adapter: null };
  }
  if (env.AI_PROVIDER === 'openai') {
    return {
      enabled: true,
      provider: 'openai',
      adapter: new OpenAiHttpAdapter({
        apiKey: env.AI_API_KEY,
        model: env.AI_MODEL,
        baseUrl: env.AI_BASE_URL,
      }),
    };
  }
  return {
    enabled: true,
    provider: 'gemini',
    adapter: new GeminiHttpAdapter({
      apiKey: env.AI_API_KEY,
      model: env.AI_MODEL,
      baseUrl: env.AI_BASE_URL,
    }),
  };
}
