import { test, describe } from 'node:test';
import assert from 'node:assert';
import { parseAgentEnv, serializeAgentEnv } from '../parser.js';
import type { AgentEnvConfig } from '../schema.js';

describe('parseAgentEnv', () => {
  test('parses YAML config', () => {
    const yaml = `
version: "1.0"
name: test-agent
model:
  provider: anthropic
  model: claude-3-5-sonnet-20241022
`;
    
    const result = parseAgentEnv(yaml);
    assert.strictEqual(result.error, null);
    assert.strictEqual(result.config?.name, 'test-agent');
    assert.strictEqual(result.config?.model.provider, 'anthropic');
    assert.strictEqual(result.format, 'yaml');
  });

  test('parses JSON config', () => {
    const json = `{
  "version": "1.0",
  "name": "test-agent",
  "model": {
    "provider": "openai",
    "model": "gpt-4o"
  }
}`;
    
    const result = parseAgentEnv(json, 'config.json');
    assert.strictEqual(result.error, null);
    assert.strictEqual(result.config?.name, 'test-agent');
    assert.strictEqual(result.config?.model.provider, 'openai');
    assert.strictEqual(result.format, 'json');
  });

  test('handles invalid YAML', () => {
    const invalid = `
version: "1.0"
name: test-agent
  model: broken indentation
`;
    
    const result = parseAgentEnv(invalid);
    assert.notStrictEqual(result.error, null);
  });

  test('handles empty content', () => {
    const result = parseAgentEnv('');
    assert.notStrictEqual(result.error, null);
  });
});

describe('serializeAgentEnv', () => {
  test('serializes to YAML', () => {
    const config: AgentEnvConfig = {
      version: '1.0',
      name: 'test-agent',
      model: {
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022'
      }
    };
    
    const yaml = serializeAgentEnv(config, 'yaml');
    assert.ok(yaml.includes('version: "1.0"'));
    assert.ok(yaml.includes('name: test-agent'));
    assert.ok(yaml.includes('provider: anthropic'));
  });

  test('serializes to JSON', () => {
    const config: AgentEnvConfig = {
      version: '1.0',
      name: 'test-agent',
      model: {
        provider: 'openai',
        model: 'gpt-4o'
      }
    };
    
    const json = serializeAgentEnv(config, 'json');
    const parsed = JSON.parse(json);
    assert.strictEqual(parsed.name, 'test-agent');
    assert.strictEqual(parsed.model.provider, 'openai');
  });
});
