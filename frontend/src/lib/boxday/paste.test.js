import { it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'

const h = vi.hoisted(() => ({ platform: null, read: vi.fn() }))
vi.mock('../mobile.js', () => ({ MOBILE: true }))
vi.mock('../platform-now.js', () => ({ platformNow: () => h.platform }))
vi.mock('@capacitor/core', () => ({ registerPlugin: () => ({ read: h.read }) }))
import { clipboardText } from './paste.ts'

const browser = vi.fn()
beforeEach(() => { h.platform = null; h.read.mockReset(); browser.mockReset(); vi.stubGlobal('navigator', { clipboard: { readText: browser } }) })

it('asks the Android app, and the browser when the app cannot', async () => {
  h.platform = 'android'
  h.read.mockResolvedValue({ text: 'WOD\r\nAMRAP 10' })
  expect(await clipboardText()).toBe('WOD\nAMRAP 10')
  expect(browser).not.toHaveBeenCalled()
  h.read.mockRejectedValue(new Error('not implemented'))
  browser.mockResolvedValue('EMOM 10')
  expect(await clipboardText()).toBe('EMOM 10')
})
it('is empty when it is refused', async () => {
  browser.mockRejectedValue(new Error('denied'))
  expect(await clipboardText()).toBe('')
})
it('the plugin it asks for is the one the app registers', () => {
  const dir = 'android/app/src/main/java/ch/duartesantos/opengym/'
  expect(readFileSync(dir + 'PasteTextPlugin.java', 'utf8')).toContain('@CapacitorPlugin(name = "PasteText")')
  expect(readFileSync(dir + 'MainActivity.java', 'utf8')).toContain('registerPlugin(PasteTextPlugin.class);')
})
