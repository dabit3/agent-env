import type { AgentEnvConfig, SecretRef } from './schema.js';

export interface ResolvedConfig {
  // Core model settings ready for use
  provider: string;
  model: string;
  temperature: number;
  maxTokens?: number;
  topP?: number;
  
  // Resolved secrets (actual values)
  apiKey?: string;
  
  // Flattened tool permissions
  tools: Map<string, {
    enabled: boolean;
    permissions: {
      read: boolean;
      write: boolean;
      execute: boolean;
      network: boolean;
    };
    rateLimit?: { maxCalls: number; windowMs: number };
    timeout?: number;
  }>;
  
  // Memory configuration
  memory?: {
    backend: string;
    connectionString?: string;
    maxEntries?: number;
    ttlMs?: number;
  };
  
  // Rate limits
  rateLimit: {
    requestsPerMinute: number;
    tokensPerMinute: number;
    tokensPerDay: number;
    concurrentRequests: number;
  };
  
  // Safety settings
  safety: {
    contentFilter: boolean;
    maxOutputTokens?: number;
    blockedTopics: string[];
    requireApproval: string[];
    auditLog: boolean;
  };
  
  // Context settings
  context: {
    maxTokens: number;
    systemPrompt?: string;
  };
  
  // Original config reference
  raw: AgentEnvConfig;
}

/**
 * Resolve configuration to runtime-ready format
 * Substitutes environment variables and applies defaults
 */
export function resolveConfig(config: AgentEnvConfig): ResolvedConfig {
  const resolved: ResolvedConfig = {
    provider: config.model.provider,
    model: config.model.model,
    temperature: config.model.temperature ?? 0.7,
    maxTokens: config.model.maxTokens,
    topP: config.model.topP,
    
    tools: new Map(),
    
    rateLimit: {
      requestsPerMinute: config.rateLimit?.requestsPerMinute ?? 60,
      tokensPerMinute: config.rateLimit?.tokensPerMinute ?? 100000,
      tokensPerDay: config.rateLimit?.tokensPerDay ?? 1000000,
      concurrentRequests: config.rateLimit?.concurrentRequests ?? 5
    },
    
    safety: {
      contentFilter: config.safety?.contentFilter ?? true,
      maxOutputTokens: config.safety?.maxOutputTokens,
      blockedTopics: config.safety?.blockedTopics ?? [],
      requireApproval: config.safety?.requireApproval?.actions ?? [],
      auditLog: config.safety?.auditLog ?? false
    },
    
    context: {
      maxTokens: config.context?.maxTokens ?? 128000,
      systemPrompt: config.context?.systemPrompt
    },
    
    raw: config
  };
  
  // Resolve API key from secrets
  if (config.secrets?.apiKey) {
    resolved.apiKey = resolveSecret(config.secrets.apiKey);
  }
  
  // Resolve tools
  if (config.tools) {
    for (const tool of config.tools) {
      resolved.tools.set(tool.name, {
        enabled: tool.enabled ?? true,
        permissions: {
          read: tool.permissions?.read ?? true,
          write: tool.permissions?.write ?? false,
          execute: tool.permissions?.execute ?? false,
          network: tool.permissions?.network ?? false
        },
        rateLimit: tool.rateLimit,
        timeout: tool.timeout
      });
    }
  }
  
  // Resolve memory
  if (config.memory) {
    resolved.memory = {
      backend: config.memory.backend,
      connectionString: config.memory.connectionString 
        ? resolveEnvVars(config.memory.connectionString)
        : undefined,
      maxEntries: config.memory.maxEntries,
      ttlMs: config.memory.ttlMs
    };
  }
  
  return resolved;
}

/**
 * Resolve a secret reference to its value
 */
function resolveSecret(ref: SecretRef): string | undefined {
  const value = process.env[ref.env];
  if (value) {
    return value;
  }
  if (ref.default) {
    return ref.default;
  }
  return undefined;
}

/**
 * Resolve environment variable placeholders in a string
 * Format: ${VAR_NAME} or $VAR_NAME
 */
export function resolveEnvVars(str: string): string {
  return str.replace(/\$\{([^}]+)\}|\$([A-Z_][A-Z0-9_]*)/gi, (match, braced, plain) => {
    const varName = braced || plain;
    return process.env[varName] ?? match;
  });
}

/**
 * Export resolved config to environment variables format
 */
export function toEnvVars(config: AgentEnvConfig, prefix = 'AGENT'): Record<string, string> {
  const env: Record<string, string> = {};
  
  env[`${prefix}_PROVIDER`] = config.model.provider;
  env[`${prefix}_MODEL`] = config.model.model;
  
  if (config.model.temperature !== undefined) {
    env[`${prefix}_TEMPERATURE`] = String(config.model.temperature);
  }
  if (config.model.maxTokens !== undefined) {
    env[`${prefix}_MAX_TOKENS`] = String(config.model.maxTokens);
  }
  
  if (config.context?.maxTokens !== undefined) {
    env[`${prefix}_CONTEXT_MAX_TOKENS`] = String(config.context.maxTokens);
  }
  
  if (config.rateLimit) {
    if (config.rateLimit.requestsPerMinute !== undefined) {
      env[`${prefix}_RATE_LIMIT_RPM`] = String(config.rateLimit.requestsPerMinute);
    }
    if (config.rateLimit.tokensPerMinute !== undefined) {
      env[`${prefix}_RATE_LIMIT_TPM`] = String(config.rateLimit.tokensPerMinute);
    }
  }
  
  if (config.tools) {
    const enabledTools = config.tools.filter(t => t.enabled !== false).map(t => t.name);
    env[`${prefix}_TOOLS_ENABLED`] = enabledTools.join(',');
  }
  
  if (config.memory) {
    env[`${prefix}_MEMORY_BACKEND`] = config.memory.backend;
    if (config.memory.connectionString) {
      env[`${prefix}_MEMORY_CONNECTION`] = config.memory.connectionString;
    }
  }
  
  return env;
}

/**
 * Export resolved config to JSON (safe, no secrets)
 */
export function toSafeJson(config: AgentEnvConfig): object {
  const safe = { ...config };
  
  // Redact secrets
  if (safe.secrets) {
    const redacted: Record<string, { env: string; redacted: true }> = {};
    for (const [key, ref] of Object.entries(safe.secrets)) {
      redacted[key] = { env: ref.env, redacted: true };
    }
    safe.secrets = redacted as any;
  }
  
  // Redact connection strings
  if (safe.memory?.connectionString) {
    safe.memory = { ...safe.memory, connectionString: '[REDACTED]' };
  }
  
  return safe;
}
