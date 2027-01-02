// A staff or setup login that comes back to the start page. Everything else of the console is in console-live.js.
import { ApiError, ask } from './api.js';
import { createConsole } from './console.js';
import { goToLogin, remember } from './login.js';

export async function finish(back, data) {
  if (back.kind === 'check') {
    // The console goes on with the check. It takes this out of the browser's memory at once.
    remember(back);
    return location.replace('staff/');
  }
  if (back.kind === 'setup') {
    // The setup shows what happened. It knows the owner from its own session, and its page has the token for it.
    const page = new DOMParser().parseFromString(await (await fetch('setup/', { cache: 'no-store' })).text(), 'text/html');
    const { token } = JSON.parse(page.getElementById('data').textContent).session ?? {};
    await ask('api/setup.php', back.refused ? { action: 'login-failed', token } : { action: 'login', token, code: back.code, verifier: back.verifier, ticket: back.ticket }).catch(() => {});
    return location.replace('setup/');
  }
  const server = {
    async login() {
      const answer = await ask('api/staff.php', { action: 'ticket' }).catch(() => ({ error: 'error' }));
      if (answer.error) return answer;
      await goToLogin(answer.login, { kind: 'staff', ticket: answer.ticket });
      return new Promise(() => {}); // the page is about to change
    },
  };
  const app = document.getElementById('app');
  app.className = '';
  const view = createConsole(app, { server, data: { ...data, va: { ...data.va, logos: data.va.logos ?? {} } }, recover: () => location.assign('staff/#code') });
  if (back.refused) return view.showLogin();
  const answer = await ask('api/staff.php', { action: 'login', code: back.code, verifier: back.verifier, ticket: back.ticket }).catch((problem) => ({ error: problem instanceof ApiError && problem.reason === 'busy' ? 'busy' : 'error' }));
  if (answer.ok) return location.replace('staff/');
  return view.showLogin(answer.error === 'expired' ? 'error' : answer.error, answer);
}
