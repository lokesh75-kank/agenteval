import { defineAdapter } from 'agenteval-core';

// Pass the Agents SDK's run function and your agent for live runs.
// This example checks the final answer only.
export function answerAdapter(run, agent) {
  return defineAdapter({
    async run(input) {
      const { finalOutput } = await run(agent, input.user_message);
      if (typeof finalOutput !== 'string') throw new Error('Expected a text response');
      return { input, finalText: finalOutput, toolCalls: [] };
    },
  });
}
