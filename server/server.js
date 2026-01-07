require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const multer = require('multer');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const Document = require('./models/Document');
const HybridDocument = require('./models/HybridDocument');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors({
    origin: process.env.CLIENT_URL || '*', // Allow all by default for easier testing, or set CLIENT_URL in .env
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true
}));
app.use(express.json({ limit: '200mb' })); // Increased limit for large high-res canvas crops
app.use(express.urlencoded({ extended: true, limit: '200mb' }));

// Serve uploaded images with CORS headers for Canvas use
app.use('/uploads', (req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept");
    next();
}, express.static(path.join(__dirname, 'uploads')));

// MongoDB Connection
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/pdfediter';
mongoose.connect(MONGO_URI)
    .then(() => console.log('MongoDB Connected'))
    .catch(err => console.log('MongoDB Connection Error:', err));

// Storage Setup - Preserve binary files
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = 'uploads/';
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        // Preserve original filename with timestamp
        const uniqueName = Date.now() + '-' + Buffer.from(file.originalname, 'latin1').toString('utf8');
        cb(null, uniqueName);
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit
    fileFilter: (req, file, cb) => {
        // Only accept PDF files
        if (file.mimetype === 'application/pdf') {
            cb(null, true);
        } else {
            cb(new Error('Only PDF files are allowed!'));
        }
    }
});

// Routes

// 1. Upload & Convert
app.post('/api/upload', upload.single('pdf'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
    }

    const filePath = req.file.path;
    const absoluteFilePath = path.resolve(filePath);

    console.log(`Processing file: ${absoluteFilePath}`);

    // Spawn Python Process
    const pythonProcess = spawn('python', ['convert.py', absoluteFilePath]);

    let dataString = '';
    let errorString = '';

    pythonProcess.stdout.on('data', (data) => {
        dataString += data.toString();
    });

    pythonProcess.stderr.on('data', (data) => {
        console.error(`Python Stderr: ${data}`);
        errorString += data.toString();
    });

    pythonProcess.on('close', async (code) => {
        // Keep the original PDF file - DO NOT DELETE
        // User can download it later if needed

        if (code !== 0) {
            console.error('Python process exited with code ' + code);
            // Fallback response if python script fails entirely
            return res.status(500).json({ error: 'Conversion failed', details: errorString });
        }

        try {
            const result = JSON.parse(dataString);

            if (result.error) {
                return res.status(500).json({ error: result.error });
            }

            // Save to MongoDB
            const newDoc = new Document({
                originalName: req.file.originalname,
                content: result.html
            });
            await newDoc.save();

            res.json({
                success: true,
                document: newDoc
            });

        } catch (e) {
            console.error('JSON Parse Error:', e);
            console.log('Raw output:', dataString);
            res.status(500).json({ error: 'Failed to parse conversion output' });
        }
    });
});

// 2. Save Document
app.post('/api/save', async (req, res) => {
    const { id, content } = req.body;

    if (!id || !content) {
        return res.status(400).json({ error: 'Missing id or content' });
    }

    try {
        const updatedDoc = await Document.findByIdAndUpdate(
            id,
            { content },
            { new: true }
        );
        res.json({ success: true, document: updatedDoc });
    } catch (error) {
        console.error('Save Error:', error);
        res.status(500).json({ error: 'Failed to save document' });
    }
});

// 3. Hybrid Upload & Convert (NEW - for exact layout preservation)
app.post('/api/upload-hybrid', upload.single('pdf'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
    }

    const filePath = req.file.path;
    const absoluteFilePath = path.resolve(filePath);
    const outputDir = path.join(__dirname, 'uploads', 'images', Date.now().toString());

    console.log(`Processing hybrid conversion: ${absoluteFilePath}`);

    // Spawn Python Process for hybrid conversion
    const pythonProcess = spawn('python', ['convert_hybrid.py', absoluteFilePath, outputDir]);

    let dataString = '';
    let errorString = '';

    pythonProcess.stdout.on('data', (data) => {
        dataString += data.toString();
    });

    pythonProcess.stderr.on('data', (data) => {
        console.error(`Python Stderr: ${data}`);
        errorString += data.toString();
    });

    pythonProcess.on('close', async (code) => {
        if (code !== 0) {
            console.error('Python process exited with code ' + code);
            return res.status(500).json({ error: 'Hybrid conversion failed', details: errorString });
        }

        console.log('Raw Python Output:', dataString);
        console.log('Output Length:', dataString.length);

        // DEBUG: Write raw output to file
        fs.writeFileSync(path.join(__dirname, 'raw_python_output.json'), dataString);

        try {
            const result = JSON.parse(dataString);

            if (result.error) {
                return res.status(500).json({ error: result.error });
            }

            // Save to MongoDB with hybrid data
            const newDoc = new HybridDocument({
                originalName: req.file.originalname,
                originalPdfPath: absoluteFilePath,
                pages: result.pages
            });
            await newDoc.save();

            res.json({
                success: true,
                document: newDoc
            });

        } catch (e) {
            console.error('JSON Parse Error:', e);
            console.log('Raw output:', dataString);
            res.status(500).json({ error: 'Failed to parse hybrid conversion output' });
        }
    });
});

