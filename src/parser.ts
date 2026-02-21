import * as fs from 'fs';
import * as path from 'path';
import YAML from 'yaml';
import type { AgentEnvConfig } from './schema.js';

export interface ParseResult {
  config: AgentEnvConfig | null;
  error: string | null;
  format: 'yaml' | 'json' | 'agentenv';
}

/**
 * Parse .agentenv file content
 * Supports YAML, JSON, and custom .agentenv format
 */
export function parseAgentEnv(content: string, filename?: string): ParseResult {
  const ext = filename ? path.extname(filename).toLowerCase() : '';
  
  // Try JSON first if it looks like JSON or has .json extension
  if (ext === '.json' || content.trim().startsWith('{')) {
    try {
      const config = JSON.parse(content) as AgentEnvConfig;
      return { config, error: null, format: 'json' };
    } catch (e) {
      if (ext === '.json') {
        return { config: null, error: `Invalid JSON: ${(e as Error).message}`, format: 'json' };
      }
      // Fall through to try YAML
    }
  }
  
  // Try YAML (also handles .agentenv and .yml/.yaml)
  try {
    const config = YAML.parse(content) as AgentEnvConfig;
    if (config && typeof config === 'object') {
      return { config, error: null, format: ext === '.agentenv' ? 'agentenv' : 'yaml' };
    }
    return { config: null, error: 'Empty or invalid configuration', format: 'yaml' };
  } catch (e) {
    return { config: null, error: `Parse error: ${(e as Error).message}`, format: 'yaml' };
  }
}

/**
 * Load and parse an agent environment file
 */
export function loadAgentEnv(filepath: string): ParseResult {
  if (!fs.existsSync(filepath)) {
    return { config: null, error: `File not found: ${filepath}`, format: 'yaml' };
  }
  
  const content = fs.readFileSync(filepath, 'utf-8');
  return parseAgentEnv(content, filepath);
}

/**
 * Resolve extends/inheritance chain
 */
export function resolveInheritance(
  config: AgentEnvConfig,
  basePath: string,
  visited: Set<string> = new Set()
): AgentEnvConfig {
  if (!config.extends) {
    return config;
  }
  
  const extendsPath = path.resolve(path.dirname(basePath), config.extends);
  
  if (visited.has(extendsPath)) {
    throw new Error(`Circular inheritance detected: ${extendsPath}`);
  }
  visited.add(extendsPath);
  
  const parentResult = loadAgentEnv(extendsPath);
  if (parentResult.error || !parentResult.config) {
    throw new Error(`Failed to load parent config ${config.extends}: ${parentResult.error}`);
  }
  
  const resolvedParent = resolveInheritance(parentResult.config, extendsPath, visited);
  
  // Deep merge parent with child (child overrides)
  return deepMerge(resolvedParent, config);
}

/**
 * Deep merge two objects
 */
function deepMerge(base: AgentEnvConfig, override: AgentEnvConfig): AgentEnvConfig {
  const result = { ...base };
  
  for (const key of Object.keys(override) as (keyof AgentEnvConfig)[]) {
    if (key === 'extends') {
      continue; // Don't copy extends to merged result
    }
    
    const overrideVal = override[key];
    const baseVal = result[key];
    
    if (
      overrideVal !== null &&
      overrideVal !== undefined &&
      typeof overrideVal === 'object' &&
      !Array.isArray(overrideVal) &&
      baseVal !== null &&
      baseVal !== undefined &&
      typeof baseVal === 'object' &&
      !Array.isArray(baseVal)
    ) {
      // Deep merge objects
      (result as Record<string, unknown>)[key] = {
        ...(baseVal as object),
        ...(overrideVal as object)
      };
    } else if (overrideVal !== undefined) {
      (result as Record<string, unknown>)[key] = overrideVal;
    }
  }
  
  return result;
}

/**
 * Serialize config to string
 */
export function serializeAgentEnv(
  config: AgentEnvConfig,
  format: 'yaml' | 'json' = 'yaml'
): string {
  if (format === 'json') {
    return JSON.stringify(config, null, 2);
  }
  return YAML.stringify(config, { indent: 2 });
}
