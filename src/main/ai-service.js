/**
 * Multi-provider AI service.
 * Dispatches to Claude, OpenAI, Gemini, or OpenRouter based on config.
 */

async function callAI(config, messages, systemPrompt) {
  const { activeProvider, providers, maxTokens = 4096 } = config;
  const providerConfig = providers?.[activeProvider];

  if (!providerConfig?.apiKey) {
    return { success: false, error: 'No API key configured for ' + activeProvider };
  }

  const { apiKey, model } = providerConfig;

  try {
    switch (activeProvider) {
      case 'claude':
        return await callClaude(apiKey, model, messages, systemPrompt, maxTokens);
      case 'openai':
        return await callOpenAI(apiKey, model, messages, systemPrompt, maxTokens);
      case 'gemini':
        return await callGemini(apiKey, model, messages, systemPrompt, maxTokens);
      case 'openrouter':
        return await callOpenAI(apiKey, model, messages, systemPrompt, maxTokens, 'https://openrouter.ai/api/v1/chat/completions');
      default:
        return { success: false, error: 'Unknown provider: ' + activeProvider };
    }
  } catch (err) {
    return { success: false, error: err.message || String(err) };
  }
}

/**
 * Stream AI responses. Calls onChunk(text) for each token/chunk received.
 * Returns the full content when done.
 */
async function streamAI(config, messages, systemPrompt, onChunk) {
  const { activeProvider, providers, maxTokens = 4096 } = config;
  const providerConfig = providers?.[activeProvider];

  if (!providerConfig?.apiKey) {
    return { success: false, error: 'No API key configured for ' + activeProvider };
  }

  const { apiKey, model } = providerConfig;

  try {
    switch (activeProvider) {
      case 'claude':
        return await streamClaude(apiKey, model, messages, systemPrompt, maxTokens, onChunk);
      case 'openai':
        return await streamOpenAI(apiKey, model, messages, systemPrompt, maxTokens, onChunk);
      case 'gemini':
        return await streamGemini(apiKey, model, messages, systemPrompt, maxTokens, onChunk);
      case 'openrouter':
        return await streamOpenAI(apiKey, model, messages, systemPrompt, maxTokens, onChunk, 'https://openrouter.ai/api/v1/chat/completions');
      default:
        return { success: false, error: 'Unknown provider: ' + activeProvider };
    }
  } catch (err) {
    return { success: false, error: err.message || String(err) };
  }
}

async function callClaude(apiKey, model, messages, system, maxTokens) {
  const body = {
    model: model || 'claude-sonnet-4-5-20250929',
    max_tokens: maxTokens,
    messages: messages.map((m) => ({ role: m.role, content: m.content })),
  };
  if (system) body.system = system;

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(body),
  });

  const data = await res.json();
  if (!res.ok) {
    return { success: false, error: data.error?.message || JSON.stringify(data) };
  }

  const content = data.content?.map((b) => b.text).join('') || '';
  return { success: true, content, usage: data.usage };
}

async function streamClaude(apiKey, model, messages, system, maxTokens, onChunk) {
  const body = {
    model: model || 'claude-sonnet-4-5-20250929',
    max_tokens: maxTokens,
    stream: true,
    messages: messages.map((m) => ({ role: m.role, content: m.content })),
  };
  if (system) body.system = system;

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const data = await res.json();
    return { success: false, error: data.error?.message || JSON.stringify(data) };
  }

  let fullContent = '';
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      if (line.startsWith('data: ')) {
        const jsonStr = line.slice(6).trim();
        if (!jsonStr || jsonStr === '[DONE]') continue;
        try {
          const event = JSON.parse(jsonStr);
          if (event.type === 'content_block_delta' && event.delta?.text) {
            fullContent += event.delta.text;
            onChunk(event.delta.text);
          }
        } catch {
          // ignore parse errors in stream
        }
      }
    }
  }

  return { success: true, content: fullContent };
}

