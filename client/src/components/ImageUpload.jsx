import React, { useState } from 'react';
import { Upload as UploadIcon, Image as ImageIcon } from 'lucide-react';

const ImageUpload = ({ onImageUpload }) => {
    const [dragActive, setDragActive] = useState(false);
    const [error, setError] = useState('');

    const processFile = (file) => {
        if (!file.type.startsWith('image/')) {
            setError('Please upload a valid image file (PNG, JPG).');
            return;
        }
        setError('');

        const reader = new FileReader();
        reader.onload = (e) => {
            onImageUpload(e.target.result); // Pass the data URL directly
        };
        reader.readAsDataURL(file);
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
            ${dragActive ? 'border-purple-500 bg-purple-50 scale-105' : 'border-gray-300 bg-white hover:border-gray-400'}`}
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
                onClick={() => document.getElementById('image-upload').click()}
            >
                <div className="mb-6 p-4 bg-purple-50 rounded-full text-purple-600">
                    <ImageIcon size={40} />
                </div>

                <h3 className="text-xl font-bold text-gray-800 mb-2">
                    Edit an Image
                </h3>

                <p className="text-gray-500 text-center mb-6">
                    Drag & drop or click to upload a photo
                </p>

                <input
                    id="image-upload"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleChange}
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

export default ImageUpload;
