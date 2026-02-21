/**
 * Schema definitions for agent environment configuration
 */

export interface ModelConfig {
  provider: string;
  model: string;
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  stopSequences?: string[];
}

export interface ToolConfig {
  name: string;
  enabled: boolean;
  permissions?: {
    read?: boolean;
    write?: boolean;
    execute?: boolean;
    network?: boolean;
  };
  rateLimit?: {
    maxCalls: number;
    windowMs: number;
  };
  timeout?: number;
}

export interface MemoryConfig {
  backend: 'local' | 'redis' | 'postgres' | 'custom';
  connectionString?: string;
  maxEntries?: number;
  ttlMs?: number;
  embedding?: {
    provider: string;
    model: string;
    dimensions?: number;
  };
}

export interface SafetyConfig {
  contentFilter: boolean;
  maxOutputTokens?: number;
  blockedTopics?: string[];
  requireApproval?: {
    actions: string[];
    threshold?: number;
  };
  auditLog?: boolean;
}

export interface RateLimitConfig {
  requestsPerMinute?: number;
  tokensPerMinute?: number;
  tokensPerDay?: number;
  concurrentRequests?: number;
}

export interface SecretRef {
  env: string;
  required?: boolean;
  default?: string;
}

export interface AgentEnvConfig {
  version: '1.0';
  name: string;
  description?: string;
  extends?: string;
  
  model: ModelConfig;
  
  tools?: ToolConfig[];
  
  memory?: MemoryConfig;
  
  safety?: SafetyConfig;
  
  rateLimit?: RateLimitConfig;
  
  context?: {
    maxTokens?: number;
    systemPrompt?: string;
    systemPromptFile?: string;
  };
  
  secrets?: Record<string, SecretRef>;
  
  metadata?: Record<string, unknown>;
}

export const SUPPORTED_PROVIDERS = [
  'anthropic',
  'openai',
  'google',
  'azure',
  'bedrock',
  'ollama',
  'together',
  'groq',
  'mistral',
  'cohere',
  'custom'
] as const;

export const COMMON_MODELS: Record<string, string[]> = {
  anthropic: [
    'claude-3-opus-20240229',
    'claude-3-sonnet-20240229',
    'claude-3-haiku-20240307',
    'claude-3-5-sonnet-20241022',
    'claude-opus-4-20250514'
  ],
  openai: [
    'gpt-4-turbo',
    'gpt-4o',
    'gpt-4o-mini',
    'o1',
    'o1-mini',
    'o3-mini'
  ],
  google: [
    'gemini-1.5-pro',
    'gemini-1.5-flash',
    'gemini-2.0-flash',
    'gemini-2.0-pro'
  ]
};

export interface ValidationError {
  path: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationError[];
}
