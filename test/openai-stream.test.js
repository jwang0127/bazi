import test from 'node:test';
import assert from 'node:assert/strict';
import { readOpenAIResponse } from '../src/openai-stream.js';

const delta = text => ({ type: 'response.output_text.delta', delta: text });
function stream(...events) {
  const body = events.map(event =>
    `event: ${event.type}\r\ndata: ${JSON.stringify(event)}\r\n\r\n`
  ).join('');
  const bytes = new TextEncoder().encode(body);
  return new Response(new ReadableStream({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    }
  }), { headers: { 'Content-Type': 'text/event-stream' } });
}

test('UTF-8 and event boundaries survive arbitrary chunking without duplicating final text', async () => {
  const output = [{ type: 'message', content: [{ type: 'output_text', text: '近期建议' }] }];
  const response = stream(
    { type: 'response.created' },
    { type: 'response.reasoning_summary_text.delta', delta: 'ignore' },
    delta('近期'), delta('建议'),
    { type: 'response.completed', response: { output } }
  );
  const received = [];
  const result = await readOpenAIResponse(response, part => received.push(part));
  assert.deepEqual(received, ['近期', '建议']);
  assert.equal(result, '近期建议');
});

test('partial output is delivered before an interruption and is not reported as complete', async () => {
  for (const type of ['response.failed', 'response.incomplete', 'error', null]) {
    const events = [delta('已收到')];
    if (type) events.push({ type, message: 'sensitive information' });
    const received = [];
    await assert.rejects(readOpenAIResponse(stream(...events), part => received.push(part)),
      error => !error.message.includes('sensitive information'));
    assert.deepEqual(received, ['已收到']);
  }
});

test('JSON response fallback collects message content only', async () => {
  const response = Response.json({ output: [
    { type: 'reasoning' },
    { type: 'message', content: [{ type: 'output_text', text: '解读' }] }
  ] });
  assert.equal(await readOpenAIResponse(response, () => {}), '解读');
});
