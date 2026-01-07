const mongoose = require('mongoose');
const HybridDocument = require('./models/HybridDocument');
require('dotenv').config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/pdfediter';

mongoose.connect(MONGO_URI)
    .then(async () => {
        console.log('Connected to MongoDB');
        try {
            const doc = await HybridDocument.findOne().sort({ createdAt: -1 });
            if (doc) {
                console.log('--- Document Found ---');
                console.log('ID:', doc._id);
                console.log('Created At:', doc.createdAt);
                console.log('Pages Count:', doc.pages.length);
                if (doc.pages.length > 0) {
                    const firstPage = doc.pages[0];
                    console.log('Page 1 Images Count:', firstPage.images ? firstPage.images.length : 'UNDEFINED');
                    if (firstPage.images && firstPage.images.length > 0) {
                        console.log('First Image Sample:', JSON.stringify(firstPage.images[0], null, 2));
                    }
                }
            } else {
                console.log('No documents found.');
            }
        } catch (err) {
            console.error('Error:', err);
        } finally {
            mongoose.disconnect();
        }
    })
    .catch(err => console.error('Connection Error:', err));
