import React, { useState } from 'react';
import axios from 'axios';
import API_BASE_URL from '../config';
import { Upload as UploadIcon, Loader2, FileText } from 'lucide-react';

const Upload = ({ onUploadSuccess }) => {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [dragActive, setDragActive] = useState(false);

    const processFile = async (file) => {
        if (file.type !== 'application/pdf') {
            setError('Please upload a valid PDF file.');
            return;
        }

        setLoading(true);
        setError('');

        const formData = new FormData();
        formData.append('pdf', file);

        try {
            const response = await axios.post(`${API_BASE_URL}/api/upload`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            onUploadSuccess(response.data.document);
        } catch (err) {
            console.error(err);
            setError('Upload failed. Server might be down or PyMuPDF is missing.');
        } finally {
            setLoading(false);
        }
    };

    const handleDrag = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === "dragenter" || e.type === "dragover") {
            setDragActive(true);
        } else if (e.type === "dragleave") {
            setDragActive(false);
        }
    };

    const handleDrop = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            processFile(e.dataTransfer.files[0]);
        }
    };

    const handleChange = (e) => {
        e.preventDefault();
        if (e.target.files && e.target.files[0]) {
            processFile(e.target.files[0]);
        }
    };

    return (
        <div className="max-w-xl mx-auto mt-12 px-4">
            <div
                className={`flex flex-col items-center justify-center p-12 border-2 border-dashed rounded-xl transition-all duration-200 ease-in-out cursor-pointer
            ${dragActive ? 'border-blue-500 bg-blue-50 scale-105' : 'border-gray-300 bg-white hover:border-gray-400'}`}
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
                onClick={() => document.getElementById('file-upload').click()}
            >
                <div className="mb-6 p-4 bg-blue-50 rounded-full text-blue-600">
                    {loading ? <Loader2 className="animate-spin" size={40} /> : <UploadIcon size={40} />}
                </div>

                <h3 className="text-xl font-bold text-gray-800 mb-2">
                    {loading ? 'Converting Document...' : 'Upload your PDF'}
                </h3>

                <p className="text-gray-500 text-center mb-6">
                    {loading
                        ? 'Please wait while we extract the content.'
                        : 'Drag & drop or click to browse'}
                </p>

                <input
                    id="file-upload"
                    type="file"
                    accept=".pdf"
                    className="hidden"
                    onChange={handleChange}
                    disabled={loading}
                />

                {error && (
                    <div className="mt-4 p-3 bg-red-50 text-red-600 rounded-lg text-sm font-medium">
                        {error}
                    </div>
                )}
            </div>
        </div>
    );
};

export default Upload;
