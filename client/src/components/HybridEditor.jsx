import React, { useState, useRef, useEffect } from 'react';
import { Save, Download, ArrowLeft, Loader2, ZoomIn, ZoomOut, Image as ImageIcon, Crop, Pentagon, Check, Undo, Redo, Pen, Highlighter, Combine, PenTool, X } from 'lucide-react';
import axios from 'axios';
import API_BASE_URL from '../config';
import ImageEditor from './ImageEditor';
import { drawCompositeOverlays } from '../utils/imageCompositor';

const HybridEditor = ({ document: doc, onBack }) => {
    // State Initialization
    const [pages, setPages] = useState(doc?.pages || []);
    const [currentPage, setCurrentPage] = useState(0);
    const [zoom, setZoom] = useState(1);
    const [saving, setSaving] = useState(false);

    // Editing States
    const [editingBlock, setEditingBlock] = useState(null);
    const [editingImage, setEditingImage] = useState(null); // { pageIndex, imageIndex, src, isNew, x, y, width, height }

    // Mode & Selection States
    const [editMode, setEditMode] = useState('text'); // 'text' | 'image' | 'crop'
    const [selection, setSelection] = useState(null); // { x, y, width, height }
    const [isSelecting, setIsSelecting] = useState(false);
    const [selectionStart, setSelectionStart] = useState(null);
    const [polygonPoints, setPolygonPoints] = useState([]); // Array of {x, y}
    const [draggingItem, setDraggingItem] = useState(null); // { type: 'text'|'image', pageIndex, itemIndex, startX, startY, initialX, initialY }
    const backgroundRef = useRef(null);
    const [showSignatureModal, setShowSignatureModal] = useState(false);
    const mergeInputRef = useRef(null); // For merging PDFs

    // --- History State (Undo/Redo) ---
    const [history, setHistory] = useState([doc?.pages || []]); // History of 'pages' state
    const [historyIndex, setHistoryIndex] = useState(0);

    const updatePages = (newPages) => {
        // 1. Slice history if we are in middle
        const newHistory = history.slice(0, historyIndex + 1);
        // 2. Push new state
        newHistory.push(newPages);
        // 3. Update State
        setHistory(newHistory);
        setHistoryIndex(newHistory.length - 1);
        setPages(newPages); // Actual Render Update
    };

    const handleUndo = () => {
        if (historyIndex > 0) {
            const newIndex = historyIndex - 1;
            setHistoryIndex(newIndex);
            setPages(history[newIndex]);
        }
    };

    const handleRedo = () => {
        if (historyIndex < history.length - 1) {
            const newIndex = historyIndex + 1;
            setHistoryIndex(newIndex);
            setPages(history[newIndex]);
        }
    };

    const currentPageData = pages[currentPage];

    // --- Handlers ---

    const handleTextEdit = (pageIndex, blockIndex, newText) => {
        setPages(prevPages => {
            const newPages = [...prevPages];
            const newPage = { ...newPages[pageIndex] };
            const newTextBlocks = [...newPage.textBlocks];
            const newBlock = { ...newTextBlocks[blockIndex] };

            newBlock.text = newText;
            newTextBlocks[blockIndex] = newBlock;
            newPage.textBlocks = newTextBlocks;
            newPages[pageIndex] = newPage;

            return newPages;
        });
    };

    const handleImageEdit = (dataUrl) => {
        if (!editingImage) return;

        setPages(prevPages => {
            const newPages = [...prevPages];
            const newPage = { ...newPages[editingImage.pageIndex] };
            const newImages = [...(newPage.images || [])];

            if (editingImage.isNew) {
                // Add NEW extracted image from Crop Mode
                newImages.push({
                    id: `manual_${Date.now()}`,
                    src: '',
                    modifiedSrc: dataUrl,
                    x: editingImage.x,
                    y: editingImage.y,
                    width: editingImage.width,
                    height: editingImage.height,
                    xref: null,
                    is_background: false
                });
            } else {
                // Update existing image
                const imageToUpdate = { ...newImages[editingImage.imageIndex] };
                imageToUpdate.modifiedSrc = dataUrl;
                newImages[editingImage.imageIndex] = imageToUpdate;
            }

            newPage.images = newImages;
            newPages[editingImage.pageIndex] = newPage;
            updatePages(newPages); // HISTORY AWARE
            return newPages;
        });

        setEditingImage(null);
        setSelection(null);
        setEditMode('image'); // Switch to image mode to see the result
    };



    const handleAddHighlight = () => {
        const h = 50; // default height
        const w = 200; // default width
        const x = 100;
        const y = 100;

        setPages(prevPages => {
            const newPages = [...prevPages];
            const newPage = { ...newPages[currentPage] };
            const newImages = [...(newPage.images || [])];

            newImages.push({
                id: `highlight_${Date.now()}`,
                src: '', // No src
                isHighlight: true, // Special Flag
                x: x * 4.17, // Store in raw coords
                y: y * 4.17,
                width: w * 4.17,
                height: h * 4.17,
                xref: null,
                is_background: false
            });

            newPage.images = newImages;
            newPages[currentPage] = newPage;
            updatePages(newPages);
            return newPages;
        });
    };

    const handleSaveSignature = (dataUrl) => {
        // Add signature to center of page
        const h = 100;
        const w = 200;
        const x = 100;
        const y = 100;

        setPages(prevPages => {
            const newPages = [...prevPages];
            const newPage = { ...newPages[currentPage] };
            const newImages = [...(newPage.images || [])];

            newImages.push({
                id: `sig_${Date.now()}`,
                src: '',
                modifiedSrc: dataUrl,
                x: x * 4.17,
                y: y * 4.17,
                width: w * 4.17,
                height: h * 4.17,
                xref: null,
                is_background: false
            });

            newPage.images = newImages;
            newPages[currentPage] = newPage;
            updatePages(newPages);
            return newPages;
        });
        setShowSignatureModal(false);
    };

    const handleMergePDF = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const formData = new FormData();
        formData.append('pdf', file);

        try {
            const response = await axios.post(`${API_BASE_URL}/upload`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });

            const newAdditionalPages = response.data.pages;
            setPages(prev => {
                const combined = [...prev, ...newAdditionalPages];
                updatePages(combined);
                return combined;
            });
            alert("PDF Merged Successfully!");

        } catch (err) {
            console.error("Merge Error", err);
            alert("Failed to merge PDF");
        }
    };

    const handleMouseDown = (e) => {
        // Handle Polygon Mode Clicks
        if (editMode === 'polygon') {
            // e.currentTarget is the container div
            const rect = e.currentTarget.getBoundingClientRect();
            const x = (e.clientX - rect.left) / zoom;
            const y = (e.clientY - rect.top) / zoom;

            // Add point
            setPolygonPoints([...polygonPoints, { x, y }]);
            return;
        }

        if (editMode !== 'crop') return;
        // e.currentTarget is the container div
        const rect = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - rect.left) / zoom;
        const y = (e.clientY - rect.top) / zoom;

        setIsSelecting(true);
        setSelectionStart({ x, y });
        setSelection({ x, y, width: 0, height: 0 });
    };

    // --- Item Drag Handlers ---
    const handleItemDragStart = (e, type, pageIndex, itemIndex, itemX, itemY) => {
        if (editMode === 'crop' || editMode === 'polygon') return;
        e.stopPropagation(); // Prevent canvas drag/selection

        setDraggingItem({
            type,
            pageIndex,
            itemIndex,
            startX: e.clientX,
            startY: e.clientY,
            initialItemX: itemX,
            initialItemY: itemY
        });
    };

    const handleMouseMove = (e) => {
        // 1. Handle Dragging Item
        if (draggingItem) {
            e.preventDefault();
            const dx = (e.clientX - draggingItem.startX) / zoom;
            const dy = (e.clientY - draggingItem.startY) / zoom;
            const scaleFactor = 4.17;

            // Update State LIVE for smooth drag (performance warning)
            setPages(prev => {
                const newPages = [...prev];
                const newPage = { ...newPages[draggingItem.pageIndex] };

                if (draggingItem.type === 'text') {
                    const blocks = [...newPage.textBlocks];
                    blocks[draggingItem.itemIndex] = {
                        ...blocks[draggingItem.itemIndex],
                        x: draggingItem.initialItemX + (dx * scaleFactor),
                        y: draggingItem.initialItemY + (dy * scaleFactor)
                    };
                    newPage.textBlocks = blocks;
                } else if (draggingItem.type === 'image') {
                    const imgs = [...newPage.images];
                    imgs[draggingItem.itemIndex] = {
                        ...imgs[draggingItem.itemIndex],
                        x: draggingItem.initialItemX + (dx * scaleFactor),
                        y: draggingItem.initialItemY + (dy * scaleFactor)
                    };
                    newPage.images = imgs;
                }

                newPages[draggingItem.pageIndex] = newPage;
                return newPages;
            });
            return;
        }

        if (!isSelecting || editMode !== 'crop' || !selectionStart) return;

        const rect = e.currentTarget.getBoundingClientRect();
        const currentX = (e.clientX - rect.left) / zoom;
        const currentY = (e.clientY - rect.top) / zoom;

        const width = currentX - selectionStart.x;
        const height = currentY - selectionStart.y;

        setSelection({
            x: width > 0 ? selectionStart.x : currentX,
            y: height > 0 ? selectionStart.y : currentY,
            width: Math.abs(width),
            height: Math.abs(height)
        });
    };

    const handleMouseUp = () => {
        if (draggingItem) {
            // Commit drag to history
            updatePages(pages);
            setDraggingItem(null);
        }
        if (editMode === 'crop') {
            setIsSelecting(false);
        }
    };

    const handleCropAndEdit = async () => {
        // Debug: Alert on click
        // alert("Debug: Edit button clicked. Checking selection..."); 

        if (!selection || selection.width < 5 || !backgroundRef.current) {
            alert("Error: selection invalid or background missing");
            return;
        }

        try {
            // Create canvas to extract image
            const canvas = document.createElement('canvas');
            canvas.width = selection.width * 4.17;
            canvas.height = selection.height * 4.17;
            const ctx = canvas.getContext('2d');

            const scale = 4.17;
            const sx = selection.x * scale;
            const sy = selection.y * scale;
            const sWidth = selection.width * scale;
            const sHeight = selection.height * scale;

            // Draw cropped area from BACKGROUND
            ctx.drawImage(
                backgroundRef.current,
                sx, sy, sWidth, sHeight,
                0, 0, canvas.width, canvas.height
            );

            // COMPOSITE OVERLAYS (Bake existing edits)
            try {
                // Calculate PDF-to-Natural ratio if any discrepency, though usually 1:1 if 4.17 is accurate
                // We'll pass 1.0 specifically for the 4.17 scale logic
                const imgElement = backgroundRef.current;
                // Check if PDF dimensions match Natural dimensions
                // If sx is based on 4.17 (CSS->PDF), and PDF maps to Natural?
                // Actually sx IS simply 'CSS * 4.17'.
                // If we assume PDF coords = Natural coords.

                // Let's rely on PDF coords.
                await drawCompositeOverlays(
                    ctx,
                    currentPageData.images || [],
                    sx, sy, sWidth, sHeight,
                    1, 1, // Scale 1:1 because we assume canvas is in PDF resolution
                    API_BASE_URL
                );
            } catch (compError) {
                console.error("Composition error:", compError);
            }

            // Use JPEG for better compression/smaller size (0.92 is high quality)
            const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
            console.log("Extracted crop size:", dataUrl.length);
            // alert("Debug: Image cropped successfully. Opening editor...");

            setEditingImage({
                pageIndex: currentPage,
                isNew: true,
                src: dataUrl,
                // Store coordinates in PDF-space
                x: selection.x * 4.17,
                y: selection.y * 4.17,
                width: selection.width * 4.17,
                height: selection.height * 4.17
            });
        } catch (error) {
            console.error("Crop error:", error);
            if (error.name === 'SecurityError') {
                alert("Security Error: Cannot crop this image due to browser restrictions. The image might be loaded from a different origin.");
            } else {
                alert("Failed to crop image: " + error.message);
            }
        }
    };

    const handlePolygonCrop = async () => {
        if (polygonPoints.length < 3 || !backgroundRef.current) return;

        try {
            const imgElement = backgroundRef.current;
            // Calculate dynamic scale relative to the displayed size
            // This is safer than hardcoding 4.17
            const scaleX = imgElement.naturalWidth / imgElement.clientWidth;
            const scaleY = imgElement.naturalHeight / imgElement.clientHeight;

            // Determine bounding box of polygon in CSS pixels (displayed space)
            const xs = polygonPoints.map(p => p.x);
            const ys = polygonPoints.map(p => p.y);
            const minX = Math.min(...xs);
            const minY = Math.min(...ys);
            const maxX = Math.max(...xs);
            const maxY = Math.max(...ys);

            const width = maxX - minX;
            const height = maxY - minY;

            if (width < 1 || height < 1) return;

            // Create canvas matching the high-res source dimensions of the bounding box
            const canvas = document.createElement('canvas');
            canvas.width = width * scaleX;
            canvas.height = height * scaleY;
            const ctx = canvas.getContext('2d');

            ctx.save(); // Save state before clipping

            // Begin Path for Clipping (relative to the new canvas 0,0)
            ctx.beginPath();
            polygonPoints.forEach((p, i) => {
                const px = (p.x - minX) * scaleX;
                const py = (p.y - minY) * scaleY;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            });
            ctx.closePath();

            // Clip to the polygon shape
            ctx.clip();

            // Draw Source Image
            // Source X/Y = minX/minY (CSS) * scale (to get natural coords)
            ctx.drawImage(
                imgElement,
                minX * scaleX, minY * scaleY, width * scaleX, height * scaleY, // Source rectangle
                0, 0, canvas.width, canvas.height // Dest rectangle
            );

            // COMPOSITE OVERLAYS (Polygon aware!)
            // We need to bake existing edits so they don't get lost
            try {
                // Here we need to be careful with scale. 
                // Images are in PDF coords. Canvas is in Natural Coords.
                // Ratio = Natural / PDF.
                // Assuming currentPageData.width is the PDF width.
                const pdfWidth = currentPageData.width;
                const naturalWidth = imgElement.naturalWidth;
                const pdfToNatural = naturalWidth / pdfWidth;
                // If pdfWidth not available or 0, fallback to 1?
                const compScale = (!pdfWidth) ? 1 : pdfToNatural;

                // Crop Origin in Natural/PDF space?
                // minX is CSS. minX * scaleX is Natural.
                const cropOriginNaturalX = minX * scaleX;
                const cropOriginNaturalY = minY * scaleY;

                // drawCompositeOverlays expects cropX in the same space as img.x 
                // BUT overlay images are in PDF space.
                // So pass crop X in PDF space? 
                // NO. The function transforms: (img.x - cropX) * scale.
                // If img.x is PDF, cropX should be PDF.
                // And Scale should be PDF -> Natural.

                // Calculate crop origin in PDF space:
                // minX (CSS). PDF = CSS * 4.17.
                const cropOriginPdfX = minX * 4.17;
                const cropOriginPdfY = minY * 4.17;

                // But wait, our canvas is Natural size.
                // So Scale = pdfToNatural.

                // Let's try this:
                await drawCompositeOverlays(
                    ctx,
                    currentPageData.images || [],
                    cropOriginPdfX, cropOriginPdfY,
                    (width * 4.17), (height * 4.17), // dimensions in PDF space
                    compScale, compScale,
                    API_BASE_URL
                );

            } catch (compError) {
                console.error("Poly Composite Error:", compError);
            }

            ctx.restore(); // Restore to avoid side effects (though we discard canvas)

            const dataUrl = canvas.toDataURL('image/jpeg', 0.92);

            // For placement, we use the hardcoded PDF scale (4.17) to match existing system
            // OR consistent dynamic scale if we migrate everything, but for now adhere to existing system for placement
            // The existing rendered images use /4.17 to display, so we store * 4.17
            // BUT, if scaleX is different, we might have a mismatch.
            // Let's rely on the assumption that the 'pages' data width IS based on natural width.
            const placementScale = 4.17;

            setEditingImage({
                pageIndex: currentPage,
                isNew: true,
                src: dataUrl,
                x: minX * placementScale,
                y: minY * placementScale,
                width: width * placementScale,
                height: height * placementScale
            });

            setPolygonPoints([]);

        } catch (error) {
            console.error("Polygon crop error:", error);
            alert("Failed to crop selection: " + error.message);
        }
    };

    // --- Save & Download ---

    const handleSave = async () => {
        setSaving(true);
        try {
            await axios.post(`${API_BASE_URL}/api/save-hybrid`, {
                id: doc._id,
                id: doc._id,
                pages: pages
            });
            alert('Document saved successfully!');
        } catch (error) {
            console.error('Error saving:', error);
            const errorMessage = error.response?.data?.error || error.message;
            alert(`Failed to save document: ${errorMessage}`);
        } finally {
            setSaving(false);
        }
    };

    const handleDownload = async () => {
        try {
            await handleSave();
            const response = await axios.post(`${API_BASE_URL}/api/download-pdf`, {
                id: doc._id
            }, {
                responseType: 'blob'
            });

            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `edited_${doc.originalName}`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
        } catch (error) {
            console.error('Download error:', error);
            alert('Failed to download PDF. Please try again.');
        }
    };

    return (
        <div className="w-full h-screen flex flex-col bg-gray-100 relative">
            {/* Image Editor Overlay */}
            {
                editingImage && (
                    (() => {
                        console.log("Render: ImageEditor Overlay ACTIVE", editingImage);
                        return (
                            <div className="absolute inset-0 z-50 bg-white">
                                <ImageEditor
                                    imageSrc={editingImage.src}
                                    onBack={() => setEditingImage(null)}
                                    onSave={handleImageEdit}
                                />
                            </div>
                        );
                    })()
                )
            }

            {/* Header */}
            <div className="bg-white border-b shadow-sm p-4 flex justify-between items-center print:hidden">
                <div className="flex items-center space-x-4">
                    <button onClick={onBack} className="text-gray-600 hover:text-gray-900">
                        <ArrowLeft size={20} />
                    </button>
                    <div className="flex items-center space-x-3 border-r pr-4 mr-2 border-gray-300">
                        <img src="/best-pdf-logo.png" alt="Best PDF Logo" className="w-10 h-10 object-contain" />
                        <span className="font-bold text-xl text-blue-700 tracking-wider hidden lg:block">
                            Best PDF
                        </span>
                    </div>
                    <div className="flex flex-col">
                        <h2 className="font-semibold text-gray-800 text-sm md:text-base truncate max-w-[200px]">{doc.originalName}</h2>
                        <span className="text-xs text-gray-500">
                            Page {currentPage + 1} of {pages.length}
                        </span>
                    </div>
                </div>

                {/* Mode Toggle */}
                <div className="flex bg-gray-100 rounded-lg p-1">
                    <button
                        onClick={() => setEditMode('text')}
                        className={`px-4 py-1.5 rounded-md text-sm font-medium flex items-center space-x-2 transition-colors ${editMode === 'text' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                            }`}
                    >
                        <span>Tt</span>
                        <span>Edit Text</span>
                    </button>
                    <button
                        onClick={() => setEditMode('image')}
                        className={`px-4 py-1.5 rounded-md text-sm font-medium flex items-center space-x-2 transition-colors ${editMode === 'image' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                            }`}
                    >
                        <ImageIcon size={16} />
                        <span>Edit Images</span>
                    </button>
                    <button
                        onClick={() => setEditMode('crop')}
                        className={`px-4 py-1.5 rounded-md text-sm font-medium flex items-center space-x-2 transition-colors ${editMode === 'crop' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                            }`}
                    >
                        <Crop size={16} />
                        <span>Select Area</span>
                    </button>
                    <button
                        onClick={() => { setEditMode('polygon'); setSelection(null); setIsSelecting(false); setPolygonPoints([]); }}
                        className={`px-4 py-1.5 rounded-md text-sm font-medium flex items-center space-x-2 transition-colors ${editMode === 'polygon' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                            }`}
                    >
                        <Pentagon size={16} />
                        <span>Smart Select</span>
                    </button>
                    <div className="w-px h-6 bg-gray-300 mx-2"></div>
                    <button
                        onClick={() => setShowSignatureModal(true)}
                        className="px-4 py-1.5 rounded-md text-sm font-medium flex items-center space-x-2 transition-colors text-gray-500 hover:text-gray-700"
                        title="Add Signature"
                    >
                        <PenTool size={16} className="text-purple-600" />
                        <span>Sign</span>
                    </button>
                    <button
                        onClick={handleAddHighlight}
                        className="px-4 py-1.5 rounded-md text-sm font-medium flex items-center space-x-2 transition-colors text-gray-500 hover:text-gray-700"
                        title="Add Highlight"
                    >
                        <Highlighter size={16} className="text-yellow-500" />
                        <span>Highlight</span>
                    </button>
                    <div className="w-px h-6 bg-gray-300 mx-2"></div>
                    <input
                        type="file"
                        accept="application/pdf"
                        ref={mergeInputRef}
                        style={{ display: 'none' }}
                        onChange={handleMergePDF}
                    />
                    <button
                        onClick={() => mergeInputRef.current.click()}
                        className="px-4 py-1.5 rounded-md text-sm font-medium flex items-center space-x-2 transition-colors text-gray-500 hover:text-gray-700"
                        title="Merge PDF"
                    >
                        <Combine size={16} className="text-blue-500" />
                        <span>Combine</span>
                    </button>
                </div>

                {/* Actions */}
                <div className="flex items-center space-x-3">
                    <button onClick={() => setZoom(Math.max(0.5, zoom - 0.1))} className="p-2 hover:bg-gray-100 rounded">
                        <ZoomOut size={18} />
                    </button>
                    <span className="text-sm font-medium">{Math.round(zoom * 100)}%</span>
                    <button onClick={() => setZoom(Math.min(2, zoom + 0.1))} className="p-2 hover:bg-gray-100 rounded">
                        <ZoomIn size={18} />
                    </button>
                    <button
                        onClick={handleSave}
                        disabled={saving}
                        className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
                    >
                        {saving ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}
                        <span>Save</span>
                    </button>
                    <button
                        onClick={handleDownload}
                        className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700"
                    >
                        <Download size={18} />
                        <span>Download</span>
                    </button>
                </div>
            </div>


            {/* Editor Area */}
            <div className="flex-1 overflow-auto p-8">
                <div className="max-w-5xl mx-auto">
                    {/* Navigation */}
                    <div className="flex justify-center space-x-2 mb-4 print:hidden">
                        {pages.map((_, idx) => (
                            <button
                                key={idx}
                                onClick={() => setCurrentPage(idx)}
                                className={`px-3 py-1 rounded ${currentPage === idx ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-100'}`}
                            >
                                {idx + 1}
                            </button>
                        ))}
                    </div>

                    {/* Canvas/Page */}
                    {currentPageData && (
                        <div
                            className="relative bg-white shadow-lg mx-auto select-none"
                            style={{
                                width: currentPageData.width / 4.17,
                                height: currentPageData.height / 4.17,
                                transform: `scale(${zoom})`,
                                transformOrigin: 'top center',
                                cursor: editMode === 'crop' ? 'crosshair' : 'default'
                            }}
                            onMouseDown={handleMouseDown}
                            onMouseMove={handleMouseMove}
                            onMouseUp={handleMouseUp}
                            onMouseLeave={handleMouseUp}
                        >
                            {/* Background Image */}
                            <img
                                ref={backgroundRef}
                                src={`${API_BASE_URL}/${currentPageData.imagePath}`}
                                alt={`Page ${currentPage + 1}`}
                                className="absolute inset-0 w-full h-full pointer-events-none"
                                crossOrigin="anonymous"
                                style={{ opacity: 1.0, imageRendering: 'high-quality' }}
                                onError={(e) => { e.target.style.display = 'none'; }}
                            />

                            {selection && (
                                <div
                                    className="absolute border-2 border-blue-500 bg-blue-500 bg-opacity-20 z-40"
                                    style={{
                                        left: selection.x,
                                        top: selection.y,
                                        width: selection.width,
                                        height: selection.height,
                                        pointerEvents: 'none' // Let clicks pass through box, but button catches them
                                    }}
                                >
                                    {!isSelecting && selection.width > 5 && (
                                        <button
                                            onMouseDown={(e) => e.stopPropagation()} // CRITICAL: Prevent container from starting new selection
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                console.log("Button clicked!"); /* DNA Debug */
                                                handleCropAndEdit();
                                            }}
                                            className="absolute -bottom-10 left-1/2 transform -translate-x-1/2 bg-blue-600 text-white px-3 py-1 rounded shadow-lg text-sm font-medium whitespace-nowrap hover:bg-blue-700 z-50 cursor-pointer pointer-events-auto"
                                        >
                                            Edit This Area
                                        </button>
                                    )}
                                </div>
                            )}

                            {/* Polygon Visualization Layer */}
                            {editMode === 'polygon' && polygonPoints.length > 0 && (
                                <div className="absolute inset-0 z-40 pointer-events-none">
                                    <svg className="w-full h-full">
                                        <polygon
                                            points={polygonPoints.map(p => `${p.x},${p.y}`).join(' ')}
                                            fill="rgba(59, 130, 246, 0.2)"
                                            stroke="#2563EB"
                                            strokeWidth="2"
                                        />
                                        {polygonPoints.map((p, i) => (
                                            <circle key={i} cx={p.x} cy={p.y} r={4} fill="white" stroke="#2563EB" strokeWidth="2" />
                                        ))}
                                    </svg>
                                </div>
                            )}

                            {/* Undo/Redo Controls (Floating or Fixed) */}
                            <div className="absolute top-4 right-4 flex gap-2 z-50">
                                <button
                                    onClick={handleUndo}
                                    disabled={historyIndex === 0}
                                    className="p-2 bg-white rounded-lg shadow-md hover:bg-gray-50 disabled:opacity-50 text-gray-700"
                                    title="Undo"
                                >
                                    <Undo size={20} />
                                </button>
                                <button
                                    onClick={handleRedo}
                                    disabled={historyIndex === history.length - 1}
                                    className="p-2 bg-white rounded-lg shadow-md hover:bg-gray-50 disabled:opacity-50 text-gray-700"
                                    title="Redo"
                                >
                                    <Redo size={20} />
                                </button>
                            </div>
                            {/* Finish Button at the last point */}
                            {polygonPoints.length >= 3 && (
                                <div
                                    className="absolute z-50 pointer-events-auto transform -translate-x-1/2 -translate-y-full"
                                    style={{
                                        left: polygonPoints[polygonPoints.length - 1].x,
                                        top: polygonPoints[polygonPoints.length - 1].y - 10
                                    }}
                                >
                                    <button
                                        onMouseDown={(e) => e.stopPropagation()}
                                        onClick={(e) => { e.stopPropagation(); handlePolygonCrop(); }}
                                        className="bg-green-600 text-white px-3 py-1 rounded-full shadow-lg text-sm font-medium hover:bg-green-700 flex items-center gap-1"
                                    >
                                        <Check size={14} />
                                        Finish
                                    </button>
                                </div>
                            )}


                            {/* Detected Images Layer */}
                            {currentPageData.images && currentPageData.images.map((img, idx) => (
                                <div
                                    key={idx}
                                    title={img.is_background ? "Background Image" : "Click to edit image"}
                                    className={`absolute group cursor-pointer transition-all z-10 
                                        ${(editMode === 'text' || editMode === 'crop' || editMode === 'polygon' || img.is_background)
                                            ? `pointer-events-none ${img.modifiedSrc || img.isHighlight ? 'visible' : 'invisible'}`
                                            : 'visible border-2 border-dashed border-blue-400 bg-blue-500 bg-opacity-10 hover:bg-opacity-20 hover:border-solid hover:border-blue-600'
                                        }`}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        e.preventDefault();
                                        if (img.isHighlight) return; // Highlights are just boxes for now
                                        setEditingImage({
                                            pageIndex: currentPage,
                                            imageIndex: idx,
                                            src: img.modifiedSrc || `${API_BASE_URL}/${img.src}`
                                        });
                                    }}
                                    style={{
                                        left: img.x / 4.17,
                                        top: img.y / 4.17,
                                        width: img.width / 4.17,
                                        height: img.height / 4.17,
                                    }}
                                >
                                    {img.isHighlight ? (
                                        <div className="w-full h-full bg-yellow-400 opacity-40 mix-blend-multiply border border-yellow-600" />
                                    ) : (
                                        img.modifiedSrc && (
                                            <img src={img.modifiedSrc} alt="" className="w-full h-full object-fill" />
                                        )
                                    )}
                                    <div className="absolute top-2 right-2 bg-blue-600 text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition-opacity">
                                        <ImageIcon size={16} />
                                    </div>
                                    {/* Drag Handle Overlay */}
                                    <div
                                        className="absolute inset-0 cursor-move"
                                        onMouseDown={(e) => handleItemDragStart(e, 'image', currentPage, idx, img.x, img.y)}
                                    />
                                </div>
                            ))}

                            {/* Text Layer */}
                            {currentPageData.textBlocks && currentPageData.textBlocks.map((block, idx) => {
                                const isBold = block.flags && (block.flags & 16);
                                const isItalic = block.flags && (block.flags & 2);

                                return (
                                    <div
                                        key={idx}
                                        className={`absolute hover:bg-blue-50 hover:bg-opacity-30 transition-colors z-20 ${(editMode === 'image' || editMode === 'crop') ? 'pointer-events-none opacity-50' : 'cursor-move'
                                            }`}
                                        style={{
                                            left: block.x / 4.17,
                                            top: block.y / 4.17,
                                            width: block.width / 4.17,
                                            height: block.height / 4.17,
                                            fontSize: block.fontSize / 4.17,
                                            fontFamily: block.fontFamily,
                                            color: 'transparent',
                                            fontWeight: isBold ? 'bold' : 'normal',
                                            fontStyle: isItalic ? 'italic' : 'normal'
                                        }}
                                        onMouseDown={(e) => handleItemDragStart(e, 'text', currentPage, idx, block.x, block.y)}
                                        onClick={(e) => {
                                            if (!draggingItem) setEditingBlock({ pageIndex: currentPage, blockIndex: idx });
                                        }}
                                    >
                                        {editingBlock?.pageIndex === currentPage && editingBlock?.blockIndex === idx ? (
                                            <input
                                                type="text"
                                                value={block.text}
                                                onChange={(e) => handleTextEdit(currentPage, idx, e.target.value)}
                                                onBlur={() => setEditingBlock(null)}
                                                autoFocus
                                                className="w-full h-full bg-white border-2 border-blue-500 px-1 text-black"
                                                style={{
                                                    fontSize: block.fontSize / 4.17,
                                                    fontWeight: isBold ? 'bold' : 'normal',
                                                    fontStyle: isItalic ? 'italic' : 'normal'
                                                }}
                                            />
                                        ) : (
                                            <span className="block truncate opacity-0">{block.text}</span>
                                        )}
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </div>
            </div>

            {
                showSignatureModal && (
                    <SignatureModal
                        onSave={handleSaveSignature}
                        onClose={() => setShowSignatureModal(false)}
                    />
                )
            }
        </div>
    );
};

const SignatureModal = ({ onSave, onClose }) => {
    const canvasRef = useRef(null);
    const [isDrawing, setIsDrawing] = useState(false);

    const startDrawing = (e) => {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        ctx.beginPath();
        ctx.moveTo(e.nativeEvent.offsetX, e.nativeEvent.offsetY);
        setIsDrawing(true);
    };

    const draw = (e) => {
        if (!isDrawing) return;
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        ctx.lineTo(e.nativeEvent.offsetX, e.nativeEvent.offsetY);
        ctx.stroke();
    };

    const stopDrawing = () => {
        setIsDrawing(false);
    };

    const clear = () => {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
    };

    const handleSave = () => {
        const canvas = canvasRef.current;
        onSave(canvas.toDataURL());
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center">
            <div className="bg-white p-6 rounded-xl shadow-2xl w-96">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-bold">Draw Signature</h3>
                    <button onClick={onClose}><X size={20} /></button>
                </div>
                <div className="border border-gray-300 rounded mb-4">
                    <canvas
                        ref={canvasRef}
                        width={336}
                        height={150}
                        className="cursor-crosshair"
                        onMouseDown={startDrawing}
                        onMouseMove={draw}
                        onMouseUp={stopDrawing}
                        onMouseLeave={stopDrawing}
                    />
                </div>
                <div className="flex justify-end gap-2">
                    <button onClick={clear} className="text-red-500 text-sm font-medium px-3 py-2">Clear</button>
                    <button onClick={handleSave} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm">Use Signature</button>
                </div>
            </div>
        </div>
    );
};

export default HybridEditor;
