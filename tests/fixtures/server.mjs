import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout } from 'node:timers/promises'

export async function createServerFixture(t, provider = 'deepseek', { dataDir, token = 'test-access', env = {} } = {}) {
  const reservation = createServer().listen(0, '127.0.0.1')
  await once(reservation, 'listening')
  const port = reservation.address().port
  await new Promise(resolve => reservation.close(resolve))
  const data = dataDir || await mkdtemp(join(tmpdir(), 'b24-vue-chat-'))
  const url = 'http://127.0.0.1:' + port
  const child = spawn(process.execPath, ['--import', './tests/fixtures/services.mjs', '.output/server/index.mjs'], {
    env: {
      PATH: process.env.PATH, HOST: '127.0.0.1', PORT: String(port), CHAT_DATA_DIR: data,
      CHAT_PROVIDER: provider, CHAT_BASE_URL: 'https://provider.test/v1', CHAT_MODEL: 'first-model', CHAT_MODELS: 'second-model',
      CHAT_API_KEY: 'test-provider-key', ...(token && { CHAT_OPERATOR_TOKEN: token }), AI_GATEWAY_API_KEY: 'test-gateway-key',
      GITHUB_OAUTH_CLIENT_ID: 'test-client', GITHUB_OAUTH_CLIENT_SECRET: 'test-client-secret', GITHUB_OAUTH_REDIRECT_URI: url + '/auth/github', ...env
    },
    stdio: ['ignore', 'ignore', 'pipe']
  })
  let errors = ''
  child.stderr.on('data', data => { errors += data })
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const stopped = once(child, 'exit')
      child.kill()
      // A keep-alive connection can delay graceful termination past the test.
      const forceStop = globalThis.setTimeout(() => child.kill('SIGKILL'), 5000)
      try {
        await stopped
      } finally {
        clearTimeout(forceStop)
      }
    }
    if (!dataDir) await rm(data, { recursive: true, force: true })
  })
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null) throw new Error(errors)
    if (await fetch(url + '/api/provider').then(r => r.ok).catch(() => false)) return url
    await setTimeout(100)
  }
  throw new Error('Сервер не запустился. ' + errors)
}
