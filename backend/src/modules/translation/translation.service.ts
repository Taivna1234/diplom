import axios from "axios"
import { askGemini } from "../../utils/gemini"

const LANG_NAMES: Record<string, string> = { mn: "Mongolian (Cyrillic)", en: "English" }
const cache = new Map<string, string>()
let googleBlockedUntil = 0

export class TranslationService {

  /**
   * Translates text. Never throws: if Google Translate is unavailable it can fall back
   * to Gemini (when allowAI is true), and otherwise returns the original text, so a
   * translation problem never hides a book's title or description.
   */
  async translate(text: string, targetLang: string = "mn", opts: { allowAI?: boolean } = {}) {
    if (!text || !text.trim()) return text
    const key = targetLang + "\u0000" + text
    const hit = cache.get(key)
    if (hit !== undefined) return hit

    let out: string | null = null

    if (Date.now() >= googleBlockedUntil) {
      try {
        const response = await axios.post(
          "https://translation.googleapis.com/language/translate/v2",
          { q: text, target: targetLang, format: "text" },
          { params: { key: process.env.GOOGLE_BOOKS_API_KEY }, timeout: 8000 }
        )
        out = response.data?.data?.translations?.[0]?.translatedText ?? null
      } catch (err: any) {
        const status = err?.response?.status
        console.warn(`[translate] Google Translate failed (${status ?? err?.code ?? "error"})`)
        // 401/403: key not allowed for the Translation API: stop retrying for a while
        if (status === 401 || status === 403) googleBlockedUntil = Date.now() + 30 * 60 * 1000
      }
    }

    if (!out && opts.allowAI) {
      try {
        const lang = LANG_NAMES[targetLang] ?? targetLang
        const res = await askGemini(
          `Translate the following text into ${lang}. Reply with the translation only, no notes.\n\n${text}`
        )
        out = res?.trim() || null
      } catch (err: any) {
        console.warn("[translate] Gemini fallback failed:", err?.message ?? err)
      }
    }

    const result = out || text
    if (out) {
      if (cache.size > 2000) cache.clear()
      cache.set(key, result)
    }
    return result
  }

}
