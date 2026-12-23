export interface MarkdownDocument {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarkdownDocumentSummary {
  id: string;
  title: string;
  preview: string;
  createdAt: string;
  updatedAt: string;
}
