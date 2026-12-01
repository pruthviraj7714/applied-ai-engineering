import { fileURLToPath } from 'node:url';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { defaultTreeAdapter, parse } from 'parse5';
import type { DefaultTreeAdapterTypes } from 'parse5';

type MarkdownNode = ReturnType<typeof fromMarkdown>['children'][number];

const skippedHtmlTags = new Set(['head', 'script', 'style', 'template']);
const blockHtmlTags = new Set([
  'address', 'article', 'aside', 'blockquote', 'dd', 'div', 'dl', 'dt',
  'figcaption', 'figure', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'tr', 'ul',
]);

export function normalizeText(text: string): string {
  const textWithLf = text.replace(/\r\n?/g, '\n');
  return textWithLf.trim();
}

export function parseMarkdown(markdown: string): string {
  const tree = fromMarkdown(markdown);
  const extractedText = tree.children.map(extractMarkdownText).filter(Boolean).join('\n\n');
  return normalizeText(extractedText);
}

function extractMarkdownText(node: MarkdownNode): string {
  switch (node.type) {
    case 'text':
    case 'inlineCode':
    case 'code':
      return node.value;
    case 'image':
    case 'imageReference':
      return node.alt ?? '';
    case 'break':
      return '\n';
    case 'list':
      return node.children.map(extractMarkdownText).join('\n');
    case 'blockquote':
    case 'listItem':
      return node.children.map(extractMarkdownText).filter(Boolean).join('\n\n');
    default:
      return 'children' in node ? node.children.map(extractMarkdownText).join('') : '';
  }
}

export function parseHtml(html: string): string {
  const tree = parse(html);
  const extractedText = tree.childNodes.map(extractHtmlText).join('')
    .replace(/ +/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n');

  return normalizeText(extractedText);
}

function extractHtmlText(node: DefaultTreeAdapterTypes.ChildNode): string {
  if (defaultTreeAdapter.isTextNode(node)) {
    // Source indentation in ordinary HTML is spacing, not a paragraph break.
    return node.value.replace(/[\t\n\f\r ]+/g, ' ');
  }

  if (!defaultTreeAdapter.isElementNode(node)) return '';

  const { tagName, attrs, childNodes } = node;
  if (skippedHtmlTags.has(tagName) || attrs.some(({ name }) => name === 'hidden')) return '';
  if (tagName === 'br') return '\n';
  if (tagName === 'img') {
    return attrs.find(({ name }) => name === 'alt')?.value.replace(/[\t\n\f\r ]+/g, ' ') ?? '';
  }

  const text = childNodes.map(extractHtmlText).join('');
  if (blockHtmlTags.has(tagName)) return `\n\n${text}\n\n`;
  if (tagName === 'td' || tagName === 'th') return `${text} `;
  return text;
}

export type PdfPageRange = {
  pageNumber: number;
  startOffset: number;
  endOffset: number;
};

export type ParsedPdf = {
  text: string;
  pages: PdfPageRange[];
};

export class PdfParseError extends Error {}

export async function parsePdf(bytes: Uint8Array): Promise<ParsedPdf> {
  const { getDocument, InvalidPDFException, PasswordException } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const pdfjsModule = import.meta.resolve('pdfjs-dist/legacy/build/pdf.mjs');
  const loadingTask = getDocument({
    // PDF.js may take ownership of its input buffer.
    data: new Uint8Array(bytes),
    standardFontDataUrl: fileURLToPath(new URL('../../standard_fonts/', pdfjsModule)),
    cMapUrl: fileURLToPath(new URL('../../cmaps/', pdfjsModule)),
    stopAtErrors: true,
  });

  try {
    const pdf = await loadingTask.promise;
    const pages: PdfPageRange[] = [];
    let text = '';

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const { items } = await page.getTextContent();
      const extractedText = items.map(item => {
        if (!('str' in item)) return '';
        return item.str + (item.hasEOL ? '\n' : '');
      }).join('');
      const pageText = normalizeText(extractedText);
      page.cleanup();

      if (text && pageText) text += '\n\n';
      const startOffset = text.length;
      text += pageText;
      pages.push({ pageNumber, startOffset, endOffset: text.length });
    }

    if (!text) {
      throw new PdfParseError('PDF contains no extractable text. Image-only pages require OCR.');
    }

    return { text, pages };
  } catch (error) {
    if (error instanceof PasswordException) {
      throw new PdfParseError('Password-protected PDFs are unsupported.', { cause: error });
    }
    if (error instanceof InvalidPDFException || (error instanceof Error && error.name === 'UnknownErrorException')) {
      throw new PdfParseError('Could not read PDF content.', { cause: error });
    }
    throw error;
  } finally {
    await loadingTask.destroy();
  }
}
