import type { AgentEnvConfig, ToolConfig } from './schema.js';

export interface ConfigDiff {
  summary: {
    additions: number;
    removals: number;
    changes: number;
  };
  model: FieldDiff[];
  tools: ToolDiff[];
  memory: FieldDiff[];
  safety: FieldDiff[];
  rateLimit: FieldDiff[];
  context: FieldDiff[];
  other: FieldDiff[];
}

export interface FieldDiff {
  path: string;
  type: 'added' | 'removed' | 'changed';
  oldValue?: unknown;
  newValue?: unknown;
}

export interface ToolDiff {
  name: string;
  type: 'added' | 'removed' | 'changed';
  changes?: FieldDiff[];
}

/**
 * Compare two agent environment configurations
 */
export function diffConfigs(
  oldConfig: AgentEnvConfig,
  newConfig: AgentEnvConfig
): ConfigDiff {
  const diff: ConfigDiff = {
    summary: { additions: 0, removals: 0, changes: 0 },
    model: [],
    tools: [],
    memory: [],
    safety: [],
    rateLimit: [],
    context: [],
    other: []
  };

  // Compare model config
  diff.model = diffObjects(
    oldConfig.model as unknown as Record<string, unknown>,
    newConfig.model as unknown as Record<string, unknown>,
    'model'
  );

  // Compare tools
  diff.tools = diffTools(oldConfig.tools || [], newConfig.tools || []);

  // Compare memory
  if (oldConfig.memory || newConfig.memory) {
    diff.memory = diffObjects(
      (oldConfig.memory || {}) as unknown as Record<string, unknown>,
      (newConfig.memory || {}) as unknown as Record<string, unknown>,
      'memory'
    );
  }

  // Compare safety
  if (oldConfig.safety || newConfig.safety) {
    diff.safety = diffObjects(
      (oldConfig.safety || {}) as unknown as Record<string, unknown>,
      (newConfig.safety || {}) as unknown as Record<string, unknown>,
      'safety'
    );
  }

  // Compare rate limits
  if (oldConfig.rateLimit || newConfig.rateLimit) {
    diff.rateLimit = diffObjects(
      (oldConfig.rateLimit || {}) as unknown as Record<string, unknown>,
      (newConfig.rateLimit || {}) as unknown as Record<string, unknown>,
      'rateLimit'
    );
  }

  // Compare context
  if (oldConfig.context || newConfig.context) {
    diff.context = diffObjects(
      (oldConfig.context || {}) as unknown as Record<string, unknown>,
      (newConfig.context || {}) as unknown as Record<string, unknown>,
      'context'
    );
  }

  // Compare top-level fields
  const topLevelFields = ['name', 'description', 'version'] as const;
  for (const field of topLevelFields) {
    const oldVal = oldConfig[field];
    const newVal = newConfig[field];
    if (oldVal !== newVal) {
      diff.other.push(makeDiff(field, oldVal, newVal));
    }
  }

  // Calculate summary
  const allDiffs = [
    ...diff.model,
    ...diff.memory,
    ...diff.safety,
    ...diff.rateLimit,
    ...diff.context,
    ...diff.other
  ];
  
  for (const d of allDiffs) {
    if (d.type === 'added') diff.summary.additions++;
    else if (d.type === 'removed') diff.summary.removals++;
    else diff.summary.changes++;
  }
  
  for (const t of diff.tools) {
    if (t.type === 'added') diff.summary.additions++;
    else if (t.type === 'removed') diff.summary.removals++;
    else if (t.changes) diff.summary.changes += t.changes.length;
  }

  return diff;
}

function diffObjects(
  oldObj: Record<string, unknown>,
  newObj: Record<string, unknown>,
  prefix: string
): FieldDiff[] {
  const diffs: FieldDiff[] = [];
  const allKeys = new Set([...Object.keys(oldObj), ...Object.keys(newObj)]);

  for (const key of allKeys) {
    const path = `${prefix}.${key}`;
    const oldVal = oldObj[key];
    const newVal = newObj[key];

    if (oldVal === undefined && newVal !== undefined) {
      diffs.push({ path, type: 'added', newValue: newVal });
    } else if (oldVal !== undefined && newVal === undefined) {
      diffs.push({ path, type: 'removed', oldValue: oldVal });
    } else if (!deepEqual(oldVal, newVal)) {
      diffs.push({ path, type: 'changed', oldValue: oldVal, newValue: newVal });
    }
  }

  return diffs;
}

