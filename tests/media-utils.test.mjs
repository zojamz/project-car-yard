import assert from 'node:assert/strict';
import test from 'node:test';
import { hasCommonsContact, request, safeExt, USER_AGENT } from '../scripts/media-utils.mjs';

test('safeExt accepts MP4 MIME types and URLs', () => {
  assert.equal(safeExt('video/mp4'), '.mp4');
  assert.equal(safeExt('', 'https://cdn.example/clip.mp4?download=1'), '.mp4');
});

test('non-Wikimedia requests need no contact email and do not send one', async (t) => {
  const previousContact = process.env.MEDIA_CONTACT_EMAIL;
  const previousFetch = globalThis.fetch;
  delete process.env.MEDIA_CONTACT_EMAIL;
  let requestHeaders;
  globalThis.fetch = async (_url, options) => {
    requestHeaders = new Headers(options.headers);
    return new Response('{}', { status:200 });
  };
  t.after(() => {
    if (previousContact === undefined) delete process.env.MEDIA_CONTACT_EMAIL;
    else process.env.MEDIA_CONTACT_EMAIL = previousContact;
    globalThis.fetch = previousFetch;
  });

  await request('https://pixabay.com/api/', {}, 0);

  assert.equal(requestHeaders.get('User-Agent'), USER_AGENT);
  assert.equal(requestHeaders.get('User-Agent').includes('mailto:'), false);
});

test('Wikimedia requests require and include a valid contact email', async (t) => {
  const previousContact = process.env.MEDIA_CONTACT_EMAIL;
  const previousFetch = globalThis.fetch;
  delete process.env.MEDIA_CONTACT_EMAIL;
  let calls = 0;
  globalThis.fetch = async (_url, options) => {
    calls++;
    return new Response('{}', { status:200, headers:options.headers });
  };
  t.after(() => {
    if (previousContact === undefined) delete process.env.MEDIA_CONTACT_EMAIL;
    else process.env.MEDIA_CONTACT_EMAIL = previousContact;
    globalThis.fetch = previousFetch;
  });

  assert.equal(hasCommonsContact(), false);
  await assert.rejects(request('https://commons.wikimedia.org/w/api.php', {}, 0), /MEDIA_CONTACT_EMAIL/);
  assert.equal(calls, 0);

  const contact = `${['yard', 'test'].join('+')}@${['example', 'invalid'].join('.')}`;
  process.env.MEDIA_CONTACT_EMAIL = contact;
  assert.equal(hasCommonsContact(), true);
  const response = await request('https://commons.wikimedia.org/w/api.php', {}, 0);
  assert.match(response.headers.get('user-agent'), new RegExp(`mailto:${contact.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  assert.equal(calls, 1);
});

test('long Retry-After values stop retries and preserve the rate-limit status', async (t) => {
  const previousFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response('', { status:429, headers:{ 'retry-after':'120' } });
  };
  t.after(() => { globalThis.fetch = previousFetch; });

  await assert.rejects(request('https://pixabay.com/api/', {}, 0), (error) => {
    assert.equal(error.status, 429);
    assert.equal(error.retryAfterSeconds, 120);
    return true;
  });
  assert.equal(calls, 1);
});
