# 🔧 Hybrid Upload Troubleshooting Guide

## Common Issues & Solutions

### 1. "Upload failed" Error

**Possible Causes:**
- Server not restarted after code changes
- pdf2image not installed
- Missing Poppler (Windows dependency for pdf2image)

**Solutions:**

#### A. Restart Server ✅
```bash
# Terminal 1
cd "c:\Users\BUNTY\Desktop\pdf editer\server"
# Press Ctrl+C to stop
node server.js
```

#### B. Verify pdf2image Installation
```bash
pip list | findstr pdf2image
# Should show: pdf2image x.x.x
```

#### C. Install Poppler (Windows) ⚠️
pdf2image requires Poppler on Windows:

**Option 1: Quick Test (Use PyMuPDF instead)**
- Hybrid mode will fall back to PyMuPDF if pdf2image fails
- Less accurate but works without Poppler

**Option 2: Install Poppler (Full Solution)**
1. Download: https://github.com/oschwartz10612/poppler-windows/releases/
2. Extract to `C:\poppler`
3. Add to PATH: `C:\poppler\Library\bin`
4. Restart terminal

### 2. Server Errors

Check Terminal 1 for errors:
- `HybridDocument is not defined` → Server not restarted
- `pdf2image not found` → Run `pip install pdf2image`
- `Poppler not found` → Install Poppler (see above)

### 3. Images Not Showing

**Check:**
- Images folder exists: `server/uploads/images/`
- Server serving static files (check server.js line 19)
- Image paths in MongoDB are correct

### 4. Text Overlay Not Working

**Check:**
- Browser console for errors (F12)
- Text blocks have valid coordinates
- Click on text (not empty space)

---

## Quick Test Steps

1. **Verify Server:**
   ```
   Terminal 1: "Server running on port 5000"
   Terminal 1: "MongoDB Connected"
   ```

2. **Refresh Browser:**
   ```
   Ctrl + F5
   ```

3. **Try Upload:**
   - Select "✨ Hybrid (Exact Layout)" mode
   - Upload a simple PDF
   - Wait for conversion

4. **Check Console:**
   - F12 → Console tab
   - Look for errors

---

## Fallback: Use Text-Only Mode

If hybrid mode continues to fail:
1. Click "📝 Text Only" mode
2. Upload PDF
3. This uses the original PyMuPDF conversion (no Poppler needed)

---

## Current Status

✅ Server restarted
✅ New endpoints loaded
⚠️ Waiting for test upload

**Next:** Try uploading a PDF in hybrid mode and report any errors!
