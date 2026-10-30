import zlib from 'zlib';
import { createRequire } from 'module';

// Polyfill DOMMatrix, ImageData and Path2D in global scope for Node.js / Vercel Serverless runtimes
if (typeof globalThis !== 'undefined') {
  if (!globalThis.DOMMatrix) {
    globalThis.DOMMatrix = class DOMMatrix {
      a = 1; b = 0; c = 0; d = 1; e = 0; f = 0;
      m11 = 1; m12 = 0; m21 = 0; m22 = 1; m41 = 0; m42 = 0;
      constructor(init?: any) {
        if (Array.isArray(init)) {
          this.a = init[0] ?? 1; this.b = init[1] ?? 0;
          this.c = init[2] ?? 0; this.d = init[3] ?? 1;
          this.e = init[4] ?? 0; this.f = init[5] ?? 0;
        }
      }
      multiply() { return this; }
      inverse() { return this; }
      translate() { return this; }
      scale() { return this; }
      rotate() { return this; }
      transformPoint(p?: any) { return p || { x: 0, y: 0 }; }
    } as any;
  }
  if (!globalThis.Path2D) {
    globalThis.Path2D = class Path2D {} as any;
  }
}

const customRequire = typeof require === 'function' ? require : createRequire(import.meta.url);

export interface PageContent {
  pageNumber: number;
  text: string;
  hasTables?: boolean;
}

export interface ExtractedTable {
  pageNumber: number;
  rows: string[][];
}

export interface ExtractedPdfResult {
  text: string;
  pages: PageContent[];
  pageCount: number;
  isScanned: boolean;
  hasUnreadableText: boolean;
  tables: ExtractedTable[];
}

/**
 * Clean and normalize extracted text from PDF documents
 */
