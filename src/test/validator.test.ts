import { test, describe } from 'node:test';
import assert from 'node:assert';
import { validateAgentEnv } from '../validator.js';
import type { AgentEnvConfig } from '../schema.js';

describe('validateAgentEnv', () => {
  test('validates minimal valid config', () => {
    const config: AgentEnvConfig = {
      version: '1.0',
      name: 'test-agent',
      model: {
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022'
      }
    };
    
    const result = validateAgentEnv(config);
    assert.strictEqual(result.valid, true);
    assert.strictEqual(result.errors.length, 0);
  });

  test('rejects config without version', () => {
    const config = {
      name: 'test-agent',
      model: {
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022'
      }
    } as AgentEnvConfig;
    
    const result = validateAgentEnv(config);
    assert.strictEqual(result.valid, false);
    assert.ok(result.errors.some(e => e.path === 'version'));
  });

  test('rejects config without model', () => {
    const config = {
      version: '1.0',
      name: 'test-agent'
    } as AgentEnvConfig;
    
    const result = validateAgentEnv(config);
    assert.strictEqual(result.valid, false);
    assert.ok(result.errors.some(e => e.path === 'model'));
  });

  test('validates temperature range', () => {
    const config: AgentEnvConfig = {
      version: '1.0',
      name: 'test-agent',
      model: {
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022',
        temperature: 2.5
      }
    };
    
    const result = validateAgentEnv(config);
    assert.strictEqual(result.valid, false);
    assert.ok(result.errors.some(e => e.path === 'model.temperature'));
  });

  test('warns on unknown provider', () => {
    const config: AgentEnvConfig = {
      version: '1.0',
      name: 'test-agent',
      model: {
        provider: 'unknown-provider',
        model: 'some-model'
      }
    };
    
    const result = validateAgentEnv(config);
    assert.strictEqual(result.valid, true);
    assert.ok(result.warnings.some(w => w.path === 'model.provider'));
  });

  test('validates tool configurations', () => {
    const config: AgentEnvConfig = {
      version: '1.0',
      name: 'test-agent',
      model: {
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022'
      },
      tools: [
        { name: 'tool1', enabled: true },
        { name: 'tool1', enabled: false } // duplicate
      ]
    };
    
    const result = validateAgentEnv(config);
    assert.strictEqual(result.valid, false);
    assert.ok(result.errors.some(e => e.message.includes('Duplicate')));
  });

  test('validates memory backend', () => {
    const config: AgentEnvConfig = {
      version: '1.0',
      name: 'test-agent',
      model: {
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022'
      },
      memory: {
        backend: 'invalid' as any
      }
    };
    
    const result = validateAgentEnv(config);
    assert.strictEqual(result.valid, false);
    assert.ok(result.errors.some(e => e.path === 'memory.backend'));
  });

  test('warns on no safety controls', () => {
    const config: AgentEnvConfig = {
      version: '1.0',
      name: 'test-agent',
      model: {
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022'
      },
      safety: {
        contentFilter: false
      }
    };
    
    const result = validateAgentEnv(config);
    assert.ok(result.warnings.some(w => w.path === 'safety'));
  });
});
