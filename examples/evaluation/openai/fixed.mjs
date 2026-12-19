import { answerAdapter } from './adapter.mjs';

const adapter = answerAdapter(async () => ({ finalOutput: 'Settings > Billing' }));
export default { adapter, runs: 3, passThreshold: 1 };
