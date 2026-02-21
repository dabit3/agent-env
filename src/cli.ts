#!/usr/bin/env node

import * as fs from 'fs';
import * as path from 'path';
import { parseArgs } from 'util';
import { loadAgentEnv, resolveInheritance, serializeAgentEnv } from './parser.js';
import { validateAgentEnv, checkSecrets } from './validator.js';
import { resolveConfig, toEnvVars, toSafeJson } from './resolver.js';
import { diffConfigs, formatDiff } from './diff.js';
import type { AgentEnvConfig } from './schema.js';

const HELP = `
agent-env - Environment configuration management for AI agents

Usage:
  agent-env <command> [options]

Commands:
  init [name]              Create a new .agentenv file
  validate <file>          Validate configuration file
  check <file>             Check secrets and environment variables
  resolve <file>           Resolve inheritance and show final config
  export <file>            Export configuration to different formats
  diff <file1> <file2>     Compare two configuration files
  get <file> <key>         Get a specific configuration value

Options:
  --format, -f <format>    Output format: yaml, json, env (for export)
  --prefix, -p <prefix>    Environment variable prefix (default: AGENT)
  --quiet, -q              Suppress non-error output
  --help, -h               Show this help message
  --version, -v            Show version

Examples:
  agent-env init my-agent
  agent-env validate .agentenv
  agent-env export .agentenv --format env
  agent-env diff .agentenv.dev .agentenv.prod
  agent-env get .agentenv model.provider
`;

const DEFAULT_CONFIG: AgentEnvConfig = {
  version: '1.0',
  name: 'my-agent',
  description: 'AI agent configuration',
  
  model: {
    provider: 'anthropic',
    model: 'claude-3-5-sonnet-20241022',
    temperature: 0.7,
    maxTokens: 4096
  },
  
  tools: [
    {
      name: 'web_search',
      enabled: true,
      permissions: { read: true, network: true }
    },
    {
      name: 'file_read',
      enabled: true,
      permissions: { read: true }
    },
    {
      name: 'file_write',
      enabled: false,
      permissions: { write: true }
    }
  ],
  
  memory: {
    backend: 'local',
    maxEntries: 1000,
    ttlMs: 86400000
  },
  
  safety: {
    contentFilter: true,
    maxOutputTokens: 8192,
    auditLog: true,
    requireApproval: {
      actions: ['file_write', 'shell_exec']
    }
  },
  
  rateLimit: {
    requestsPerMinute: 30,
    tokensPerMinute: 50000,
    concurrentRequests: 3
  },
  
  context: {
    maxTokens: 128000
  },
  
  secrets: {
    apiKey: {
      env: 'ANTHROPIC_API_KEY',
      required: true
    }
  }
};

async function main() {
  const args = process.argv.slice(2);
  
  if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
    console.log(HELP);
    process.exit(0);
  }
  
  if (args.includes('-v') || args.includes('--version')) {
    console.log('agent-env 1.0.0');
    process.exit(0);
  }
  
  const command = args[0];
  const restArgs = args.slice(1);
  
  try {
    switch (command) {
      case 'init':
        await cmdInit(restArgs);
        break;
      case 'validate':
        await cmdValidate(restArgs);
        break;
      case 'check':
        await cmdCheck(restArgs);
        break;
      case 'resolve':
        await cmdResolve(restArgs);
        break;
      case 'export':
        await cmdExport(restArgs);
        break;
      case 'diff':
        await cmdDiff(restArgs);
        break;
      case 'get':
        await cmdGet(restArgs);
        break;
      default:
        console.error(`Unknown command: ${command}`);
        console.log(HELP);
        process.exit(1);
    }
  } catch (err) {
    console.error(`Error: ${(err as Error).message}`);
    process.exit(1);
  }
}

async function cmdInit(args: string[]) {
  const name = args[0] || 'my-agent';
  const filename = '.agentenv';
  
  if (fs.existsSync(filename)) {
    console.error(`File already exists: ${filename}`);
    process.exit(1);
  }
  
  const config = { ...DEFAULT_CONFIG, name };
  const content = serializeAgentEnv(config, 'yaml');
  fs.writeFileSync(filename, content);
  console.log(`Created ${filename} for agent "${name}"`);
}

async function cmdValidate(args: string[]) {
  const file = args[0];
  if (!file) {
    console.error('Usage: agent-env validate <file>');
    process.exit(1);
  }
  
  const result = loadAgentEnv(file);
  if (result.error || !result.config) {
    console.error(`Parse error: ${result.error}`);
    process.exit(1);
  }
  
  const validation = validateAgentEnv(result.config);
  
  if (validation.warnings.length > 0) {
    console.log('Warnings:');
    for (const w of validation.warnings) {
      console.log(`  - ${w.path}: ${w.message}`);
    }
  }
  
  if (validation.errors.length > 0) {
    console.log('Errors:');
    for (const e of validation.errors) {
      console.log(`  - ${e.path}: ${e.message}`);
    }
    process.exit(1);
  }
  
  console.log('Configuration is valid');
}

