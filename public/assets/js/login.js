// The login at vAMSYS, with PKCE. What the browser must remember until it comes back is in
// sessionStorage, the only storage Debrief uses, and it is deleted as soon as it was read.

const KEY = 'debrief';
const letters = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const random = () => letters(crypto.getRandomValues(new Uint8Array(32)));

export const remember = (values) => sessionStorage.setItem(KEY, JSON.stringify(values));
export const forget = () => sessionStorage.removeItem(KEY);
export function recall() {
  try {
    return JSON.parse(sessionStorage.getItem(KEY));
  } catch {
    return null;
  }
}

/**
 * Leaves for vAMSYS.
 * @param login  { address, client_id, redirect_uri, scope } from our server
 * @param values what is needed afterwards: kind (pilot, staff, setup or check), ticket, consent
 */
export async function goToLogin(login, values) {
  const state = random();
  const verifier = random();
  const challenge = letters(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  remember({ ...values, state, verifier });
  const { address, ...fixed } = login;
  location.assign(`${address}?${new URLSearchParams({ ...fixed, response_type: 'code', state, code_challenge: challenge, code_challenge_method: 'S256' })}`);
}

/**
 * What came back, or null if this isn't a login. Removes the code from the address and from the
 * memory of the browser. Without the right state, it is a login that we didn't start.
 */
export function returnedLogin() {
  const query = new URLSearchParams(location.search);
  if (!query.has('state') || !(query.has('code') || query.has('error'))) return null;
  const known = recall();
  history.replaceState(null, '', location.pathname);
  forget();
  if (!known?.state || known.state !== query.get('state')) return { kind: 'unknown' };
  const { state, ...values } = known;
  return { ...values, code: query.get('code'), refused: !query.has('code') };
}
