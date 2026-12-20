// Type shim for the golden harness only (S5-A2): pdfjs-dist 6.5.438 has no `isEvalSupported` option (it was removed, see ADR-010), but the protected harness still passes it, which is
// ignored at run time. tsconfig `paths` points the legacy build's types here so `pnpm typecheck` accepts the harness unchanged. Nothing in this file runs.
import type { DocumentInitParameters, PDFDocumentLoadingTask } from 'pdfjs-dist';
export function getDocument(src: DocumentInitParameters & { isEvalSupported?: boolean }): PDFDocumentLoadingTask;
