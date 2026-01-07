import React, { useState, useEffect, useRef } from 'react';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';
import { Download, Save, ArrowLeft, Loader2 } from 'lucide-react';
import axios from 'axios';
import API_BASE_URL from '../config';

const Editor = ({ document: doc, onBack }) => {
    const [content, setContent] = useState(doc.content);
    const [saving, setSaving] = useState(false);
    const quillRef = useRef(null);

    // Preserve HTML formatting from PyMuPDF
    useEffect(() => {
        if (quillRef.current && doc.content) {
            const editor = quillRef.current.getEditor();
            // Set content as HTML to preserve formatting
            editor.clipboard.dangerouslyPasteHTML(doc.content);
        }
    }, [doc.content]);

    const handleSave = async () => {
        setSaving(true);
        try {
            await axios.post(`${API_BASE_URL}/api/save`, {
                id: doc._id,
                content: content
            });
            alert('Document saved successfully!');
        } catch (error) {
            console.error('Error saving:', error);
            alert('Failed to save document');
        } finally {
            setSaving(false);
        }
    };

    const handleDownloadPDF = () => {
        // Trigger browser print dialog for PDF generation
        window.print();
    };

    return (
        <div className="w-full max-w-5xl mx-auto bg-white min-h-screen flex flex-col">
            {/* Header / Toolbar - Hidden on Print */}
            <div className="sticky top-0 z-10 bg-white border-b shadow-sm p-4 flex justify-between items-center print:hidden">
                <div className="flex items-center space-x-4">
                    <button onClick={onBack} className="text-gray-600 hover:text-gray-900 transition-colors">
                        <ArrowLeft size={20} />
                    </button>

                    {/* Branding in Header */}
                    <div className="flex items-center space-x-3 border-r pr-4 mr-2 border-gray-300">
                        <img src="/suryafox-logo.jpg" alt="Logo" className="w-10 h-10 object-contain" />
                        <span className="font-bold text-lg text-orange-600 tracking-wider uppercase hidden lg:block">
                            Suryafox PDF
                        </span>
                    </div>

                    <h2 className="font-semibold text-lg text-gray-800 truncate max-w-xs" title={doc.originalName}>
                        Editing: {doc.originalName}
                    </h2>
                </div>
                <div className="flex space-x-3">
                    <button
                        onClick={handleSave}
                        disabled={saving}
                        className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 transition-colors"
                    >
                        {saving ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}
                        <span>Save</span>
                    </button>
                    <button
                        onClick={handleDownloadPDF}
                        className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors"
                    >
                        <Download size={18} />
                        <span>Download PDF</span>
                    </button>
                </div>
            </div>

            {/* Editor Area - This is what prints */}
            <div className="flex-1 bg-gray-50 p-8 print:bg-white print:p-0">
                <div id="printable-content" className="bg-white shadow-lg mx-auto print:shadow-none max-w-[21cm] p-8">
                    <ReactQuill
                        ref={quillRef}
                        theme="snow"
                        value={content}
                        onChange={setContent}
                        modules={{
                            toolbar: [
                                [{ 'header': [1, 2, 3, false] }],
                                ['bold', 'italic', 'underline', 'strike'],
                                [{ 'list': 'ordered' }, { 'list': 'bullet' }],
                                [{ 'align': [] }],
                                [{ 'font': [] }],
                                [{ 'size': ['small', false, 'large', 'huge'] }],
                                ['clean']
                            ],
                            clipboard: {
                                matchVisual: false // Preserve formatting on paste
                            }
                        }}
                        formats={[
                            'header', 'font', 'size',
                            'bold', 'italic', 'underline', 'strike',
                            'list', 'bullet',
                            'align',
                            'color', 'background'
                        ]}
                        className="min-h-[29.7cm]"
                        preserveWhitespace={true}
                    />
                </div>
            </div>
        </div>
    );
};

export default Editor;
