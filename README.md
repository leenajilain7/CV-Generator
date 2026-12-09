# ClearCV

ClearCV is a free, privacy-first, ATS-friendly CV builder that runs entirely in the browser. Anyone can open ClearCV, create and customise a single-column professional CV, preview it across real A4 pages in real time, and download it as a selectable **PDF** or an editable **Microsoft Word (`.docx`)** document — with no account, no installation, no backend server, and no API keys required.

## Public Website

- **GitHub Pages URL:** [https://leenajilain7.github.io/CV-Generator/](https://leenajilain7.github.io/CV-Generator/)
- **Repository:** [https://github.com/leenajilain7/CV-Generator](https://github.com/leenajilain7/CV-Generator)

## Main Features

- **Structured Section-Based CV Editor:** Dedicated forms for Personal Information, Professional Summary, Work Experience, Education, Categorised Technical Skills, Projects, Certifications, and Additional Information (Leadership, Publications, Awards, Languages, References).
- **Section & Entry Management:** Dynamically add, edit, delete, reorder, collapse, and hide or show CV sections.
- **Three ATS-Friendly Templates:** Switch instantly between **Classic Professional**, **Modern Professional**, and **Compact Professional** single-column layouts without losing CV content.
- **Typography & Page Customisation:** Customise font family (`Arial`, `Calibri`, `Inter`, `Roboto`, `Open Sans`, `Lato`, `Georgia`), name/heading/body font sizes, accent colours, A4 margins, section spacing, heading spacing, entry spacing, and line spacing.
- **Real-Time Multi-Page A4 Preview:** Accurate `210 × 297 mm` A4 pages with keep-together section headings, clickable links, optional page numbering, and responsive desktop split-screen and mobile `Editor` / `Preview` tabs.
- **Browser-Only PDF & Word (`.docx`) Exports:**
  - **PDF (`.pdf`):** Print-ready vector A4 document with 100% selectable ATS-readable text and clickable link annotations.
  - **Word (`.docx`):** Native OpenXML paragraphs, `Heading 1` / `Heading 2` styles, bullet lists, right-aligned date tabs, and hyperlinks ready to edit in Microsoft Word, LibreOffice, or Google Docs.
- **Quick Sample & Reset:** Load a realistic fictional Software Developer CV with one click (**Load sample**) or clear saved data (**Reset**).

## Technology Stack

- **Framework:** Next.js 14 (App Router with Static Export `output: 'export'`)
- **Language:** TypeScript
- **Styling:** Tailwind CSS & custom responsive CSS
- **Forms & Validation:** React Hook Form + Zod
- **State Management:** Zustand (with `localStorage` persistence)
- **Client-Side Document Generation:** `pdf-lib` (PDF) and `docx` (Microsoft Word OpenXML)
- **Icons:** Lucide React

## Local Development

Install dependencies and start the local development server:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Quality Checks & Static Production Build

Run linting, type-checking, unit/export tests, and generate the static production bundle:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

`npm run build` exports the static application into the `out/` directory.

To build locally using the GitHub Pages repository subpath (`/CV-Generator`):

```bash
NEXT_PUBLIC_BASE_PATH=/CV-Generator npm run build
```

## GitHub Pages Deployment

ClearCV deploys automatically to GitHub Pages via GitHub Actions (`.github/workflows/deploy-pages.yml`) on every push to `main`:

1. In your GitHub repository, open **Settings → Pages**.
2. Under **Build and deployment → Source**, select **GitHub Actions**.
3. Push to `main` (or trigger **Deploy ClearCV to GitHub Pages** manually from the **Actions** tab).
4. GitHub Actions runs `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, builds the static `out/` export with the repository `base_path`, and publishes it to [https://leenajilain7.github.io/CV-Generator/](https://leenajilain7.github.io/CV-Generator/).

## Privacy & Local Browser Storage

- **100% Local Storage:** All CV content and style settings are stored exclusively in your browser's `localStorage` (`clearcv-data`) on your current device.
- **Zero Server Transmission:** ClearCV is a static client-side web application. Your personal details and CV content are never uploaded to any external server, database, or third-party AI service, and no analytics or tracking scripts are included.
- **Device & Browser Portability:** Because your CV is saved locally inside a single browser on one device, it will **not** automatically transfer to another browser or device, and clearing site data will remove it. Export a **PDF** or **Word (`.docx`)** copy to back up or move your CV, and use **Reset** / **Clear CV data** when using a shared computer.
