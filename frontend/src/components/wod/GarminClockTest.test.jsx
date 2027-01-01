// @vitest-environment happy-dom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import GarminClockTest from './GarminClockTest.jsx'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const say = async answer => {
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  const api = vi.fn(answer)
  await act(async () => { root.render(<GarminClockTest api={api} wait={20} />) })
  await act(async () => { host.querySelector('button, [role="button"], .lrow').click(); await new Promise(r => setTimeout(r, 40)) })
  const text = host.textContent
  act(() => root.unmount())
  return { api, text }
}

it('sends two minutes and says what came of it', async () => {
  const ok = await say(async () => ({ status: 'SUCCESS' }))
  const sent = JSON.parse(ok.api.mock.calls[0][1].json)
  expect([ok.api.mock.calls[0][0], sent.s]).toEqual(['garminClock', [120]])
  expect(ok.text).toContain('Sent. Look at your watch.')
  expect((await say(async () => ({ status: 'NO_WATCH' }))).text).toContain('NO_WATCH')
  expect((await say(async () => null)).text).toContain('NO_LINK')
  expect((await say(() => new Promise(() => {}))).text).toContain('NO_ANSWER')
})

it('the phone and the watch app name the same app and the same fields', () => {
  const read = f => readFileSync(new URL('../../../' + f, import.meta.url), 'utf8')
  const id = read('garmin-wod/manifest.xml').match(/<iq:application id="([0-9a-f]{32})"/)[1]
  expect(read('android/app/src/ciq/java/ch/duartesantos/opengym/GarminLink.java').includes(`WOD_APP_ID = "${id}"`)).toBe(true)
  const watch = read('garmin-wod/source/App.mc')
  for (const f of ['from', 'title', 's', 'k', 'n', 'names', 'up', 'paused', 'done']) expect(watch.includes(`["${f}"]`), f).toBe(true)
})
