import { defineAdapter } from 'agenteval-core';

// For Claude Messages responses with plain-text document citations.
// Keep the original documents in request order.
export function citationAdapter(send, documents) {
  return defineAdapter({
    async run(input) {
      const message = await send(input.user_message);
      const blocks = message.content.filter(block => block.type === 'text');
      const citations = blocks.flatMap(block => (block.citations ?? []).map(ref => {
        const quote = ref.cited_text;
        const source = documents[ref.document_index];
        if (!Number.isInteger(ref.document_index) || typeof source !== 'string' ||
            !source.trim() || typeof quote !== 'string' || !quote.trim()) {
          throw new Error('Missing quote or source text');
        }
        return { quote, source };
      }));
      if (!citations.length) throw new Error('No document citations');
      return { input, finalText: blocks.map(b => b.text).join(''), toolCalls: [], citations };
    },
  });
}
