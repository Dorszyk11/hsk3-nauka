import { isSnapshot, restore, snapshot } from './store'

export async function exportBackup(): Promise<'shared' | 'downloaded'> {
  const data = JSON.stringify(snapshot())
  const name = `hsk3-kopia-${new Date().toISOString().slice(0, 10)}.json`
  const file = new File([data], name, { type: 'application/json' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: 'Kopia postępów HSK 3' })
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
  return 'downloaded'
}

export async function importBackup(file: File): Promise<void> {
  let parsed: unknown
  try {
    parsed = JSON.parse(await file.text())
  } catch {
    throw new Error('To nie jest plik kopii zapasowej (nieprawidłowy JSON).')
  }
  if (!isSnapshot(parsed)) throw new Error('Ten plik nie pochodzi z apki HSK 3.')
  await restore(parsed)
}
