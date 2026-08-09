import { TextDocument } from "vscode-languageserver-textdocument";
import {
  type CompletionItem,
  type CompletionParams,
  type InitializeParams,
  type InitializeResult,
  ProposedFeatures,
  TextDocumentSyncKind,
  TextDocuments,
  createConnection,
} from "vscode-languageserver/node";
import { getCompletions } from "./completion";
import { validateDocument } from "./diagnostics";

const connection = createConnection(ProposedFeatures.all);
const documents = new TextDocuments(TextDocument);

connection.onInitialize((_params: InitializeParams): InitializeResult => {
  return {
    capabilities: {
      textDocumentSync: TextDocumentSyncKind.Incremental,
      completionProvider: {
        triggerCharacters: [" "],
      },
    },
  };
});

documents.onDidChangeContent((change) => {
  validate(change.document);
});

connection.onCompletion((_params: CompletionParams): CompletionItem[] => {
  return getCompletions();
});

function validate(document: TextDocument): void {
  const diagnostics = validateDocument(document);
  connection.sendDiagnostics({
    uri: document.uri,
    diagnostics,
  });
}

documents.listen(connection);
connection.listen();
