# PY2IPYNB

**Bulk Python to Jupyter Notebook Converter**

A static, browser-based tool for converting multiple `.py` files into valid Jupyter Notebook v4 files. File reading, notebook creation, and ZIP generation happen in your browser. Python code is never executed or uploaded.

## Run locally

1. Open `index.html` in a modern browser.
2. Add or drop one or more `.py` files.
3. Choose a filename format and whether to split on `# %%` cell markers.
4. Select **Convert to notebooks**, then download notebooks individually or as a ZIP.

No build step, backend, package installation, or API key is needed. The page loads JSZip 3.10.1 from cdnjs to create ZIP files, so an internet connection is needed for the ZIP feature. Individual conversions and notebook downloads work locally without a server.

Alternatively, serve this folder with any static file server, for example:

```powershell
cd C:\Users\Teja Inturi\PY2IPYNB
python -m http.server 8000
```

Then open `http://localhost:8000`.

## Deploy on Vercel

This is a static site; it needs no build command or server functions.

1. Push this repository to GitHub and import it in Vercel.
2. Leave **Root Directory** at `.` (the repository root).
3. Choose **Other** as the framework preset, leave the build command empty, and set the output directory to `.`.
4. Deploy. Vercel serves `index.html` from the site root.

If the repository is already connected to Vercel, pushing the branch creates a Preview Deployment. To make it the production site, select the desired production branch in Vercel's project settings and promote or redeploy it there.

## Features

- Bulk upload via file picker or drag and drop; remove one file or clear the queue.
- Rejects non-Python files and files larger than 25 MB; reports duplicate uploads instead of silently adding them.
- Four filename formats, with starting number, zero padding, prefix, fixed value, and separator controls where applicable. Name collisions are made unique instead of overwriting notebook files.
- By default, `# %%` starts a code cell and `# %% [markdown]` starts a Markdown cell. Comment prefixes are removed from Markdown cell text. Disable **Split on cell markers** to preserve the entire source as one code cell.
- Empty Python files produce a valid notebook with an empty code cell. Read/conversion failures are listed by filename and do not prevent other files from being converted.
- Individual `.ipynb` downloads and a dated ZIP containing every successfully generated notebook.
- Jupyter Notebook format 4 metadata, null execution counts, and empty outputs. No Python code is executed.

The converter supports UTF-8 source files (including Unicode). Source files remain in the browser's local memory and are not sent to any server.
