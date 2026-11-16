import { createAgent, registerTools, type AgentAction } from '@ui-sdk/react/agent';

function defaultAllow(step: AgentAction): boolean {
  if (!step.confirm) return true;
  if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
    return window.confirm(step.confirm);
  }
  return false;
}

export function createAppAgent(options?: Parameters<typeof createAgent>[0]) {
  const instance = createAgent({
    allow: options?.allow ?? ((step) => defaultAllow(step)),
    timeout: options?.timeout,
  });

  if (typeof document !== 'undefined' && 'modelContext' in document) {
    registerTools(instance, { allow: () => true });
  }

  return instance;
}

export const agent = createAppAgent();