function diffTools(oldTools: ToolConfig[], newTools: ToolConfig[]): ToolDiff[] {
  const diffs: ToolDiff[] = [];
  const oldMap = new Map(oldTools.map(t => [t.name, t]));
  const newMap = new Map(newTools.map(t => [t.name, t]));

  // Check for removed and changed tools
  for (const [name, oldTool] of oldMap) {
    const newTool = newMap.get(name);
    if (!newTool) {
      diffs.push({ name, type: 'removed' });
    } else {
      const changes = diffObjects(
        oldTool as unknown as Record<string, unknown>,
        newTool as unknown as Record<string, unknown>,
        `tools.${name}`
      );
      if (changes.length > 0) {
        diffs.push({ name, type: 'changed', changes });
      }
    }
  }

  // Check for added tools
  for (const [name] of newMap) {
    if (!oldMap.has(name)) {
      diffs.push({ name, type: 'added' });
    }
  }

  return diffs;
}

function makeDiff(path: string, oldVal: unknown, newVal: unknown): FieldDiff {
  if (oldVal === undefined) {
    return { path, type: 'added', newValue: newVal };
  }
  if (newVal === undefined) {
    return { path, type: 'removed', oldValue: oldVal };
  }
  return { path, type: 'changed', oldValue: oldVal, newValue: newVal };
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null) return a === b;
  
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((val, i) => deepEqual(val, b[i]));
  }
  
  if (typeof a === 'object' && typeof b === 'object') {
    const aKeys = Object.keys(a as object);
    const bKeys = Object.keys(b as object);
    if (aKeys.length !== bKeys.length) return false;
    return aKeys.every(key => deepEqual(
      (a as Record<string, unknown>)[key],
      (b as Record<string, unknown>)[key]
    ));
  }
  
  return false;
}

/**
 * Format diff for terminal output
 */
export function formatDiff(diff: ConfigDiff): string {
  const lines: string[] = [];
  
  lines.push(`Summary: +${diff.summary.additions} -${diff.summary.removals} ~${diff.summary.changes}`);
  lines.push('');

  const formatValue = (v: unknown): string => {
    if (typeof v === 'object') return JSON.stringify(v);
    return String(v);
  };

  const printDiffs = (diffs: FieldDiff[], section: string) => {
    if (diffs.length === 0) return;
    lines.push(`[${section}]`);
    for (const d of diffs) {
      if (d.type === 'added') {
        lines.push(`  + ${d.path}: ${formatValue(d.newValue)}`);
      } else if (d.type === 'removed') {
        lines.push(`  - ${d.path}: ${formatValue(d.oldValue)}`);
      } else {
        lines.push(`  ~ ${d.path}: ${formatValue(d.oldValue)} -> ${formatValue(d.newValue)}`);
      }
    }
    lines.push('');
  };

  printDiffs(diff.model, 'Model');
  printDiffs(diff.memory, 'Memory');
  printDiffs(diff.safety, 'Safety');
  printDiffs(diff.rateLimit, 'Rate Limits');
  printDiffs(diff.context, 'Context');
  printDiffs(diff.other, 'Other');

  if (diff.tools.length > 0) {
    lines.push('[Tools]');
    for (const t of diff.tools) {
      if (t.type === 'added') {
        lines.push(`  + ${t.name} (added)`);
      } else if (t.type === 'removed') {
        lines.push(`  - ${t.name} (removed)`);
      } else if (t.changes) {
        lines.push(`  ~ ${t.name}:`);
        for (const c of t.changes) {
          const shortPath = c.path.split('.').slice(-1)[0];
          if (c.type === 'changed') {
            lines.push(`      ${shortPath}: ${formatValue(c.oldValue)} -> ${formatValue(c.newValue)}`);
          }
        }
      }
    }
    lines.push('');
  }

  return lines.join('\n');
}
