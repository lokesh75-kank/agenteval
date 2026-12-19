import { citationAdapter } from './adapter.mjs';

const policy = 'Orders ship within two business days.';
const quotes = { valid: policy, fabricated: 'Delivery is guaranteed by noon.' };
const sample = process.env.CITATION_CASE ?? 'valid';
if (!['valid', 'fabricated', 'missing'].includes(sample)) throw new Error('Unknown citation case');
const adapter = citationAdapter(async () => ({
  content: [{
    type: 'text',
    text: quotes[sample] ?? 'Orders ship soon.',
    citations: sample === 'missing' ? [] : [{ document_index: 0, cited_text: quotes[sample] }],
  }],
}), [policy]);
export default { adapter, runs: 1 };
