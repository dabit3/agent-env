import { test, describe } from 'node:test';
import assert from 'node:assert';
import { diffConfigs } from '../diff.js';
import type { AgentEnvConfig } from '../schema.js';

describe('diffConfigs', () => {
  test('detects no changes in identical configs', () => {
    const config: AgentEnvConfig = {
      version: '1.0',
      name: 'test-agent',
      model: {
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022'
      }
    };
    
    const diff = diffConfigs(config, config);
    assert.strictEqual(diff.summary.additions, 0);
    assert.strictEqual(diff.summary.removals, 0);
    assert.strictEqual(diff.summary.changes, 0);
  });

  test('detects model changes', () => {
    const config1: AgentEnvConfig = {
      version: '1.0',
      name: 'test-agent',
      model: {
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022',
        temperature: 0.5
      }
    };
    
    const config2: AgentEnvConfig = {
      version: '1.0',
      name: 'test-agent',
      model: {
        provider: 'anthropic',
        model: 'claude-opus-4-20250514',
        temperature: 0.7
      }
    };
    
    const diff = diffConfigs(config1, config2);
    assert.ok(diff.model.some(d => d.path === 'model.model' && d.type === 'changed'));
    assert.ok(diff.model.some(d => d.path === 'model.temperature' && d.type === 'changed'));
  });

  test('detects added fields', () => {
    const config1: AgentEnvConfig = {
      version: '1.0',
      name: 'test-agent',
      model: {
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022'
      }
    };
    
    const config2: AgentEnvConfig = {
      version: '1.0',
      name: 'test-agent',
      model: {
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022',
        temperature: 0.8,
        maxTokens: 4096
      }
    };
    
    const diff = diffConfigs(config1, config2);
    assert.ok(diff.model.some(d => d.path === 'model.temperature' && d.type === 'added'));
    assert.ok(diff.model.some(d => d.path === 'model.maxTokens' && d.type === 'added'));
    assert.strictEqual(diff.summary.additions, 2);
  });

  test('detects removed fields', () => {
    const config1: AgentEnvConfig = {
      version: '1.0',
      name: 'test-agent',
      model: {
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022',
        temperature: 0.8
      }
    };
    
    const config2: AgentEnvConfig = {
      version: '1.0',
      name: 'test-agent',
      model: {
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022'
      }
    };
    
    const diff = diffConfigs(config1, config2);
    assert.ok(diff.model.some(d => d.path === 'model.temperature' && d.type === 'removed'));
    assert.strictEqual(diff.summary.removals, 1);
  });

  test('detects tool changes', () => {
    const config1: AgentEnvConfig = {
      version: '1.0',
      name: 'test-agent',
      model: { provider: 'anthropic', model: 'claude-3-5-sonnet-20241022' },
      tools: [
        { name: 'web_search', enabled: true },
        { name: 'file_read', enabled: true }
      ]
    };
    
    const config2: AgentEnvConfig = {
      version: '1.0',
      name: 'test-agent',
      model: { provider: 'anthropic', model: 'claude-3-5-sonnet-20241022' },
      tools: [
        { name: 'web_search', enabled: false },
        { name: 'shell_exec', enabled: true }
      ]
    };
    
    const diff = diffConfigs(config1, config2);
    assert.ok(diff.tools.some(t => t.name === 'web_search' && t.type === 'changed'));
    assert.ok(diff.tools.some(t => t.name === 'file_read' && t.type === 'removed'));
    assert.ok(diff.tools.some(t => t.name === 'shell_exec' && t.type === 'added'));
  });
});
