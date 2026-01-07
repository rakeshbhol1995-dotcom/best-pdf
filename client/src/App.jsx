import React, { useState } from 'react';
import Upload from './components/Upload';
import Editor from './components/Editor';
import HybridUpload from './components/HybridUpload';
import HybridEditor from './components/HybridEditor';
import ImageUpload from './components/ImageUpload';
import ImageEditor from './components/ImageEditor';
import { FileText, Layout, Image as ImageIcon } from 'lucide-react';

function App() {
    const [document, setDocument] = useState(null);
    const [imageFile, setImageFile] = useState(null);
    const [mode, setMode] = useState('hybrid'); // 'text', 'hybrid', 'image'

    const handleBack = () => {
        setDocument(null);
        setImageFile(null);
    };

    return (
        <div className="min-h-screen bg-gray-100 font-sans text-gray-900">
            {/* Show landing page if no document AND no image file selected */}
            {!document && !imageFile ? (
                <div className="flex flex-col min-h-screen bg-emerald-50/30">
                    {/* Navigation Bar */}
                    <nav className="flex items-center justify-between px-8 py-4 bg-white shadow-sm z-50">
                        <div className="flex items-center gap-2">
                            <img src="/best-pdf-logo.png" alt="Logo" className="w-8 h-8" />
                            <span className="text-xl font-bold text-emerald-600 tracking-tight">Best PDF</span>
                        </div>
                    </nav>

                    {/* Hero Section */}
                    <div className="relative bg-white pt-20 pb-32 flex flex-col items-center text-center px-4">
                        <h1 className="text-5xl font-bold text-gray-800 mb-4 tracking-tight">
                            Online PDF editor
                            <span className="align-top text-xs font-normal text-gray-400 ml-2 border border-gray-200 rounded px-1 py-0.5">BETA</span>
                        </h1>
                        <p className="text-xl text-gray-500 font-light mb-12">
                            Edit PDF files for free. Fill & sign PDF
                        </p>


                        {/* Mode Tabs */}
                        <div className="inline-flex bg-gray-100 p-1 rounded-lg mb-8">
                            {['hybrid', 'text', 'image'].map((m) => (
                                <button
                                    key={m}
                                    onClick={() => setMode(m)}
                                    className={`px-6 py-2 rounded-md text-sm font-medium transition-all ${mode === m
                                        ? 'bg-white text-emerald-600 shadow-sm'
                                        : 'text-gray-500 hover:text-gray-700'
                                        }`}
                                >
                                    {m === 'hybrid' && 'Hybrid Editor (Recommended)'}
                                    {m === 'text' && 'Text Only'}
                                    {m === 'image' && 'Image Tools'}
                                </button>
                            ))}
                        </div>

                        {/* Upload Area Wrapper - Mimics the 'Green Button' area but keeps our functional drag-drop */}
                        <div className="w-full max-w-xl z-20">
                            <div className="bg-white rounded-xl shadow-xl overflow-hidden border border-gray-100">
                                <div className="p-1">
                                    {mode === 'text' && <Upload onUploadSuccess={setDocument} />}
                                    {mode === 'hybrid' && <HybridUpload onUploadSuccess={setDocument} />}
                                    {mode === 'image' && <ImageUpload onImageUpload={setImageFile} />}
                                </div>
                            </div>
                            <p className="mt-6 text-xs text-gray-400">
                                Files stay private. Automatically deleted after 2 hours. Free service for documents up to 200 pages.
                            </p>
                        </div>

                        {/* Curve SVG */}
                        <div className="absolute bottom-0 left-0 right-0 overflow-hidden leading-[0]">
                            <svg viewBox="0 0 1200 120" preserveAspectRatio="none" className="relative block w-[calc(118%)] h-[60px] fill-emerald-50/30">
                                <path d="M321.39,56.44c58-10.79,114.16-30.13,172-41.86,82.39-16.72,168.19-17.73,250.45-.39C823.78,31,906.67,72,985.66,92.83c70.05,18.48,146.53,26.09,214.34,3V0H0V27.35A600.21,600.21,0,0,0,321.39,56.44Z"></path>
                            </svg>
                        </div>
                    </div>

                    {/* Features Grid (Optional Filler to verify scroll) */}
                    <div className="flex-1 bg-emerald-50/30"></div>
                </div>
            ) : (
                <>
                    {/* Conditional Editor Component */}
                    {mode === 'text' && document && (
                        <Editor document={document} onBack={handleBack} />
                    )}
                    {mode === 'hybrid' && document && (
                        <HybridEditor document={document} onBack={handleBack} />
                    )}
                    {mode === 'image' && imageFile && (
                        <ImageEditor imageSrc={imageFile} onBack={handleBack} />
                    )}
                </>
            )}
        </div>
    );
}

export default App;
