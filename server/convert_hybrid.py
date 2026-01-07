import sys
import os
import json
import base64
import contextlib

# Redirect all stdout to stderr to prevent library noise (like from PyMuPDF imports) corrupting JSON
@contextlib.contextmanager
def silence_stdout():
    old_stdout = sys.stdout
    sys.stdout = sys.stderr
    try:
        yield
    finally:
        sys.stdout = old_stdout

with silence_stdout():
    try:
        import fitz  # PyMuPDF
        from PIL import Image
        import io
        LIBS_AVAILABLE = True
    except ImportError as e:
        LIBS_AVAILABLE = False
        IMPORT_ERROR = str(e)

def convert_pdf_to_hybrid(file_path, output_dir):
    """
    Convert PDF to hybrid format:
    - Each page as PNG image (using PyMuPDF)
    - Text blocks with positions
    """
    if not os.path.exists(file_path):
        return json.dumps({"error": "File not found"})
    
    if not LIBS_AVAILABLE:
        return json.dumps({
            "error": f"Missing libraries: {IMPORT_ERROR}. Please run: pip install pymupdf pillow"
        })
    
    try:
        # Create output directory for images
        if not os.path.exists(output_dir):
            os.makedirs(output_dir)
        
        # Open PDF
        doc = fitz.open(file_path)
        pages_data = []
        
        # Convert each page
        for page_num in range(len(doc)):
            page = doc[page_num]
            
            # 1. Convert Page to Image (High Quality 300 DPI)
            zoom = 4.17  # 72 dpi * 4.17 ~= 300 dpi
            mat = fitz.Matrix(zoom, zoom)
            pix = page.get_pixmap(matrix=mat)
            
            image_filename = f"page_{page_num + 1}.png"
            image_path = os.path.join(output_dir, image_filename)
            
            # Save directly from pixmap
            pix.save(image_path)
            
            # Set dimensions for later use (already scaled by zoom)
            width = pix.width
            height = pix.height
            
            # Extract text blocks with positions
            text_blocks = []
            blocks = page.get_text("dict")["blocks"]
            
            for block in blocks:
                if "lines" in block:  # Text block
                    for line in block["lines"]:
                        for span in line["spans"]:
                            # Extract color (RGB)
                            color = span.get("color", 0)  # Default black
                            # Convert integer color to RGB hex
                            r = (color >> 16) & 0xFF
                            g = (color >> 8) & 0xFF
                            b = color & 0xFF
                            color_hex = f"#{r:02x}{g:02x}{b:02x}"
                            
                            text_blocks.append({
                                "text": span["text"],
                                "x": span["bbox"][0] * 4.17,
                                "y": span["bbox"][1] * 4.17,
                                "width": (span["bbox"][2] - span["bbox"][0]) * 4.17,
                                "height": (span["bbox"][3] - span["bbox"][1]) * 4.17,
                                "fontSize": span["size"] * 4.17,
                                "fontFamily": span["font"],
                                "color": color_hex,  # Add color
                                "flags": span.get("flags", 0)  # Font flags (bold, italic, etc.)
                            })

            # Extract Images
            images_data = []
            image_list = page.get_images(full=True)
            
            # DEBUG LOG
            with open("debug_hybrid.log", "a") as log:
                log.write(f"Page {page_num}: Found {len(image_list)} images\n")

            # Create images subdirectory
            images_dir = os.path.join(output_dir, "extracted_images")
            if not os.path.exists(images_dir):
                os.makedirs(images_dir)

            for img_index, img in enumerate(image_list):
                xref = img[0]
                base_image = doc.extract_image(xref)
                image_bytes = base_image["image"]
                image_ext = base_image["ext"]
                
                # Save extracted image
                image_filename = f"p{page_num+1}_img{img_index}.{image_ext}"
                image_save_path = os.path.join(images_dir, image_filename)
                
                with open(image_save_path, "wb") as f:
                    f.write(image_bytes)
                
                # Get rect of image on page
                rects = page.get_image_rects(xref)
                
                # DEBUG LOG
                with open("debug_hybrid.log", "a") as log:
                    log.write(f"  Image {img_index} (xref {xref}): Found {len(rects)} rects\n")
                    for r in rects:
                        log.write(f"    Rect: {r}\n")
                
                for i, rect in enumerate(rects):
                    # Calculate coverage to detect background images
                    page_area = (page.rect.x1 - page.rect.x0) * (page.rect.y1 - page.rect.y0)
                    rect_area = (rect.x1 - rect.x0) * (rect.y1 - rect.y0)
                    coverage = rect_area / page_area if page_area > 0 else 0
                    is_background = coverage > 0.75  # If > 75% of page, treat as background

                    # Relative path for web
                    rel_path = "uploads/" + os.path.relpath(image_save_path, start=os.path.dirname(os.path.dirname(output_dir))).replace('\\', '/')
                    
                    images_data.append({
                        "id": f"p{page_num+1}_img{img_index}_{i}",
                        "src": rel_path,
                        "x": rect.x0 * 4.17,
                        "y": rect.y0 * 4.17,
                        "width": (rect.x1 - rect.x0) * 4.17,
                        "height": (rect.y1 - rect.y0) * 4.17,
                        "xref": xref,
                        "is_background": is_background
                    })
            
            pages_data.append({
                "pageNumber": page_num + 1,
                "imagePath": "uploads/" + os.path.relpath(image_path, start=os.path.dirname(os.path.dirname(output_dir))).replace('\\', '/'),  # Relative path for web with uploads prefix
                "width": width,       # FIX: Use pixel width directly (already scaled)
                "height": height,     # FIX: Use pixel height directly
                "textBlocks": text_blocks,
                "images": images_data # Add extracted images
            })
        
        doc.close()
        
        return json.dumps({
            "success": True,
            "pages": pages_data
        })
        
    except Exception as e:
        return json.dumps({"error": str(e)})

if __name__ == "__main__":
    # ONLY this part should print to real stdout
    if len(sys.argv) < 3:
        print(json.dumps({"error": "Usage: python convert_hybrid.py <pdf_path> <output_dir>"}))
        sys.exit(1)
    
    pdf_path = sys.argv[1]
    output_dir = sys.argv[2]
    
    # Ensure stdout encoding is utf-8
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    
    # Run conversion (with stdout potentially silenced inside imports, but here we are clean)
    # Actually, imports are already done.
    
    with silence_stdout():
         result = convert_pdf_to_hybrid(pdf_path, output_dir)
    
    print(result)
