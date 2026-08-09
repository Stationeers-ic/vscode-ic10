import {
	createConnection,
	TextDocuments,
	ProposedFeatures,
	InitializeParams,
	InitializeResult,
	TextDocumentSyncKind,
	CompletionParams,
	CompletionItem,
} from "vscode-languageserver/node";
import { TextDocument } from "vscode-languageserver-textdocument";
import { validateDocument } from "./diagnostics";
import { getCompletions } from "./completion";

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
