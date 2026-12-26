// Puts images into the text: with "/img", by pasting, and by dropping files.
import { Extension, InputRule, type Command, type Editor, type JSONContent } from '@tiptap/core'
import { NodeSelection, Plugin, TextSelection } from '@tiptap/pm/state'
import { messageOf } from '../../../shared/messages'

interface InsertImagesOptions {
  /** Saves a copy of the image and returns the address that shows it. */
  save: (file: File) => Promise<string>
  /** Shows a problem, or clears the last one for null. */
  onError: (message: string | null) => void
}

const ACCEPTED = 'image/png,image/jpeg,image/gif,image/webp,image/avif'

export const InsertImages = Extension.create<InsertImagesOptions>({
  name: 'insertImages',

  addOptions() {
    return { save: () => Promise.reject(new Error('Images are turned off')), onError: () => {} }
  },

  addInputRules() {
    return [
      new InputRule({
        // At the start of a line or after a space, so "a/img" in an address stays text.
        find: /(^|\s)\/img$/,
        handler: ({ state, range, match }) => {
          state.tr.delete(range.from + match[1].length, range.to)
          chooseFiles((files) => insert(this.editor, files, this.options))
        }
      })
    ]
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handlePaste: (_view, event) => {
            const files = [...(event.clipboardData?.files ?? [])]
            // Word also adds a picture of copied text, and there the text is wanted.
            if (files.length === 0 || event.clipboardData?.getData('text/plain')) return false
            insert(this.editor, files, this.options)
            return true
          },
          handleDrop: (view, event) => {
            const files = [...(event.dataTransfer?.files ?? [])]
            if (files.length === 0) return false
            event.preventDefault()
            const place = view.posAtCoords({ left: event.clientX, top: event.clientY })
            if (place) this.editor.commands.setTextSelection(place.pos)
            insert(this.editor, files, this.options)
            return true
          }
        }
      })
    ]
  }
})

function chooseFiles(onChoose: (files: File[]) => void): void {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = ACCEPTED
  input.multiple = true
  input.hidden = true
  input.onchange = () => {
    input.remove()
    onChoose([...(input.files ?? [])])
  }
  input.oncancel = () => input.remove()
  // On the page while it is open, or the browser may discard it and lose the choice.
  document.body.append(input)
  input.click()
}

/** Saves the files and adds them at the cursor. Files that fail are left out. */
async function insert(
  editor: Editor,
  files: File[],
  { save, onError }: InsertImagesOptions
): Promise<void> {
  const images: JSONContent[] = []
  const problems: string[] = []
  onError(null)
  for (const file of files) {
    try {
      images.push({ type: 'image', attrs: { src: await save(file), alt: file.name } })
    } catch (problem) {
      console.error(problem)
      problems.push(`"${file.name}" could not be added. ${messageOf(problem)}`)
    }
  }
  if (problems.length > 0) onError(problems.join(' '))
  // The document may have been closed while its images were being saved.
  if (images.length > 0 && !editor.isDestroyed) {
    editor.chain().focus().insertContent(images).command(moveBelowImage).run()
  }
}

/** A new image starts out selected, and typing would replace it. */
const moveBelowImage: Command = ({ tr, state }) => {
  if (!(tr.selection instanceof NodeSelection)) return true
  const below = tr.selection.to
  if (!tr.doc.resolve(below).nodeAfter?.isTextblock) {
    tr.insert(below, state.schema.nodes.paragraph.create())
  }
  tr.setSelection(TextSelection.create(tr.doc, below + 1)).scrollIntoView()
  return true
}
