// Each SSE event may span network chunks, including in the middle of a UTF-8 character.
async function* responseEvents(body) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = done ? '' : blocks.pop();
      for (const block of blocks) {
        const data = block.split(/\r?\n/)
          .filter(line => line.startsWith('data:'))
          .map(line => line.slice(5).trimStart()).join('\n');
        if (!data || data === '[DONE]') continue;
        yield JSON.parse(data);
      }
      if (done) break;
    }
  } finally {
    reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function responseText(payload) {
  return payload?.output?.filter(item => item.type === 'message')
    .flatMap(item => item.content ?? [])
    .filter(part => part.type === 'output_text' || part.type === 'refusal')
    .map(part => part.text ?? part.refusal)
    .join('\n') || '';
}

export async function readOpenAIResponse(response, onText) {
  let text = '';
  function finish(payload) {
    const fullText = responseText(payload);
    if (fullText && !text) onText(fullText);
    if (payload?.status === 'incomplete') throw new Error('模型未完成解读。');
    if (payload?.status === 'failed' || payload?.error) throw new Error('服务端生成失败。');
    return fullText || text;
  }

  if (response.headers.get('content-type')?.includes('application/json')) {
    return finish(await response.json());
  }
  if (!response.body) throw new Error('未收到响应正文。');
  for await (const event of responseEvents(response.body)) {
    switch (event.type) {
      case 'response.output_text.delta':
      case 'response.refusal.delta':
        if (typeof event.delta === 'string' && event.delta) {
          text += event.delta;
          onText(event.delta);
        }
        break;
      case 'response.completed':
        return finish(event.response);
      case 'response.incomplete':
        if (!text) onText(responseText(event.response));
        throw new Error('模型未完成解读。');
      case 'response.failed':
      case 'error':
        throw new Error('服务端生成失败。');
    }
  }
  throw new Error('数据流提前结束，未收到完成信号。');
}