// 4. Save Hybrid Document
app.post('/api/save-hybrid', async (req, res) => {
    const { id, pages } = req.body;

    if (!id || !pages) {
        return res.status(400).json({ error: 'Missing id or pages data' });
    }

    try {
        // Process pages to save modified images
        const processedPages = await Promise.all(pages.map(async (page, pageIdx) => {
            // Deep copy to avoid mutating if we needed to, but map returns new array anyway
            const newPage = { ...page };

            if (newPage.images && newPage.images.length > 0) {
                const newImages = await Promise.all(newPage.images.map(async (img, imgIdx) => {
                    const newImg = { ...img };

                    // Check if modifiedSrc exists and is a base64 string
                    if (newImg.modifiedSrc && newImg.modifiedSrc.startsWith('data:image')) {
                        try {
                            // Extract base64 data
                            const matches = newImg.modifiedSrc.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
                            if (matches.length !== 3) {
                                return newImg;
                            }

                            const type = matches[1];
                            const buffer = Buffer.from(matches[2], 'base64');
                            const ext = type.split('/')[1] || 'png';

                            // Create directory if not exists
                            const editedDir = path.join(__dirname, 'uploads', 'edited_images');
                            if (!fs.existsSync(editedDir)) {
                                fs.mkdirSync(editedDir, { recursive: true });
                            }

                            // Generate unique filename
                            const filename = `edited_${id}_p${pageIdx}_i${imgIdx}_${Date.now()}.${ext}`;
                            const savePath = path.join(editedDir, filename);

                            // Save file
                            fs.writeFileSync(savePath, buffer);

                            // Update modifiedSrc to be the relative path
                            newImg.modifiedSrc = "uploads/edited_images/" + filename;

                        } catch (err) {
                            console.error('Error saving edited image:', err);
                        }
                    }
                    return newImg;
                }));
                newPage.images = newImages;
            }
            return newPage;
        }));

        const updatedDoc = await HybridDocument.findByIdAndUpdate(
            id,
            { pages: processedPages },
            { new: true }
        );

        // Debug: Log the pages data to a file to check if text updates are being received
        const debugPath = path.join(__dirname, 'server_error.log'); // Using server_error log for persistent debug
        // fs.appendFileSync(debugPath, JSON.stringify(processedPages, null, 2));

        res.json({ success: true, document: updatedDoc });
    } catch (error) {
        console.error('Save Error:', error);
        res.status(500).json({ error: 'Failed to save hybrid document' });
    }
});

// 5. Download Edited PDF
app.post('/api/download-pdf', async (req, res) => {
    const { id } = req.body;

    if (!id) {
        return res.status(400).json({ error: 'Missing document id' });
    }

    try {
        // Get the document with edited pages
        const doc = await HybridDocument.findById(id);
        if (!doc) {
            return res.status(404).json({ error: 'Document not found' });
        }

        const originalPdfPath = path.resolve(doc.originalPdfPath);

        // Use OS temp directory for temporary files to prevent Nodemon restarts
        const tempDir = os.tmpdir();
        const outputPdfPath = path.join(tempDir, `edited_${Date.now()}.pdf`);
        const tempJsonPath = path.join(tempDir, `temp_${Date.now()}.json`);

        // Write pages data to temporary JSON file
        fs.writeFileSync(tempJsonPath, JSON.stringify(doc.pages));

        console.log(`Regenerating PDF: ${originalPdfPath} -> ${outputPdfPath}`);

        // Spawn Python process to regenerate PDF
        const pythonProcess = spawn('python', ['regenerate_pdf.py', originalPdfPath, tempJsonPath, outputPdfPath]);

        let dataString = '';
        let errorString = '';

        pythonProcess.stdout.on('data', (data) => {
            dataString += data.toString();
        });

        pythonProcess.stderr.on('data', (data) => {
            console.error(`Python Stderr: ${data}`);
            errorString += data.toString();
        });

        pythonProcess.on('close', (code) => {
            if (code !== 0) {
                console.error('Python process exited with code ' + code);
                return res.status(500).json({ error: 'PDF regeneration failed', details: errorString });
            }

            try {
                const result = JSON.parse(dataString);

                if (result.error) {
                    return res.status(500).json({ error: result.error });
                }

                // Send the PDF file for download
                res.download(outputPdfPath, `edited_${doc.originalName}`, (err) => {
                    if (err) {
                        console.error('Download error:', err);
                    }
                    // Clean up the temporary files after download
                    fs.unlink(outputPdfPath, (unlinkErr) => {
                        if (unlinkErr) console.error('Failed to delete temp PDF:', unlinkErr);
                    });
                    fs.unlink(tempJsonPath, (unlinkErr) => {
                        if (unlinkErr) console.error('Failed to delete temp JSON:', unlinkErr);
                    });
                });

            } catch (e) {
                console.error('JSON Parse Error:', e);
                console.log('Raw output:', dataString);
                res.status(500).json({ error: 'Failed to parse PDF regeneration output' });
            }
        });

    } catch (error) {
        console.error('Download Error:', error);
        // Log error to file for debugging
        const logPath = path.join(__dirname, 'server_error.log');
        const errorLog = `${new Date().toISOString()} - ${error.message}\n${error.stack}\n\n`;
        fs.appendFileSync(logPath, errorLog);

        res.status(500).json({ error: 'Failed to generate PDF for download', details: error.message });
    }
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
