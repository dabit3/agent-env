import type {
  AgentEnvConfig,
  ValidationError,
  ValidationResult,
  ModelConfig,
  ToolConfig,
  MemoryConfig,
  SafetyConfig
} from './schema.js';
import { SUPPORTED_PROVIDERS, COMMON_MODELS } from './schema.js';

/**
 * Validate an agent environment configuration
 */
export function validateAgentEnv(config: AgentEnvConfig): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationError[] = [];

  // Required fields
  if (!config.version) {
    errors.push({ path: 'version', message: 'Version is required', severity: 'error' });
  } else if (config.version !== '1.0') {
    warnings.push({ path: 'version', message: `Unknown version: ${config.version}`, severity: 'warning' });
  }

  if (!config.name) {
    errors.push({ path: 'name', message: 'Name is required', severity: 'error' });
  }

  if (!config.model) {
    errors.push({ path: 'model', message: 'Model configuration is required', severity: 'error' });
  } else {
    validateModelConfig(config.model, errors, warnings);
  }

  if (config.tools) {
    validateToolsConfig(config.tools, errors, warnings);
  }

  if (config.memory) {
    validateMemoryConfig(config.memory, errors, warnings);
  }

  if (config.safety) {
    validateSafetyConfig(config.safety, errors, warnings);
  }

  if (config.rateLimit) {
    validateRateLimitConfig(config.rateLimit, errors, warnings);
  }

  if (config.context) {
    if (config.context.maxTokens !== undefined && config.context.maxTokens < 100) {
      warnings.push({
        path: 'context.maxTokens',
        message: 'Context maxTokens seems very low',
        severity: 'warning'
      });
    }
  }

  if (config.secrets) {
    for (const [key, ref] of Object.entries(config.secrets)) {
      if (!ref.env) {
        errors.push({
          path: `secrets.${key}`,
          message: 'Secret reference must specify env variable',
          severity: 'error'
        });
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
}

function validateModelConfig(
  model: ModelConfig,
  errors: ValidationError[],
  warnings: ValidationError[]
): void {
  if (!model.provider) {
    errors.push({ path: 'model.provider', message: 'Provider is required', severity: 'error' });
  } else if (!SUPPORTED_PROVIDERS.includes(model.provider as typeof SUPPORTED_PROVIDERS[number])) {
    warnings.push({
      path: 'model.provider',
      message: `Unknown provider: ${model.provider}. Supported: ${SUPPORTED_PROVIDERS.join(', ')}`,
      severity: 'warning'
    });
  }

  if (!model.model) {
    errors.push({ path: 'model.model', message: 'Model name is required', severity: 'error' });
  } else if (model.provider && COMMON_MODELS[model.provider]) {
    if (!COMMON_MODELS[model.provider].includes(model.model)) {
      warnings.push({
        path: 'model.model',
        message: `Model '${model.model}' not in common models for ${model.provider}`,
        severity: 'warning'
      });
    }
  }

  if (model.temperature !== undefined) {
    if (model.temperature < 0 || model.temperature > 2) {
      errors.push({
        path: 'model.temperature',
        message: 'Temperature must be between 0 and 2',
        severity: 'error'
      });
    }
  }

  if (model.topP !== undefined) {
    if (model.topP < 0 || model.topP > 1) {
      errors.push({
        path: 'model.topP',
        message: 'topP must be between 0 and 1',
        severity: 'error'
      });
    }
  }

  if (model.maxTokens !== undefined && model.maxTokens < 1) {
    errors.push({
      path: 'model.maxTokens',
      message: 'maxTokens must be positive',
      severity: 'error'
    });
  }
}

function validateToolsConfig(
  tools: ToolConfig[],
  errors: ValidationError[],
  warnings: ValidationError[]
): void {
  const toolNames = new Set<string>();
  
  for (let i = 0; i < tools.length; i++) {
    const tool = tools[i];
    const prefix = `tools[${i}]`;
    
    if (!tool.name) {
      errors.push({ path: `${prefix}.name`, message: 'Tool name is required', severity: 'error' });
    } else {
      if (toolNames.has(tool.name)) {
        errors.push({
          path: `${prefix}.name`,
          message: `Duplicate tool name: ${tool.name}`,
          severity: 'error'
        });
      }
      toolNames.add(tool.name);
    }

    if (tool.enabled === undefined) {
      warnings.push({
        path: `${prefix}.enabled`,
        message: 'Tool enabled flag not set, defaulting to true',
        severity: 'warning'
      });
    }

    if (tool.rateLimit) {
      if (tool.rateLimit.maxCalls < 1) {
        errors.push({
          path: `${prefix}.rateLimit.maxCalls`,
          message: 'maxCalls must be positive',
          severity: 'error'
        });
      }
      if (tool.rateLimit.windowMs < 1000) {
        warnings.push({
          path: `${prefix}.rateLimit.windowMs`,
          message: 'Rate limit window less than 1 second may cause issues',
          severity: 'warning'
        });
      }
    }

    if (tool.timeout !== undefined && tool.timeout < 100) {
      warnings.push({
        path: `${prefix}.timeout`,
        message: 'Tool timeout less than 100ms may cause frequent failures',
        severity: 'warning'
      });
    }
  }
}

function validateMemoryConfig(
  memory: MemoryConfig,
  errors: ValidationError[],
  warnings: ValidationError[]
): void {
  const validBackends = ['local', 'redis', 'postgres', 'custom'];
  if (!validBackends.includes(memory.backend)) {
    errors.push({
      path: 'memory.backend',
      message: `Invalid backend: ${memory.backend}. Supported: ${validBackends.join(', ')}`,
      severity: 'error'
    });
  }

  if (memory.backend !== 'local' && !memory.connectionString) {
    warnings.push({
      path: 'memory.connectionString',
      message: `Backend '${memory.backend}' typically requires a connectionString`,
      severity: 'warning'
    });
  }

  if (memory.maxEntries !== undefined && memory.maxEntries < 1) {
    errors.push({
      path: 'memory.maxEntries',
      message: 'maxEntries must be positive',
      severity: 'error'
    });
  }

  if (memory.embedding) {
    if (!memory.embedding.provider) {
      errors.push({
        path: 'memory.embedding.provider',
        message: 'Embedding provider is required',
        severity: 'error'
      });
    }
    if (!memory.embedding.model) {
      errors.push({
        path: 'memory.embedding.model',
        message: 'Embedding model is required',
        severity: 'error'
      });
    }
  }
}

function validateSafetyConfig(
  safety: SafetyConfig,
  errors: ValidationError[],
  warnings: ValidationError[]
): void {
  if (safety.maxOutputTokens !== undefined && safety.maxOutputTokens < 1) {
    errors.push({
      path: 'safety.maxOutputTokens',
      message: 'maxOutputTokens must be positive',
      severity: 'error'
    });
  }

  if (safety.requireApproval) {
    if (!safety.requireApproval.actions || safety.requireApproval.actions.length === 0) {
      warnings.push({
        path: 'safety.requireApproval.actions',
        message: 'Approval required but no actions specified',
        severity: 'warning'
      });
    }
  }

  if (!safety.contentFilter && !safety.auditLog) {
    warnings.push({
      path: 'safety',
      message: 'No safety controls enabled (content filter or audit log)',
      severity: 'warning'
    });
  }
}

function validateRateLimitConfig(
  rateLimit: NonNullable<AgentEnvConfig['rateLimit']>,
  errors: ValidationError[],
  warnings: ValidationError[]
): void {
  const fields = ['requestsPerMinute', 'tokensPerMinute', 'tokensPerDay', 'concurrentRequests'] as const;
  
  for (const field of fields) {
    const value = rateLimit[field];
    if (value !== undefined && value < 1) {
      errors.push({
        path: `rateLimit.${field}`,
        message: `${field} must be positive`,
        severity: 'error'
      });
    }
  }
}

/**
 * Check if environment variables for secrets are set
 */
export function checkSecrets(config: AgentEnvConfig): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationError[] = [];

  if (!config.secrets) {
    return { valid: true, errors, warnings };
  }

  for (const [key, ref] of Object.entries(config.secrets)) {
    const envValue = process.env[ref.env];
    
    if (!envValue) {
      if (ref.required !== false && !ref.default) {
        errors.push({
          path: `secrets.${key}`,
          message: `Required environment variable not set: ${ref.env}`,
          severity: 'error'
        });
      } else if (!ref.default) {
        warnings.push({
          path: `secrets.${key}`,
          message: `Environment variable not set: ${ref.env}`,
          severity: 'warning'
        });
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
}