async function cmdCheck(args: string[]) {
  const file = args[0];
  if (!file) {
    console.error('Usage: agent-env check <file>');
    process.exit(1);
  }
  
  const result = loadAgentEnv(file);
  if (result.error || !result.config) {
    console.error(`Parse error: ${result.error}`);
    process.exit(1);
  }
  
  const validation = validateAgentEnv(result.config);
  if (!validation.valid) {
    console.error('Configuration has validation errors. Run validate first.');
    process.exit(1);
  }
  
  const secretCheck = checkSecrets(result.config);
  
  if (secretCheck.warnings.length > 0) {
    console.log('Warnings:');
    for (const w of secretCheck.warnings) {
      console.log(`  - ${w.message}`);
    }
  }
  
  if (secretCheck.errors.length > 0) {
    console.log('Missing required secrets:');
    for (const e of secretCheck.errors) {
      console.log(`  - ${e.message}`);
    }
    process.exit(1);
  }
  
  console.log('All secrets and environment variables are configured');
}

async function cmdResolve(args: string[]) {
  const { values, positionals } = parseArgs({
    args,
    options: {
      format: { type: 'string', short: 'f', default: 'yaml' }
    },
    allowPositionals: true
  });
  
  const file = positionals[0];
  if (!file) {
    console.error('Usage: agent-env resolve <file> [--format yaml|json]');
    process.exit(1);
  }
  
  const result = loadAgentEnv(file);
  if (result.error || !result.config) {
    console.error(`Parse error: ${result.error}`);
    process.exit(1);
  }
  
  const resolved = resolveInheritance(result.config, path.resolve(file));
  
  if (values.format === 'json') {
    console.log(JSON.stringify(resolved, null, 2));
  } else {
    console.log(serializeAgentEnv(resolved, 'yaml'));
  }
}

async function cmdExport(args: string[]) {
  const { values, positionals } = parseArgs({
    args,
    options: {
      format: { type: 'string', short: 'f', default: 'yaml' },
      prefix: { type: 'string', short: 'p', default: 'AGENT' }
    },
    allowPositionals: true
  });
  
  const file = positionals[0];
  if (!file) {
    console.error('Usage: agent-env export <file> [--format yaml|json|env]');
    process.exit(1);
  }
  
  const result = loadAgentEnv(file);
  if (result.error || !result.config) {
    console.error(`Parse error: ${result.error}`);
    process.exit(1);
  }
  
  const config = resolveInheritance(result.config, path.resolve(file));
  
  switch (values.format) {
    case 'env': {
      const envVars = toEnvVars(config, values.prefix);
      for (const [key, value] of Object.entries(envVars)) {
        console.log(`${key}=${value}`);
      }
      break;
    }
    case 'json':
      console.log(JSON.stringify(toSafeJson(config), null, 2));
      break;
    case 'yaml':
    default:
      console.log(serializeAgentEnv(config, 'yaml'));
  }
}

async function cmdDiff(args: string[]) {
  if (args.length < 2) {
    console.error('Usage: agent-env diff <file1> <file2>');
    process.exit(1);
  }
  
  const [file1, file2] = args;
  
  const result1 = loadAgentEnv(file1);
  if (result1.error || !result1.config) {
    console.error(`Parse error in ${file1}: ${result1.error}`);
    process.exit(1);
  }
  
  const result2 = loadAgentEnv(file2);
  if (result2.error || !result2.config) {
    console.error(`Parse error in ${file2}: ${result2.error}`);
    process.exit(1);
  }
  
  const config1 = resolveInheritance(result1.config, path.resolve(file1));
  const config2 = resolveInheritance(result2.config, path.resolve(file2));
  
  const diff = diffConfigs(config1, config2);
  
  if (diff.summary.additions === 0 && diff.summary.removals === 0 && diff.summary.changes === 0) {
    console.log('No differences found');
  } else {
    console.log(formatDiff(diff));
  }
}

async function cmdGet(args: string[]) {
  if (args.length < 2) {
    console.error('Usage: agent-env get <file> <key>');
    process.exit(1);
  }
  
  const [file, keyPath] = args;
  
  const result = loadAgentEnv(file);
  if (result.error || !result.config) {
    console.error(`Parse error: ${result.error}`);
    process.exit(1);
  }
  
  const config = resolveInheritance(result.config, path.resolve(file));
  
  const keys = keyPath.split('.');
  let value: unknown = config;
  
  for (const key of keys) {
    if (value === null || typeof value !== 'object') {
      console.error(`Key not found: ${keyPath}`);
      process.exit(1);
    }
    value = (value as Record<string, unknown>)[key];
  }
  
  if (value === undefined) {
    console.error(`Key not found: ${keyPath}`);
    process.exit(1);
  }
  
  if (typeof value === 'object') {
    console.log(JSON.stringify(value, null, 2));
  } else {
    console.log(String(value));
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
