export function editorKeys(platform = process.platform) {
  const mac = platform === 'darwin'
  return {
    undo: mac ? 'Meta+z' : 'Control+z',
    redo: mac ? 'Meta+Shift+z' : 'Control+y',
    alternateRedo: mac ? 'Meta+Shift+z' : 'Control+Shift+z',
    start: mac ? 'Meta+ArrowUp' : 'Control+Home',
    end: mac ? 'Meta+ArrowDown' : 'Control+End',
    lineStart: mac ? 'Meta+ArrowLeft' : 'Home',
    lineEnd: mac ? 'Meta+ArrowRight' : 'End',
    selectLineEnd: mac ? 'Meta+Shift+ArrowRight' : 'Shift+End',
  }
}
export const keys = editorKeys()
