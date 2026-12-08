import MarkdownIt from 'markdown-it'

// Raw HTML in the source is shown as text (html: false), so the output only
// contains elements markdown-it generates. Links are checked by markdown-it
// (javascript: and similar are dropped) and open in a new tab.
const md = new MarkdownIt({ html: false, linkify: false, breaks: true })

const defaultLinkOpen =
  md.renderer.rules.link_open ??
  ((tokens, index, options, _env, self) => self.renderToken(tokens, index, options))

md.renderer.rules.link_open = (tokens, index, options, env, self) => {
  tokens[index].attrSet('target', '_blank')
  tokens[index].attrSet('rel', 'noopener noreferrer')
  return defaultLinkOpen(tokens, index, options, env, self)
}

/** Renders prompt text as Markdown HTML. Safe to place in the page: raw HTML is not passed through. */
export function renderMarkdown(source: string): string {
  return md.render(source)
}