async function callOpenAI(apiKey, model, messages, system, maxTokens, baseUrl) {
  const url = baseUrl || 'https://api.openai.com/v1/chat/completions';
  const msgs = [];
  if (system) msgs.push({ role: 'system', content: system });
  msgs.push(...messages.map((m) => ({ role: m.role, content: m.content })));

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + apiKey,
    },
    body: JSON.stringify({
      model: model || 'gpt-4o',
      messages: msgs,
      max_tokens: maxTokens,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    return { success: false, error: data.error?.message || JSON.stringify(data) };
  }

  const content = data.choices?.[0]?.message?.content || '';
  return { success: true, content, usage: data.usage };
}

async function streamOpenAI(apiKey, model, messages, system, maxTokens, onChunk, baseUrl) {
  const url = baseUrl || 'https://api.openai.com/v1/chat/completions';
  const msgs = [];
  if (system) msgs.push({ role: 'system', content: system });
  msgs.push(...messages.map((m) => ({ role: m.role, content: m.content })));

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + apiKey,
    },
    body: JSON.stringify({
      model: model || 'gpt-4o',
      messages: msgs,
      max_tokens: maxTokens,
      stream: true,
    }),
  });

  if (!res.ok) {
    const data = await res.json();
    return { success: false, error: data.error?.message || JSON.stringify(data) };
  }

  let fullContent = '';
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      if (line.startsWith('data: ')) {
        const jsonStr = line.slice(6).trim();
        if (!jsonStr || jsonStr === '[DONE]') continue;
        try {
          const event = JSON.parse(jsonStr);
          const delta = event.choices?.[0]?.delta?.content;
          if (delta) {
            fullContent += delta;
            onChunk(delta);
          }
        } catch {
          // ignore parse errors in stream
        }
      }
    }
  }

  return { success: true, content: fullContent };
}

async function callGemini(apiKey, model, messages, system, maxTokens) {
  const modelId = model || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${apiKey}`;

  const contents = [];
  for (const m of messages) {
    contents.push({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    });
  }

  const body = { contents, generationConfig: { maxOutputTokens: maxTokens } };
  if (system) {
    body.systemInstruction = { parts: [{ text: system }] };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = await res.json();
  if (!res.ok) {
    return { success: false, error: data.error?.message || JSON.stringify(data) };
  }

  const content = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
  return { success: true, content, usage: data.usageMetadata };
}

async function streamGemini(apiKey, model, messages, system, maxTokens, onChunk) {
  const modelId = model || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:streamGenerateContent?alt=sse&key=${apiKey}`;

  const contents = [];
  for (const m of messages) {
    contents.push({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    });
  }

  const body = { contents, generationConfig: { maxOutputTokens: maxTokens } };
  if (system) {
    body.systemInstruction = { parts: [{ text: system }] };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const data = await res.json();
    return { success: false, error: data.error?.message || JSON.stringify(data) };
  }

  let fullContent = '';
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      if (line.startsWith('data: ')) {
        const jsonStr = line.slice(6).trim();
        if (!jsonStr || jsonStr === '[DONE]') continue;
        try {
          const event = JSON.parse(jsonStr);
          const parts = event.candidates?.[0]?.content?.parts;
          if (parts) {
            for (const part of parts) {
              if (part.text) {
                fullContent += part.text;
                onChunk(part.text);
              }
            }
          }
        } catch {
          // ignore parse errors in stream
        }
      }
    }
  }

  return { success: true, content: fullContent };
}

async function validateKey(provider, apiKey) {
  try {
    switch (provider) {
      case 'claude':
        return await callClaude(apiKey, 'claude-sonnet-4-5-20250929', [{ role: 'user', content: 'Hi' }], null, 16);
      case 'openai':
        return await callOpenAI(apiKey, 'gpt-4o-mini', [{ role: 'user', content: 'Hi' }], null, 16);
      case 'gemini':
        return await callGemini(apiKey, 'gemini-2.0-flash', [{ role: 'user', content: 'Hi' }], null, 16);
      case 'openrouter':
        return await callOpenAI(apiKey, 'openai/gpt-4o-mini', [{ role: 'user', content: 'Hi' }], null, 16, 'https://openrouter.ai/api/v1/chat/completions');
      default:
        return { success: false, error: 'Unknown provider' };
    }
  } catch (err) {
    return { success: false, error: err.message || String(err) };
  }
}

module.exports = { callAI, streamAI, validateKey };
