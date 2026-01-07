
/**
 * Helper to draw existing overlays onto the crop canvas.
 * This "bakes" the edited layers into the new crop.
 */
export const drawCompositeOverlays = async (ctx, images, cropX, cropY, width, height, scaleX, scaleY, apiBaseUrl) => {
    // cropX, cropY: The top-left of the crop area in NATURAL/PDF coordinates (not CSS)
    // scaleX/Y: Factor to scale PDF coords to Canvas coords (usually 1 if canvas is 1:1 with PDF)
    //           But in the Polygon case, we might be dealing with slight variations if we used dynamic scaling.
    //           Actually, assuming PDF coords == Natural coords (which is the system assumption), scale is 1.

    if (!images) return;

    const cropLeft = cropX;
    const cropTop = cropY;
    const cropRight = cropX + width;
    const cropBottom = cropY + height;

    // Create a promise for each image load/draw
    const drawPromises = images.map(async (img) => {
        // img coords are in PDF space
        const imgLeft = img.x;
        const imgTop = img.y;
        const imgRight = img.x + img.width;
        const imgBottom = img.y + img.height;

        // Check intersection
        if (imgLeft < cropRight && imgRight > cropLeft &&
            imgTop < cropBottom && imgBottom > cropTop) {

            const drawX = (imgLeft - cropLeft) * scaleX;
            const drawY = (imgTop - cropTop) * scaleY;
            const drawW = img.width * scaleX;
            const drawH = img.height * scaleY;

            try {
                let src = img.modifiedSrc || img.src;
                // Resolve relative paths
                if (!src.startsWith('data:') && !src.startsWith('http')) {
                    src = `${apiBaseUrl}/${src.replace(/^\//, '')}`;
                }

                await new Promise((resolve) => {
                    const tempImg = new Image();
                    tempImg.crossOrigin = "Anonymous";
                    tempImg.onload = () => {
                        ctx.drawImage(tempImg, drawX, drawY, drawW, drawH);
                        resolve();
                    };
                    tempImg.onerror = () => {
                        console.warn("Failed to load overlay:", src);
                        resolve();
                    };
                    tempImg.src = src;
                });
            } catch (err) {
                console.error("Error drawing overlay:", err);
            }
        }
    });

    await Promise.all(drawPromises);
};
