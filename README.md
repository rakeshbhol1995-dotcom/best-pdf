# PDF-to-Word-to-PDF Converter SaaS

A full-stack MERN application that converts PDFs to editable HTML, allows editing, and exports back to PDF.

## Tech Stack
- **Frontend**: React (Vite), Tailwind CSS, React-Quill, Lucide-react
- **Backend**: Node.js, Express.js, Mongoose
- **Processing**: Python 3 with PyMuPDF (fitz)
- **Database**: MongoDB

## Features
- 📤 Drag & drop PDF upload
- 🔄 PDF to HTML conversion using PyMuPDF
- ✏️ Rich text editing with formatting toolbar
- 💾 Save changes to MongoDB
- 📥 Download as PDF using browser print

## Setup Instructions

### Prerequisites
- Node.js (v16+)
- Python 3
- MongoDB (local or Atlas)

### Installation

1. **Install Server Dependencies**
```bash
cd server
npm install
pip install pymupdf
```

2. **Install Client Dependencies**
```bash
cd client
npm install
```

3. **Configure MongoDB** (Optional)
Set environment variable:
```bash
export MONGO_URI="your_mongodb_connection_string"
```
Or it will default to `mongodb://localhost:27017/pdfediter`

### Running the Application

1. **Start Server** (Terminal 1)
```bash
cd server
node server.js
```
Server runs on: `http://localhost:5000`

2. **Start Client** (Terminal 2)
```bash
cd client
npm run dev
```
Client runs on: `http://localhost:5173`

## Usage
1. Open `http://localhost:5173` in your browser
2. Upload a PDF file (drag & drop or click)
3. Wait for conversion
4. Edit the content in the rich text editor
5. Click **Save** to persist changes
6. Click **Download PDF** to export (uses browser print dialog)

## Project Structure
```
pdf editer/
├── server/
│   ├── models/
│   │   └── Document.js
│   ├── uploads/
│   ├── convert.py
│   ├── server.js
│   └── package.json
├── client/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Upload.jsx
│   │   │   └── Editor.jsx
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   └── package.json
└── README.md
```

## API Endpoints
- `POST /api/upload` - Upload PDF and convert to HTML
- `POST /api/save` - Save edited content to database

## Notes
- If PyMuPDF is not installed, the app will show a simulation message
- PDF download uses `window.print()` with CSS media queries
- Uploaded files are temporarily stored in `server/uploads/`
