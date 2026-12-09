# ClearCV

A browser-based, ATS-friendly CV builder built with Next.js, TypeScript, Tailwind CSS, React Hook Form, Zod and Zustand.

## Getting started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). CV data saves automatically in the current browser using localStorage. Use **Load sample** to try the editor, **Reset** to clear the current CV, and the browser print dialog to print the live CV.

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

PDF/DOCX export, ATS analysis, authentication and cloud storage are not included in this phase. The export control is a placeholder.
