import { answerAdapter } from './adapter.mjs';

// Offline test double. Start a new process for each three-run example.
const answers = ['Settings > Billing', 'Open your profile', 'Settings > Billing'];
let index = 0;
const adapter = answerAdapter(async () => ({ finalOutput: answers[index++] }));
export default { adapter, runs: 3, passThreshold: 1 };
