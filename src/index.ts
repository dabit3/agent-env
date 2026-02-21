/**
 * agent-env - Environment configuration management for AI agents
 * 
 * A standardized configuration format for AI agent deployments,
 * providing model settings, tool permissions, memory backends,
 * safety controls, and rate limits.
 */

export * from './schema.js';
export * from './parser.js';
export * from './validator.js';
export * from './resolver.js';
export * from './diff.js';

import { loadAgentEnv, resolveInheritance } from './parser.js';
import { validateAgentEnv, checkSecrets } from './validator.js';
import { resolveConfig } from './resolver.js';
import type { AgentEnvConfig, ValidationResult } from './schema.js';

/**
 * Load, validate, and resolve an agent environment configuration
 * 
 * @param filepath Path to .agentenv file
 * @returns Resolved configuration ready for use
 */
export function loadConfig(filepath: string): {
  config: ReturnType<typeof resolveConfig> | null;
  validation: ValidationResult;
  secretsCheck: ValidationResult;
  error: string | null;
} {
  const result = loadAgentEnv(filepath);
  
  if (result.error || !result.config) {
    return {
      config: null,
      validation: { valid: false, errors: [], warnings: [] },
      secretsCheck: { valid: false, errors: [], warnings: [] },
      error: result.error
    };
  }
  
  let config: AgentEnvConfig;
  try {
    config = resolveInheritance(result.config, filepath);
  } catch (e) {
    return {
      config: null,
      validation: { valid: false, errors: [], warnings: [] },
      secretsCheck: { valid: false, errors: [], warnings: [] },
      error: (e as Error).message
    };
  }
  
  const validation = validateAgentEnv(config);
  const secretsCheck = checkSecrets(config);
  
  if (!validation.valid) {
    return {
      config: null,
      validation,
      secretsCheck,
      error: 'Validation failed'
    };
  }
  
  return {
    config: resolveConfig(config),
    validation,
    secretsCheck,
    error: null
  };
}

/**
 * Quick helper to check if a config file is valid
 */
export function isValidConfig(filepath: string): boolean {
  const { config, validation } = loadConfig(filepath);
  return config !== null && validation.valid;
}
