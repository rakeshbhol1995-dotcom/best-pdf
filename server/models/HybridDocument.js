const mongoose = require('mongoose');

const HybridDocumentSchema = new mongoose.Schema({
    originalName: {
        type: String,
        required: true
    },
    originalPdfPath: {
        type: String,
        required: true
    },
    pages: [{
        pageNumber: Number,
        imagePath: String,
        width: Number,
        height: Number,
        textBlocks: [{
            text: String,
            x: Number,
            y: Number,
            width: Number,
            height: Number,
            fontSize: Number,
            fontFamily: String,
            color: String,
            flags: Number
        }],
        images: [{
            id: String,
            src: String,
            modifiedSrc: String,
            x: Number,
            y: Number,
            width: Number,
            height: Number,
            xref: Number,
            is_background: Boolean
        }]
    }],
    createdAt: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model('HybridDocument', HybridDocumentSchema);
