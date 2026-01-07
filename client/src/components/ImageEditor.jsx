import React, { useState, useRef, useEffect } from 'react';
import {
    RotateCw,
    RotateCcw,
    FlipHorizontal,
    FlipVertical,
    Download,
    ArrowLeft,
    Sun,
    Contrast,
    Monitor,
    Crop,      // Added Crop
    Check, // Added Check icon
    Save, // Added Save icon
    Move, // For Reduce Size icon maybe? No, let's use Minimize or something
    Minimize2, // For reduce size
    FileDown, // For reduce size
    Upload,
    Eraser,
    PenTool,
    Trash2
} from 'lucide-react';

const ImageEditor = ({ imageSrc, onBack, onSave }) => {
    const canvasRef = useRef(null);
    const fileInputRef = useRef(null); // Ref for file input
    const [currentImageSrc, setCurrentImageSrc] = useState(imageSrc); // State for the image being edited
    const [filter, setFilter] = useState({
        brightness: 100,
        contrast: 100,
        grayscale: 0,
        sepia: 0,
    });
    const [transform, setTransform] = useState({
        rotate: 0,
        flipH: 1,
        flipV: 1,
    });

    // --- Drawing State ---
    const [activeTool, setActiveTool] = useState('none'); // 'none' | 'brush' | 'eraser'
    const [brushSize, setBrushSize] = useState(20);
    const [brushColor, setBrushColor] = useState('#ff0000'); // Default Red
    const [isDrawing, setIsDrawing] = useState(false);
    const [drawingHistory, setDrawingHistory] = useState([]); // Array of strokes: { tool, color, size, points: [{x,y}] }
    const [currentStroke, setCurrentStroke] = useState(null);

    // --- Crop State ---
    const [isCropping, setIsCropping] = useState(false);
    const [cropStart, setCropStart] = useState(null); // {x, y}
    const [cropEnd, setCropEnd] = useState(null); // {x, y}
    const [tempCropImage, setTempCropImage] = useState(null); // The flattened image used for cropping UI

    // --- Compress State ---
    const [targetSizeKB, setTargetSizeKB] = useState(50); // Default 50KB
    const [isCompressing, setIsCompressing] = useState(false);
    const [compressionResult, setCompressionResult] = useState(null); // { oldSize, newSize }
    const [exportQuality, setExportQuality] = useState(0.92); // Default JPEG quality

    // Draw image on canvas whenever state changes
    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        const img = new Image();
        img.src = currentImageSrc; // Use currentImageSrc
        img.crossOrigin = "Anonymous"; // Important for editing external/served images

        img.onload = () => {
            // Reset canvas dimensions to match image, but rotated
            if (transform.rotate % 180 !== 0) {
                canvas.width = img.height;
                canvas.height = img.width;
            } else {
                canvas.width = img.width;
                canvas.height = img.height;
            }

            ctx.save();
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            // Apply Filters
            ctx.filter = `brightness(${filter.brightness}%) contrast(${filter.contrast}%) grayscale(${filter.grayscale}%) sepia(${filter.sepia}%)`;

            // Move to center to rotate
            ctx.translate(canvas.width / 2, canvas.height / 2);

            // Rotate
            ctx.rotate((transform.rotate * Math.PI) / 180);

            // Flip
            ctx.scale(transform.flipH, transform.flipV);

            // Draw image centered
            ctx.drawImage(img, -img.width / 2, -img.height / 2);

            // --- REPLAY DRAWING HISTORY ---
            // Drawings should be applied ON TOP of the transformed image.
            // Since we are already translated/rotated, coordinates must be relative to the center OR 
            // we should store points relative to the un-rotated image?
            // "Painting on the photo" implies the paint rotates WITH the photo.
            // So we draw nicely in this local coordinate space (-w/2 to w/2).

            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            const drawStroke = (stroke) => {
                ctx.beginPath();
                ctx.lineWidth = stroke.size;


                if (stroke.tool === 'eraser') {
                    ctx.strokeStyle = '#ffffff'; // Eraser = Whiteout
                } else {
                    ctx.strokeStyle = stroke.color || '#ff0000'; // Brush Color
                }

                // Smooth lines
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.globalCompositeOperation = 'source-over'; // Always draw on top (Whiteout or Color)

                if (stroke.points.length > 0) {
                    ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
                    stroke.points.forEach(p => ctx.lineTo(p.x, p.y));
                }
                ctx.stroke();
                ctx.globalCompositeOperation = 'source-over'; // Reset
            };

            drawingHistory.forEach(drawStroke);
            if (currentStroke) drawStroke(currentStroke);



            ctx.restore();
        };

        img.onerror = (err) => {
            console.error("ImageEditor failed to load image:", err);
            // alert("Error loading image for editing. The image data might be reduced or invalid."); // Reduced noise
        };
    }, [currentImageSrc, filter, transform, drawingHistory, currentStroke, isCropping]); // Added dependencies, but ignored isCropping effect logic inside basic render (handled separately)

    const handleSaveOrDownload = () => {
        const canvas = canvasRef.current;
        // USE JPEG with the determined quality (or default 0.92) to keep size down
        const dataUrl = canvas.toDataURL('image/jpeg', exportQuality);

        if (onSave) {
            onSave(dataUrl);
        } else {
            const link = document.createElement('a');
            link.download = 'edited-image.jpg'; // Changed to jpg
            link.href = dataUrl;
            link.click();
        }
    };

    const handleImageReplace = (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                setCurrentImageSrc(event.target.result);
                setDrawingHistory([]); // Reset drawings on new image
                setExportQuality(0.92); // Reset quality
            };
            reader.readAsDataURL(file);
        }
    };

    // --- Drawing Handlers ---
    // We need to map mouse events to the Transformed Coordinate Space
    // Mouse (Screen) -> Canvas (DOM) -> Context (Centering/Rotate/Flip)

    const getTransformedPoint = (e) => {
        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();

        // 1. Canvas Space (0,0 is top-left)
        const x = (e.clientX - rect.left) * (canvas.width / rect.width);
        const y = (e.clientY - rect.top) * (canvas.height / rect.height);

        // 2. Undo Translation (Center is at w/2, h/2)
        let tx = x - canvas.width / 2;
        let ty = y - canvas.height / 2;

        // 3. Undo Flip (Scale)
        tx = tx / transform.flipH;
        ty = ty / transform.flipV;

        // 4. Undo Rotation
        // Rotate point (tx, ty) by -angle
        const rad = -(transform.rotate * Math.PI) / 180;
        const rx = tx * Math.cos(rad) - ty * Math.sin(rad);
        const ry = tx * Math.sin(rad) + ty * Math.cos(rad);

        return { x: rx, y: ry };
    };

    const startDrawing = (e) => {
        if (activeTool === 'none') return;
        setIsDrawing(true);
        const point = getTransformedPoint(e);
        setCurrentStroke({
            tool: activeTool,
            size: brushSize,
            color: brushColor, // Store color
            points: [point]
        });
    };

    const draw = (e) => {
        if (!isDrawing || activeTool === 'none') return;
        const point = getTransformedPoint(e);
        setCurrentStroke(prev => ({
            ...prev,
            points: [...prev.points, point]
        }));
    };

    const stopDrawing = () => {
        if (!isDrawing) return;
        setIsDrawing(false);
        if (currentStroke) {
            setDrawingHistory(prev => [...prev, currentStroke]);
            setCurrentStroke(null);
        }
    };

    const cropImgRef = useRef(null); // Ref for the temporary crop image element

    // --- Crop Logic ---
    const enterCropMode = () => {
        // 1. "Bake" the current state (filters, rotation, drawing) into a flat image
        const canvas = canvasRef.current;
        if (!canvas) return;
        const flatImage = canvas.toDataURL('image/png');

        // 2. Set this flat image as the temp source for the crop UI
        setTempCropImage(flatImage);

        // 3. Switch mode
        setIsCropping(true);
        setCropStart(null);
        setCropEnd(null);
    };

    const handleCropMouseDown = (e) => {
        if (!isCropping) return;
        // Use the container (currentTarget) to get bounds relative to the displayed image container
        // Actually, we want coordinates relative to the IMAGE itself if possible, or the container matching the image.
        // The container div has the same size as the image due to "max-w-full".
        const rect = e.currentTarget.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        setCropStart({ x, y });
        setCropEnd({ x, y });
    };

    const handleCropMouseMove = (e) => {
        if (!isCropping || !cropStart) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
        const y = Math.max(0, Math.min(e.clientY - rect.top, rect.height));
        setCropEnd({ x, y });
    };

    const handleCropMouseUp = () => {
        // Just stop updating end point
    };

    const applyCrop = () => {
        if (!cropStart || !cropEnd || !tempCropImage || !cropImgRef.current) return;

        const imgEl = cropImgRef.current;

        // Current rendered size:
        const domWidth = imgEl.clientWidth;
        const domHeight = imgEl.clientHeight;

        // Actual image size:
        const naturalWidth = imgEl.naturalWidth;
        const naturalHeight = imgEl.naturalHeight;

        const scaleX = naturalWidth / domWidth;
        const scaleY = naturalHeight / domHeight;

        const x = Math.min(cropStart.x, cropEnd.x) * scaleX;
        const y = Math.min(cropStart.y, cropEnd.y) * scaleY;
        const w = Math.abs(cropEnd.x - cropStart.x) * scaleX;
        const h = Math.abs(cropEnd.y - cropStart.y) * scaleY;

        if (w < 1 || h < 1) return; // Prevention

        const img = new Image();
        img.src = tempCropImage;
        img.onload = () => {
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = w;
            tempCanvas.height = h;
            const tempCtx = tempCanvas.getContext('2d');

            tempCtx.drawImage(img, x, y, w, h, 0, 0, w, h);

            const croppedDataUrl = tempCanvas.toDataURL('image/png');

            // COMMIT changes
            setCurrentImageSrc(croppedDataUrl);

            // RESET All edits because they are baked now
            setFilter({ brightness: 100, contrast: 100, grayscale: 0, sepia: 0 });
            setTransform({ rotate: 0, flipH: 1, flipV: 1 });
            setDrawingHistory([]);

            setIsCropping(false);
            setTempCropImage(null);
        };
    };

    const cancelCrop = () => {
        setIsCropping(false);
        setTempCropImage(null);
    };

    // --- Compression Logic ---
    const handleReduceSize = async () => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        setIsCompressing(true);
        setCompressionResult(null);

        // 1. Get original size estimate (roughly)
        // Note: Canvas doesn't have a "file size" until exported, but we can guess from currentImageSrc if it is base64
        let originalSizeKB = 0;
        if (currentImageSrc.startsWith('data:')) {
            originalSizeKB = Math.round((currentImageSrc.length * 3 / 4) / 1024);
        }

        const targetBytes = targetSizeKB * 1024;
        let quality = 0.95;
        let scale = 1.0;
        let attemptBlob = null;
        let attemptSize = 0;

        // Helper to get blob
        const getBlob = (q, s) => {
            return new Promise(resolve => {
                if (s === 1.0) {
                    canvas.toBlob(blob => resolve(blob), 'image/jpeg', q);
                } else {
                    // Need to scale using temporary canvas
                    const temp = document.createElement('canvas');
                    temp.width = canvas.width * s;
                    temp.height = canvas.height * s;
                    const tctx = temp.getContext('2d');
                    tctx.drawImage(canvas, 0, 0, temp.width, temp.height);
                    temp.toBlob(blob => resolve(blob), 'image/jpeg', q);
                }
            });
        };

        // Iterative reduction
        // 1. Reduce Quality first (keep resolution)
        for (let q = 0.9; q >= 0.1; q -= 0.1) {
            attemptBlob = await getBlob(q, 1.0);
            attemptSize = attemptBlob.size;
            quality = q; // Keep tracking current quality
            if (attemptSize <= targetBytes) {
                break;
            }
        }

        // 2. If still too big, Reduce Resolution (Maintain the low quality we reached)
        if (attemptSize > targetBytes) {
            // If we are here, quality is likely 0.1.
            // We start scaling down.
            for (let s = 0.9; s >= 0.05; s -= 0.05) { // Allow down to 5% scale
                attemptBlob = await getBlob(quality, s);
                attemptSize = attemptBlob.size;
                if (attemptSize <= targetBytes) {
                    scale = s;
                    break;
                }
            }
        }

        // Apply
        const reader = new FileReader();
        reader.onload = (e) => {
            setCurrentImageSrc(e.target.result);
            setCompressionResult({
                old: originalSizeKB,
                new: Math.round(attemptSize / 1024)
            });
            setIsCompressing(false);
            // Clear history as we have baked changes
            setDrawingHistory([]);
            setFilter({ brightness: 100, contrast: 100, grayscale: 0, sepia: 0 });
            setTransform({ rotate: 0, flipH: 1, flipV: 1 });
            setExportQuality(quality); // Save the quality that achieved the target size
            alert(`Image reduced to ${Math.round(attemptSize / 1024)} KB!`);
        };
        reader.readAsDataURL(attemptBlob);
    };

    const rotate = (angle) => {
        setTransform(prev => ({ ...prev, rotate: (prev.rotate + angle) % 360 }));
    };

    const flip = (axis) => {
        setTransform(prev => ({
            ...prev,
            [axis]: prev[axis] * -1
        }));
    };

    return (
        <div className="flex bg-white h-[calc(100vh-80px)] overflow-hidden w-full absolute inset-0 z-50">
            {/* Sidebar Controls */}
            <div className="w-80 bg-gray-50 border-r border-gray-200 p-6 flex flex-col overflow-y-auto">
                <button
                    onClick={onBack}
                    className="flex items-center text-gray-600 hover:text-gray-900 mb-8 font-medium"
                >
                    <ArrowLeft size={20} className="mr-2" />
                    {onSave ? 'Cancel Editing' : 'Back to Upload'}
                </button>

                <div className="space-y-8">
                    {/* Replace Image - New Section */}
                    <div>
                        <input
                            type="file"
                            accept="image/*"
                            ref={fileInputRef}
                            style={{ display: 'none' }}
                            onChange={handleImageReplace}
                        />
                        <button
                            onClick={() => fileInputRef.current.click()}
                            className="w-full py-3 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center justify-center gap-2 text-gray-700 font-medium mb-4"
                        >
                            <Upload size={18} />
                            Replace Image
                        </button>
                    </div>

                    {/* Drawing Tools (New) */}
                    {!isCropping && (
                        <div>
                            <h4 className="text-sm font-semibold text-gray-900 uppercase tracking-wider mb-4">Drawing</h4>
                            <div className="grid grid-cols-2 gap-3 mb-4">
                                <button
                                    onClick={() => setActiveTool(activeTool === 'brush' ? 'none' : 'brush')}
                                    className={`p-3 border rounded-lg flex flex-col items-center gap-2 ${activeTool === 'brush' ? 'bg-blue-100 border-blue-500 text-blue-700' : 'bg-white border-gray-200 hover:bg-gray-50'}`}
                                >
                                    <PenTool size={20} />
                                    <span className="text-xs">Brush</span>
                                </button>
                                <button
                                    onClick={() => setActiveTool(activeTool === 'eraser' ? 'none' : 'eraser')}
                                    className={`p-3 border rounded-lg flex flex-col items-center gap-2 ${activeTool === 'eraser' ? 'bg-blue-100 border-blue-500 text-blue-700' : 'bg-white border-gray-200 hover:bg-gray-50'}`}
                                >
                                    <Eraser size={20} />
                                    <span className="text-xs">Eraser</span>
                                </button>
                            </div>

                            {(activeTool !== 'none') && (
                                <div className="bg-white p-4 rounded-lg border border-gray-200">
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-sm font-medium">Size</span>
                                        <span className="text-xs text-gray-500">{brushSize}px</span>
                                    </div>
                                    <input
                                        type="range" min="5" max="100"
                                        value={brushSize}
                                        onChange={(e) => setBrushSize(parseInt(e.target.value))}
                                        className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                                    />
                                </div>
                            )}

                            {/* Color Picker (Only for Brush) */}
                            {activeTool === 'brush' && (
                                <div className="mb-4">
                                    <span className="text-xs font-medium text-gray-700 block mb-2">Color</span>
                                    <div className="flex gap-2">
                                        {['#000000', '#ff0000', '#2563eb', '#16a34a', '#ffffff'].map(color => (
                                            <button
                                                key={color}
                                                onClick={() => setBrushColor(color)}
                                                className={`w-8 h-8 rounded-full border-2 ${brushColor === color ? 'border-primary ring-2 ring-primary/20' : 'border-gray-200'}`}
                                                style={{ backgroundColor: color }}
                                            />
                                        ))}
                                        <input
                                            type="color"
                                            value={brushColor}
                                            onChange={(e) => setBrushColor(e.target.value)}
                                            className="w-8 h-8 rounded-full overflow-hidden border-0 p-0 cursor-pointer"
                                        />
                                    </div>
                                </div>
                            )}

                            {drawingHistory.length > 0 && (
                                <button
                                    onClick={() => setDrawingHistory([])}
                                    className="w-full mt-2 py-2 text-red-600 text-sm flex items-center justify-center gap-2 hover:bg-red-50 rounded"
                                >
                                    <Trash2 size={16} /> Clear Drawings
                                </button>
                            )}
                        </div>
                    )}

                    {/* Transform Tools */}
                    {!isCropping && (
                        <div>
                            <h4 className="text-sm font-semibold text-gray-900 uppercase tracking-wider mb-4">Transform</h4>
                            <div className="grid grid-cols-3 gap-2"> {/* Changed to 3 cols for better fit */}
                                <button
                                    onClick={enterCropMode}
                                    className="p-3 bg-white border border-gray-200 rounded-lg hover:bg-gray-100 flex flex-col items-center gap-2 text-purple-600 font-medium"
                                >
                                    <Crop size={20} />
                                    <span className="text-xs">Crop</span>
                                </button>
                                <button onClick={() => rotate(-90)} className="p-3 bg-white border border-gray-200 rounded-lg hover:bg-gray-100 flex flex-col items-center gap-2">
                                    <RotateCcw size={20} />
                                    <span className="text-xs">Left</span>
                                </button>
                                <button onClick={() => rotate(90)} className="p-3 bg-white border border-gray-200 rounded-lg hover:bg-gray-100 flex flex-col items-center gap-2">
                                    <RotateCw size={20} />
                                    <span className="text-xs">Right</span>
                                </button>
                                <button onClick={() => flip('flipH')} className="p-3 bg-white border border-gray-200 rounded-lg hover:bg-gray-100 flex flex-col items-center gap-2">
                                    <FlipHorizontal size={20} />
                                    <span className="text-xs">Flip H</span>
                                </button>
                                <button onClick={() => flip('flipV')} className="p-3 bg-white border border-gray-200 rounded-lg hover:bg-gray-100 flex flex-col items-center gap-2">
                                    <FlipVertical size={20} />
                                    <span className="text-xs">Flip V</span>
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Filters */}
                    <div>
                        <h4 className="text-sm font-semibold text-gray-900 uppercase tracking-wider mb-4">Adjustments</h4>

                        <div className="space-y-4">
                            <div className="bg-white p-4 rounded-lg border border-gray-200">
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-2">
                                        <Sun size={16} className="text-gray-500" />
                                        <span className="text-sm font-medium">Brightness</span>
                                    </div>
                                    <span className="text-xs text-gray-500">{filter.brightness}%</span>
                                </div>
                                <input
                                    type="range" min="0" max="200"
                                    value={filter.brightness}
                                    onChange={(e) => setFilter({ ...filter, brightness: e.target.value })}
                                    className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                                />
                            </div>

                            <div className="bg-white p-4 rounded-lg border border-gray-200">
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-2">
                                        <Contrast size={16} className="text-gray-500" />
                                        <span className="text-sm font-medium">Contrast</span>
                                    </div>
                                    <span className="text-xs text-gray-500">{filter.contrast}%</span>
                                </div>
                                <input
                                    type="range" min="0" max="200"
                                    value={filter.contrast}
                                    onChange={(e) => setFilter({ ...filter, contrast: e.target.value })}
                                    className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                                />
                            </div>

                            <div className="bg-white p-4 rounded-lg border border-gray-200">
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-2">
                                        <Monitor size={16} className="text-gray-500" />
                                        <span className="text-sm font-medium">Grayscale</span>
                                    </div>
                                    <span className="text-xs text-gray-500">{filter.grayscale}%</span>
                                </div>
                                <input
                                    type="range" min="0" max="100"
                                    value={filter.grayscale}
                                    onChange={(e) => setFilter({ ...filter, grayscale: e.target.value })}
                                    className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                                />
                            </div>

                            <div className="bg-white p-4 rounded-lg border border-gray-200">
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-2">
                                        <span className="text-lg">🎞️</span>
                                        <span className="text-sm font-medium">Sepia</span>
                                    </div>
                                    <span className="text-xs text-gray-500">{filter.sepia}%</span>
                                </div>
                                <input
                                    type="range" min="0" max="100"
                                    value={filter.sepia}
                                    onChange={(e) => setFilter({ ...filter, sepia: e.target.value })}
                                    className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Reduce Size (New for User) */}
                    <div>
                        <h4 className="text-sm font-semibold text-gray-900 uppercase tracking-wider mb-4">Reduce Size</h4>
                        <div className="bg-white p-4 rounded-lg border border-gray-200">
                            <div className="mb-3">
                                <label className="flex items-center justify-between text-sm font-medium text-gray-700 mb-1">
                                    <span>Target Size (KB)</span>
                                    {compressionResult && (
                                        <span className="text-green-600 text-xs">Done: {compressionResult.new}KB</span>
                                    )}
                                </label>
                                <div className="flex gap-2">
                                    <input
                                        type="number"
                                        value={targetSizeKB}
                                        onChange={(e) => setTargetSizeKB(parseInt(e.target.value) || 1)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:border-blue-500"
                                        placeholder="e.g. 50"
                                    />
                                    <button
                                        onClick={handleReduceSize}
                                        disabled={isCompressing}
                                        className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-md flex items-center justify-center shrink-0 disabled:opacity-50"
                                    >
                                        {isCompressing ? '...' : <FileDown size={18} />}
                                    </button>
                                </div>
                                <p className="text-[10px] text-gray-500 mt-2 leading-tight">
                                    Automatically reduces quality & dimensions to fit target size.

                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Main Canvas Area */}
            <div className="flex-1 bg-gray-100 flex items-center justify-center p-8 relative">
                <div className="shadow-2xl border-4 border-white bg-white relative">
                    {/* Visual Canvas (or Crop Source) */}
                    {isCropping && tempCropImage ? (
                        // Crop UI Mode
                        <div
                            className="relative select-none"
                            onMouseDown={handleCropMouseDown}
                            onMouseMove={handleCropMouseMove}
                            onMouseUp={handleCropMouseUp}
                            onMouseLeave={handleCropMouseUp}
                        >
                            <img ref={cropImgRef} src={tempCropImage} className="max-w-full max-h-[80vh] object-contain pointer-events-none" />
                            {/* Overlay Svg for Crop Rect */}
                            {cropStart && cropEnd && (
                                <div
                                    className="absolute border-2 border-white box-content shadow-[0_0_0_9999px_rgba(0,0,0,0.5)] pointer-events-none"
                                    style={{
                                        left: Math.min(cropStart.x, cropEnd.x),
                                        top: Math.min(cropStart.y, cropEnd.y),
                                        width: Math.abs(cropEnd.x - cropStart.x),
                                        height: Math.abs(cropEnd.y - cropStart.y),
                                    }}
                                >
                                    {/* Handles for visual flair */}
                                    <div className="absolute -top-1.5 -left-1.5 w-3 h-3 bg-blue-500 border border-white"></div>
                                    <div className="absolute -top-1.5 -right-1.5 w-3 h-3 bg-blue-500 border border-white"></div>
                                    <div className="absolute -bottom-1.5 -left-1.5 w-3 h-3 bg-blue-500 border border-white"></div>
                                    <div className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-blue-500 border border-white"></div>
                                </div>
                            )}
                        </div>
                    ) : (
                        // Normal Edit Mode
                        <canvas
                            ref={canvasRef}
                            className="max-w-full max-h-[80vh] object-contain touch-none"
                            style={{ cursor: activeTool === 'none' ? 'default' : 'crosshair' }}
                            onMouseDown={startDrawing}
                            onMouseMove={draw}
                            onMouseUp={stopDrawing}
                            onMouseLeave={stopDrawing}
                        />
                    )}
                </div>

                {
                    isCropping ? (
                        <div className="absolute top-6 right-6 flex gap-3">
                            <button
                                onClick={cancelCrop}
                                className="bg-gray-600 hover:bg-gray-700 text-white px-6 py-3 rounded-full font-medium shadow-lg"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={applyCrop}
                                className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-full font-medium shadow-lg flex items-center gap-2"
                            >
                                <Check size={20} />
                                Apply Crop
                            </button>
                        </div>
                    ) : (
                        <div className="absolute top-6 right-6">
                            <button
                                onClick={handleSaveOrDownload}
                                className="bg-purple-600 hover:bg-purple-700 text-white px-6 py-3 rounded-full font-medium shadow-lg flex items-center gap-2 transition-transform hover:-translate-y-1"
                            >
                                {onSave ? <Save size={20} /> : <Download size={20} />}
                                {onSave ? 'Save Changes' : 'Download Image'}
                            </button>
                        </div>
                    )
                }
            </div >
        </div >
    );
};

export default ImageEditor;
