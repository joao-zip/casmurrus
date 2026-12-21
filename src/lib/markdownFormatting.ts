import { EditorSelection, type StateCommand } from '@codemirror/state'

/**
 * Wraps or unwraps the active selection(s) with symmetric Markdown delimiters (e.g. **, *, ~~, `).
 * If nothing is selected, inserts the delimiters and places the cursor between them.
 */
function toggleWrap(marker: string): StateCommand {
  const len = marker.length
  return ({ state, dispatch }) => {
    const changes = state.changeByRange((range) => {
      const { from, to } = range
      const selected = state.sliceDoc(from, to)

      // Check if selection itself starts and ends with marker
      if (
        selected.length >= len * 2 &&
        selected.startsWith(marker) &&
        selected.endsWith(marker)
      ) {
        return {
          changes: { from, to, insert: selected.slice(len, -len) },
          range: EditorSelection.range(from, to - len * 2),
        }
      }

      // Check if marker surrounds the selection just outside
      const before = state.sliceDoc(Math.max(0, from - len), from)
      const after = state.sliceDoc(to, Math.min(state.doc.length, to + len))
      if (before === marker && after === marker) {
        return {
          changes: [
            { from: from - len, to: from, insert: '' },
            { from: to, to: to + len, insert: '' },
          ],
          range: EditorSelection.range(from - len, to - len),
        }
      }

      // Wrap selection or insert empty pair with cursor inside
      const insert = `${marker}${selected}${marker}`
      return {
        changes: { from, to, insert },
        range:
          from === to
            ? EditorSelection.cursor(from + len)
            : EditorSelection.range(from + len, to + len),
      }
    })

    dispatch(
      state.update(changes, {
        scrollIntoView: true,
        userEvent: 'input.format',
      })
    )
    return true
  }
}

export const toggleBold = toggleWrap('**')
export const toggleItalic = toggleWrap('*')
export const toggleStrike = toggleWrap('~~')
export const toggleInlineCode = toggleWrap('`')

export const insertLink: StateCommand = ({ state, dispatch }) => {
  const changes = state.changeByRange((range) => {
    const selected = state.sliceDoc(range.from, range.to)
    if (selected) {
      const isUrl = /^https?:\/\//i.test(selected.trim())
      if (isUrl) {
        const insert = `[texto](${selected.trim()})`
        return {
          changes: { from: range.from, to: range.to, insert },
          range: EditorSelection.range(range.from + 1, range.from + 6),
        }
      }
      const insert = `[${selected}](https://)`
      const urlStart = range.from + selected.length + 3
      return {
        changes: { from: range.from, to: range.to, insert },
        range: EditorSelection.range(urlStart, urlStart + 8),
      }
    }
    const insert = '[texto](https://)'
    return {
      changes: { from: range.from, to: range.to, insert },
      range: EditorSelection.range(range.from + 1, range.from + 6),
    }
  })

  dispatch(
    state.update(changes, {
      scrollIntoView: true,
      userEvent: 'input.format',
    })
  )
  return true
}
