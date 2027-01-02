// Talks to our own server, and to nothing else.

/** A problem that the server named, such as "ended". Without an answer it is "offline". */
export class ApiError extends Error {
  constructor(reason) {
    super(reason);
    this.reason = reason;
  }
}

const post = (address, body, signal) => fetch(address, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal, credentials: 'same-origin', cache: 'no-store', redirect: 'error' });

export async function ask(address, body) {
  let response;
  try {
    response = await post(address, body);
  } catch {
    throw new ApiError('offline');
  }
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(answer.error ?? 'error');
  return answer;
}

/** Says something while the page is being closed. Nobody is there for the answer. */
export const tell = (address, body) => {
  fetch(address, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin', cache: 'no-store', redirect: 'error', keepalive: true }).catch(() => {});
};

/** Reads an answer line by line, while it arrives. It also works if everything comes at once. */
export async function askLines(address, body, onLine) {
  let response;
  try {
    response = await post(address, body);
  } catch {
    throw new ApiError('offline');
  }
  if (!response.ok) throw new ApiError('error');
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let text = '';
  for (;;) {
    const { done, value } = await reader.read().catch(() => { throw new ApiError('offline'); });
    text += value ?? '';
    const lines = text.split('\n');
    text = done ? '' : lines.pop();
    for (const line of lines) if (line.trim()) onLine(JSON.parse(line));
    if (done) return;
  }
}

/** Tries our private files like a visitor, if the server isn't allowed to ask itself. */
export async function tryAddresses(addresses) {
  const texts = await Promise.all(addresses.map((address) => fetch(address, { cache: 'no-store', credentials: 'omit', redirect: 'manual' }).then((r) => (r.ok ? r.text() : '')).catch(() => '')));
  return (texts.find((text) => text.startsWith('Debrief test file')) ?? '').slice(0, 200);
}
