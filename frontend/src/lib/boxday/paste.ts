// What is on the clipboard, for the Paste button (views/BoxDay.jsx). The Android app asks its own
// plugin (PasteTextPlugin.java), as a WebView does not let a page read it; elsewhere the browser is
// asked. '' when there is nothing or it was refused: the page then says how to paste by hand.
import { MOBILE } from '../mobile.js'
import { platformNow } from '../platform-now.js'
import { TEXT_MAX } from './read.ts'

const clean = (s: unknown): string => (typeof s === 'string' ? s.replace(/\r\n?/g, '\n').slice(0, TEXT_MAX) : '')

export async function clipboardText(): Promise<string> {
  if (MOBILE && platformNow() === 'android') {
    try {
      const { registerPlugin } = await import('@capacitor/core')
      const r = await registerPlugin<{ read(): Promise<{ text?: string }> }>('PasteText').read()
      return clean(r?.text)
    } catch { /* an app from before the plugin: the browser's way */ }
  }
  try { return clean(await navigator.clipboard?.readText?.()) } catch { return '' }
}
