/**
 * One Markdown renderer for the app preview (src/pages/course/common.tsx) and the student HTML pages (server/render.ts),
 * so what the lecturer approves is what students see (pilot-feedback brief 08 §3.3). Links are shown as plain text, as in the preview.
 */
import { createElement } from 'react';
import remarkGfm from 'remark-gfm';

/** Props for <ReactMarkdown>. `figBase` rewrites "figures/…" picture paths (the app serves them from the files folder). */
export function mdProps(figBase?: string) {
  return {
    remarkPlugins: [remarkGfm],
    components: {
      a: ({ children }: { children?: unknown }) => createElement('span', { className: 'doc-link' }, children as never),
      img: ({ src, alt }: { src?: string; alt?: string }) => createElement('img', { src: figBase && src?.startsWith('figures/') ? `${figBase}${src.slice('figures/'.length)}` : src, alt: alt ?? '' }),
    },
  };
}
