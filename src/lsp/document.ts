import type { TextDocument } from "vscode-languageserver-textdocument";

export class DocumentManager {
  private documents = new Map<string, TextDocument>();

  get(uri: string): TextDocument | undefined {
    return this.documents.get(uri);
  }

  set(document: TextDocument): void {
    this.documents.set(document.uri, document);
  }

  delete(uri: string): void {
    this.documents.delete(uri);
  }

  getAll(): TextDocument[] {
    return Array.from(this.documents.values());
  }
}
