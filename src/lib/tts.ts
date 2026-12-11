// Wymowa przez syntezę mowy wbudowaną w iOS (głos chiński działa też offline).
let voice: SpeechSynthesisVoice | null = null

function pickVoice(): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === 'undefined') return null
  const vs = speechSynthesis.getVoices().filter((v) => /^zh[-_]CN/i.test(v.lang) || /^cmn/i.test(v.lang))
  const pref = ['Tingting', 'Li-mu', 'Yu-shu', 'Lilian', 'Meijia']
  for (const name of pref) {
    const v = vs.find((x) => x.name.includes(name))
    if (v) return v
  }
  return vs[0] ?? null
}

if (typeof speechSynthesis !== 'undefined') {
  voice = pickVoice()
  speechSynthesis.addEventListener?.('voiceschanged', () => {
    voice = pickVoice()
  })
}

export function canSpeak(): boolean {
  return typeof speechSynthesis !== 'undefined'
}

export function speak(text: string, rate = 0.8): void {
  if (!canSpeak()) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'zh-CN'
  if (voice) u.voice = voice
  u.rate = rate
  speechSynthesis.speak(u)
}
