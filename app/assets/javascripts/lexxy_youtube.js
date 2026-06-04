import { Extension, configure } from "lexxy"

const YOUTUBE_RE = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/

function videoId(url) {
  try {
    const m = url.match(YOUTUBE_RE)
    return m ? m[1] : null
  } catch { return null }
}

function embedHtml(id) {
  return `<figure class="lexxy-youtube-embed" style="position:relative;width:100%;padding-bottom:56.25%;overflow:hidden;margin:1.5rem 0;">` +
    `<iframe src="https://www.youtube-nocookie.com/embed/${id}" ` +
    `title="YouTube video" frameborder="0" allowfullscreen loading="lazy" ` +
    `allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" ` +
    `style="position:absolute;inset:0;width:100%;height:100%;border:0;">` +
    `</iframe></figure>`
}

// Auto-embed when a YouTube URL is pasted
document.addEventListener("lexxy:insert-link", (event) => {
  const { url, replaceLinkWith } = event.detail
  const id = videoId(url)
  if (!id) return
  event.preventDefault()
  replaceLinkWith(embedHtml(id), { attachment: true })
})

// Toolbar button icon
const youtubeIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18"
  fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
  <path d="M22.54 6.42a2.78 2.78 0 0 0-1.95-1.96C18.88 4 12 4 12 4s-6.88 0-8.59.46
    A2.78 2.78 0 0 0 1.46 6.42 29 29 0 0 0 1 12a29 29 0 0 0 .46 5.58
    2.78 2.78 0 0 0 1.95 1.96C5.12 20 12 20 12 20s6.88 0 8.59-.46
    a2.78 2.78 0 0 0 1.95-1.96A29 29 0 0 0 23 12a29 29 0 0 0-.46-5.58z"/>
  <polygon points="9.75 15.02 15.5 12 9.75 8.98 9.75 15.02"/>
</svg>`

// Toolbar extension — adds a YouTube button with URL dropdown
class YoutubeExtension extends Extension {
  // Whitelist the embed markup for Lexxy's client-side sanitizer so the
  // iframe (and the figure's inline aspect-ratio style) survive the
  // round-trip back into the editor. Without this, DOMPurify strips the
  // iframe on load and only the empty figure remains.
  get allowedElements() {
    return [
      { tag: "iframe", attributes: [ "src", "title", "frameborder", "allowfullscreen", "loading", "allow", "style", "width", "height" ] },
      { tag: "figure", attributes: [ "class", "style" ] },
      { tag: "figcaption", attributes: [ "class" ] },
      { tag: "img", attributes: [ "src", "alt", "width", "height" ] },
      // Lexxy's editor sanitizer (ALLOWED_HTML_ATTRIBUTES) doesn't list the
      // Action Text attachment attributes, so DOMPurify strips `sgid` from
      // <action-text-attachment> on load/serialize — orphaning the blob and
      // dropping inline images on save. Whitelist the full attachment attr set.
      { tag: "action-text-attachment", attributes: [ "sgid", "content-type", "content", "url", "href", "filename", "filesize", "width", "height", "previewable", "presentation", "caption" ] }
    ]
  }

  initializeToolbar(toolbar) {
    const details = document.createElement("details")
    details.className = "lexxy-editor__toolbar-dropdown"
    // Lexxy's toolbar calls dropdown.close() on every .lexxy-editor__toolbar-dropdown
    // during its update cycle. A bare <details> has no close() method, so it threw
    // ("dropdown.close is not a function"), aborting the editor update that serializes
    // content — which silently dropped freshly-uploaded image attachments on save.
    details.close = () => details.removeAttribute("open")

    const summary = document.createElement("summary")
    summary.className = "lexxy-editor__toolbar-button"
    summary.title = "Embed YouTube video"
    summary.innerHTML = youtubeIcon
    details.appendChild(summary)

    const content = document.createElement("div")
    content.className = "lexxy-editor__toolbar-dropdown-content"
    content.style.cssText = "min-width:260px;padding:0.5rem 0.75rem;"
    content.innerHTML = `
      <form style="display:flex;flex-direction:column;gap:0.5rem;">
        <input type="url" placeholder="https://youtube.com/watch?v=…"
               class="input" style="width:100%;" />
        <div class="lexxy-editor__toolbar-dropdown-actions">
          <button type="submit" class="lexxy-editor__toolbar-button"
                  style="padding:0.25rem 0.75rem;font-size:0.875rem;">Embed</button>
        </div>
      </form>
    `
    details.appendChild(content)

    content.querySelector("form").addEventListener("submit", (e) => {
      e.preventDefault()
      const url = content.querySelector("input").value.trim()
      const id = videoId(url)
      if (!id) {
        content.querySelector("input").style.outline = "2px solid red"
        setTimeout(() => { content.querySelector("input").style.outline = "" }, 1500)
        return
      }

      // Refocus editor so Lexical restores its selection, then insert
      // the embed via the contents API (paste simulation doesn't trigger
      // Lexical's PASTE_COMMAND reliably).
      const ce = this.editorElement.querySelector("[contenteditable]")
      if (ce) ce.focus()

      const contents = this.editorElement.contents
      requestAnimationFrame(() => {
        const nodeKey = contents.createLink(url)
        if (nodeKey) {
          contents.replaceNodeWithHTML(nodeKey, embedHtml(id), { attachment: true })
        }
      })

      content.querySelector("input").value = ""
      details.removeAttribute("open")
    })

    // Insert before the overflow menu (last toolbar item)
    const overflow = toolbar.querySelector('[name="lexxy-dropdown"]')
    toolbar.insertBefore(details, overflow || null)
  }
}

configure({ global: { extensions: [ YoutubeExtension ] } })