export function cleanExtractedText(text: string): string {
  if (!text) return '';
  return text
    .replace(/-- \d+ of \d+ --/g, '') // remove page markers
    .replace(/\\([()\\])/g, '$1') // unescape \( \) \\
    .replace(/\\r/g, ' ')
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * Decode hexadecimal PDF strings (<48656c6c6f> or <00480065006c006c006f>)
 */
function decodePdfHex(hex: string): string {
  const clean = hex.replace(/[\s\r\n]+/g, '');
  if (!clean || clean.length < 2) return '';

  // Check UTF-16BE (starts with 00 or FEFF)
  if (clean.length >= 4 && (clean.startsWith('00') || clean.toUpperCase().startsWith('FEFF'))) {
    let utf16 = '';
    const startIdx = clean.toUpperCase().startsWith('FEFF') ? 4 : 0;
    for (let i = startIdx; i < clean.length; i += 4) {
      if (i + 4 <= clean.length) {
        const code = parseInt(clean.substring(i, i + 4), 16);
        if (code >= 32 && code <= 126) {
          utf16 += String.fromCharCode(code);
        } else if (code === 10 || code === 13) {
          utf16 += '\n';
        } else if (code === 32) {
          utf16 += ' ';
        }
      }
    }
    if (utf16.trim().length > 2) return utf16;
  }

  // Standard ASCII/Latin1 hex
  let ascii = '';
  for (let i = 0; i < clean.length; i += 2) {
    const code = parseInt(clean.substring(i, i + 2), 16);
    if (code >= 32 && code <= 126) {
      ascii += String.fromCharCode(code);
    } else if (code === 10 || code === 13) {
      ascii += '\n';
    } else if (code === 9) {
      ascii += ' ';
    }
  }
  return ascii;
}

/**
 * Extract text tokens from a decompressed or uncompressed PDF stream string
 */
function extractTextFromStreamContent(streamStr: string): string {
  let extracted = '';

  // 1. Array text operator: [ (str) 10 <hex> ] TJ
  const arrayMatches = streamStr.matchAll(/\[([\s\S]*?)\]\s*TJ/g);
  for (const arr of arrayMatches) {
    const inner = arr[1];

    // Hex strings inside TJ
    const hexInside = inner.matchAll(/<([0-9a-fA-F\s\r\n]+)>/g);
    for (const h of hexInside) {
      const decoded = decodePdfHex(h[1]);
      if (decoded) extracted += decoded;
    }

    // Literal strings inside TJ
    const strInside = inner.matchAll(/\(([^()]*?(?:\\.[^()]*?)*)\)/g);
    for (const s of strInside) {
      extracted += s[1] + ' ';
    }

    extracted += ' ';
  }

  // 2. Direct literal string operator: (text) Tj
  const tjMatches = streamStr.matchAll(/\(([^()]*?(?:\\.[^()]*?)*)\)\s*Tj/g);
  for (const tj of tjMatches) {
    extracted += tj[1] + ' ';
  }

  // 3. Direct hex string operator: <hex> Tj
  const hexTjMatches = streamStr.matchAll(/<([0-9a-fA-F\s\r\n]+)>\s*Tj/g);
  for (const ht of hexTjMatches) {
    const decoded = decodePdfHex(ht[1]);
    if (decoded) extracted += decoded + ' ';
  }

  // 4. Single quote operator (move next line and show text): (text) '
  const singleQuoteMatches = streamStr.matchAll(/\(([^()]*?(?:\\.[^()]*?)*)\)\s*'/g);
  for (const sq of singleQuoteMatches) {
    extracted += sq[1] + '\n';
  }

  return extracted;
}

/**
 * Format extracted table rows into human-readable tabular text for analysis
 */
function formatTablesToText(tables: ExtractedTable[]): string {
  if (!tables || tables.length === 0) return '';
  const lines: string[] = [];
  for (const t of tables) {
    lines.push(`--- Table (Page ${t.pageNumber}) ---`);
    for (const row of t.rows) {
      lines.push(row.map((cell) => cell.replace(/\s+/g, ' ').trim()).join(' | '));
    }
    lines.push('');
  }
  return lines.join('\n');
}

/**
 * Master PDF extractor providing page-aware structured content, tables, and OCR/scanned detection.
 */
export async function extractStructuredPdf(buffer: Buffer): Promise<ExtractedPdfResult> {
  if (!buffer || buffer.length === 0) {
    return {
      text: '',
      pages: [],
      pageCount: 0,
      isScanned: false,
      hasUnreadableText: true,
      tables: [],
    };
  }

  // Quick check for scanned image indicators in PDF binary
  const rawString = buffer.toString('latin1', 0, Math.min(buffer.length, 300000));
  const hasImages = /\/Subtype\s*\/Image|\/XObject/i.test(rawString);

  // Tier 1: Try pdf-parse with full page breakdown and table extraction
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const pdfParseModule = customRequire('pdf-parse');
    const ParserClass = pdfParseModule.PDFParse || pdfParseModule.default?.PDFParse;

    if (typeof ParserClass === 'function') {
      const parser = new ParserClass({ data: buffer, verbosity: 0 });
      let result: any = null;
      try {
        result = await parser.getText();
      } catch (textErr) {
        console.warn('[PDF Extractor] parser.getText() failed, checking fallback:', textErr);
      }

      // Try table extraction
      const extractedTables: ExtractedTable[] = [];
      try {
        const tableResult = await parser.getTable();
        if (tableResult && Array.isArray(tableResult.pages)) {
          for (const p of tableResult.pages) {
            if (p.tables && Array.isArray(p.tables)) {
              for (const tbl of p.tables) {
                if (Array.isArray(tbl) && tbl.length > 0) {
                  extractedTables.push({
                    pageNumber: p.num || 1,
                    rows: tbl,
                  });
                }
              }
            }
          }
        }
      } catch {
        // Table extraction is non-blocking
      }

      if (typeof parser.destroy === 'function') {
        try {
          await parser.destroy();
        } catch {
          // ignore
        }
      }

      if (result) {
        const pageCount = result.total || (result.pages ? result.pages.length : 1);
        const parsedPages: PageContent[] = [];

        if (Array.isArray(result.pages) && result.pages.length > 0) {
          for (const p of result.pages) {
            const pageNum = typeof p.num === 'number' ? p.num : parsedPages.length + 1;
            const cleaned = cleanExtractedText(p.text || '');
            parsedPages.push({
              pageNumber: pageNum,
              text: cleaned,
              hasTables: extractedTables.some((t) => t.pageNumber === pageNum),
            });
          }
        }

        const fullText = cleanExtractedText(result.text || parsedPages.map((p) => p.text).join('\n\n'));
        const tableText = formatTablesToText(extractedTables);
        const combinedText = tableText ? `${fullText}\n\n${tableText}`.trim() : fullText;

        const isScanned = combinedText.length < 30 && pageCount > 0 && hasImages;
        const hasUnreadableText = combinedText.length < 30;

        if (combinedText.length > 20) {
          return {
            text: combinedText,
            pages: parsedPages.length > 0 ? parsedPages : [{ pageNumber: 1, text: combinedText }],
            pageCount: Math.max(1, pageCount),
            isScanned: false,
            hasUnreadableText: false,
            tables: extractedTables,
          };
        }
        // If Tier 1 returned too little text, do not abort early:
        // continue to Tier 2 (stream decompression) and Tier 3 (character scan)
      }
    }

    // Functional pdf-parse fallback
    const parseFn = typeof pdfParseModule === 'function' ? pdfParseModule : pdfParseModule.default;
    if (typeof parseFn === 'function') {
      const result = await parseFn(buffer);
      if (result && typeof result.text === 'string' && result.text.trim().length > 20) {
        const cleaned = cleanExtractedText(result.text);
        const numPages = result.numpages || 1;
        // Split by standard page boundaries if available
        const rawPages = cleaned.split(/\f|\n(?=Page\s+\d+)/i);
        const pages: PageContent[] = rawPages.map((pt, idx) => ({
          pageNumber: idx + 1,
          text: pt.trim(),
        }));

        return {
          text: cleaned,
          pages: pages.length > 0 ? pages : [{ pageNumber: 1, text: cleaned }],
          pageCount: numPages,
          isScanned: false,
          hasUnreadableText: false,
          tables: [],
        };
      }
    }
  } catch (err) {
    console.warn('[PDF Extractor] Tier 1 parse notice:', (err as any)?.message || err);
  }

  // Tier 2: Deep Binary Stream Scanner (finds all uncompressed and Flate-compressed streams)
  try {
    let accumulatedText = '';
    const pageTexts: string[] = [];
    let currentPageText = '';
    let offset = 0;
    let pageCountEstimate = 0;

    // Count pages in PDF structure
    const pageMatches = rawString.match(/\/Type\s*\/Page\b/g);
    pageCountEstimate = pageMatches ? pageMatches.length : 1;

    while (offset < buffer.length) {
      const streamIdx = buffer.indexOf('stream', offset);
      if (streamIdx === -1) break;

      let dataStart = streamIdx + 6;
      if (buffer[dataStart] === 0x0d && buffer[dataStart + 1] === 0x0a) {
        dataStart += 2;
      } else if (buffer[dataStart] === 0x0a || buffer[dataStart] === 0x0d) {
        dataStart += 1;
      }

      const endstreamIdx = buffer.indexOf('endstream', dataStart);
      if (endstreamIdx === -1) break;

      let dataEnd = endstreamIdx;
      if (dataEnd >= 2 && buffer[dataEnd - 2] === 0x0d && buffer[dataEnd - 1] === 0x0a) {
        dataEnd -= 2;
      } else if (dataEnd >= 1 && (buffer[dataEnd - 1] === 0x0a || buffer[dataEnd - 1] === 0x0d)) {
        dataEnd -= 1;
      }

      if (dataEnd > dataStart) {
        const streamChunk = buffer.subarray(dataStart, dataEnd);
        let decompressedStr = '';
        try {
          decompressedStr = zlib.inflateSync(streamChunk).toString('latin1');
        } catch {
          try {
            decompressedStr = zlib.inflateRawSync(streamChunk).toString('latin1');
          } catch {
            decompressedStr = streamChunk.toString('latin1');
          }
        }

        if (decompressedStr) {
          const streamText = extractTextFromStreamContent(decompressedStr);
          if (streamText) {
            accumulatedText += streamText + '\n';
            currentPageText += streamText + '\n';
            if (currentPageText.length > 800) {
              pageTexts.push(cleanExtractedText(currentPageText));
              currentPageText = '';
            }
          }
        }
      }

      offset = endstreamIdx + 9;
    }

    if (currentPageText.trim()) {
      pageTexts.push(cleanExtractedText(currentPageText));
    }

    if (accumulatedText && accumulatedText.trim().length > 20) {
      const cleaned = cleanExtractedText(accumulatedText);
      const pages: PageContent[] =
        pageTexts.length > 0
          ? pageTexts.map((pt, idx) => ({ pageNumber: idx + 1, text: pt }))
          : [{ pageNumber: 1, text: cleaned }];

      return {
        text: cleaned,
        pages,
        pageCount: Math.max(pages.length, pageCountEstimate),
        isScanned: false,
        hasUnreadableText: false,
        tables: [],
      };
    }
  } catch (streamErr) {
    console.warn('[PDF Extractor] Stream scan notice:', (streamErr as any)?.message || streamErr);
  }

  // Tier 3: Heuristic Printable Character Scan
  try {
    const raw = buffer.toString('latin1');
    const directStrings = raw.matchAll(/\(([^()]{4,})\)/g);
    let rawText = '';
    for (const m of directStrings) {
      if (!m[1].startsWith('/') && !m[1].startsWith('http') && m[1].trim().length > 4) {
        rawText += m[1] + ' ';
      }
    }
    if (rawText.trim().length > 30) {
      const cleaned = cleanExtractedText(rawText);
      return {
        text: cleaned,
        pages: [{ pageNumber: 1, text: cleaned }],
        pageCount: 1,
        isScanned: false,
        hasUnreadableText: false,
        tables: [],
      };
    }
  } catch {
    // ignore
  }

  // If we reach here, text could not be extracted (scanned/image PDF or corrupted)
  return {
    text: '',
    pages: [],
    pageCount: 1,
    isScanned: hasImages,
    hasUnreadableText: true,
    tables: [],
  };
}

/**
 * Backwards-compatible flat string extractor
 */
export async function extractTextFromPdf(buffer: Buffer): Promise<string> {
  const result = await extractStructuredPdf(buffer);
  return result.text;
}
