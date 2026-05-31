declare module 'word-extractor' {
  interface ExtractedDocument {
    getBody(): string;
    getHeaders(): { [key: string]: string };
    getFootnotes(): string;
    getEndnotes(): string;
    getHeadersFooters(): string;
    getAnnotations(): string;
    getTextboxes(): string;
  }

  class WordExtractor {
    extract(source: Buffer | string): Promise<ExtractedDocument>;
  }

  export default WordExtractor;
}
