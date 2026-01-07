import sys
import os
import json
import fitz  # PyMuPDF
from PIL import Image

def regenerate_pdf_with_edits(original_pdf_path, pages_data, output_pdf_path):
    """
    Regenerate PDF with edited text by:
    1. Using the background images (which have the original layout/colors)
    2. Overlaying the edited text on top
    """
    try:
        # Create a new PDF
        output_doc = fitz.open()
        
        # Get the directory where images are stored
        # Images are in uploads/images/timestamp/page_X.png
        base_dir = os.path.dirname(os.path.dirname(original_pdf_path))
        
        # Process each page
        for page_data in pages_data:
            page_num = page_data['pageNumber']
            
            # Get image path (relative to server root)
            image_path = page_data['imagePath']
            
            full_image_path = os.path.join(base_dir, image_path)
            
            if not os.path.exists(full_image_path):
                print(f"Warning: Image not found: {full_image_path}", file=sys.stderr)
                continue
            
            # Get original page dimensions (divided by 4.17 to get PDF points)
            page_width = page_data['width'] / 4.17
            page_height = page_data['height'] / 4.17
            
            # Create a new page with the same dimensions
            new_page = output_doc.new_page(width=page_width, height=page_height)
            
            # Insert the background image
            img_rect = fitz.Rect(0, 0, page_width, page_height)
            new_page.insert_image(img_rect, filename=full_image_path)
            
            # Overlay edited text
            for block in page_data['textBlocks']:
                # Calculate coordinates (divide by 4.17 to convert from image to PDF coordinates)
                x = block['x'] / 4.17
                y = block['y'] / 4.17
                width = block['width'] / 4.17
                height = block['height'] / 4.17
                font_size = block['fontSize'] / 4.17
                
                # Parse color
                color_hex = block.get('color', '#000000')
                if color_hex.startswith('#') and len(color_hex) == 7:
                    r = int(color_hex[1:3], 16) / 255.0
                    g = int(color_hex[3:5], 16) / 255.0
                    b = int(color_hex[5:7], 16) / 255.0
                    text_color = (r, g, b)
                else:
                    text_color = (0, 0, 0)
                
                # Determine font
                flags = block.get('flags', 0)
                is_bold = bool(flags & 16)
                is_italic = bool(flags & 2)
                
                # Use standard Base-14 fonts
                if is_bold and is_italic:
                    fontname = "helv-bo"  # Helvetica-BoldOblique
                    fontidentifier = "Helvetica-BoldOblique"
                elif is_bold:
                    fontname = "helv-bo" if is_italic else "helv-b"  # Helvetica-Bold
                    fontidentifier = "Helvetica-Bold"
                elif is_italic:
                    fontname = "helv-o"   # Helvetica-Oblique
                    fontidentifier = "Helvetica-Oblique"
                else:
                    fontname = "helv"     # Helvetica
                    fontidentifier = "Helvetica"
                
                # Ensure font is available (try insert if needed)
                try:
                    if output_doc.get_page_fonts(page_num):
                         pass # Check logic could be more complex, but simple insert is safe usually
                    
                    # For PyMuPDF, insert_text usually handles standard fonts if fontname is "helv" etc.
                    # But if it fails, we might need to be cleaner.
                    # Actually, PyMuPDF 'insert_text' with 'fontname' requires that font to be registered 
                    # OR be a builtin. "helv" IS builtin.
                    # The error 'need font file or buffer' suggests it tried to look up a font it couldn't find.
                    # Let's try inserting it explicitly as a fallback or pre-emptive measure.
                    # page.insert_font(fontname=fontname, fontfile=None, fontbuffer=None) 
                    # But insert_font for Base14 requires just fontname mapping? No.
                    # Actually: simpler is to use "helv" directly.
                    pass 
                except:
                    pass
                
                # Insert text at the correct position
                # Y coordinate needs to be adjusted to baseline (add ~80% of height)
                baseline_y = y + (height * 0.75)
                
                try:
                    # 1. Sample background color to erase old text
                    # We'll sample a pixel just inside the top-left of the text box
                    # Note: pixmap is 0-indexed, but PDF coords are points.
                    # We need to map PDF coords back to image pixels.
                    # PDF page was created with page_width/height which is image_width/4.17
                    
                    # Convert PDF coords back to Image coords for sampling
                    img_x = int(x * 4.17)
                    img_y = int(y * 4.17)
                    
                    # Ensure coords are within bounds
                    img_width = page_data['width']
                    img_height = page_data['height']
                    
                    # Sample a few pixels to find the background
                    # Simple approach: Sample geometric center of where text would be
                    # A better approach for "erasing" is to sample the very edge
                    sample_x = max(0, min(img_x, img_width - 1))
                    sample_y = max(0, min(img_y, img_height - 1))
                    
                    # Load image for pixel access if not already loaded
                    # We open the image again as a Pixmap for pixel access
                    # This is slightly inefficient but safe
                    pix = fitz.Pixmap(full_image_path)
                    try:
                        if pix.n < 4:  # GRAY or RGB
                            bg_color_tuple = pix.pixel(sample_x, sample_y)
                        else:  # CMYK or others, convert to RGB first
                            rgb_pix = fitz.Pixmap(fitz.csRGB, pix)
                            bg_color_tuple = rgb_pix.pixel(sample_x, sample_y)
                            rgb_pix = None  # Free memory
                    finally:
                        pix = None  # Free memory
                                
                    # Normalize color to 0-1 for PyMuPDF
                    if len(bg_color_tuple) >= 3:
                        bg_r = bg_color_tuple[0] / 255.0
                        bg_g = bg_color_tuple[1] / 255.0
                        bg_b = bg_color_tuple[2] / 255.0
                        bg_color = (bg_r, bg_g, bg_b)
                    else:
                        bg_color = (1, 1, 1) # Default white
                        
                    # 2. Draw masking rectangle to erase old text
                    # We draw a filled rectangle over the text bounding box
                    # Add a small padding to cover everything
                    rect = fitz.Rect(x - 1, y - 1, x + width + 1, y + height + 1)
                    new_page.draw_rect(rect, color=bg_color, fill=bg_color)
                    
                    # 3. Write new text
                    try:
                        new_page.insert_text(
                            (x, baseline_y),
                            block['text'],
                            fontsize=font_size,
                            fontname=fontname,
                            color=text_color
                        )
                    except Exception as font_err:
                        # Fallback to simple helv if specific font fails
                        if fontname != "helv":
                            new_page.insert_text(
                                (x, baseline_y),
                                block['text'],
                                fontsize=font_size,
                                fontname="helv",
                                color=text_color
                            )
                        else:
                            raise font_err

                except Exception as e:
                    print(f"Warning: Failed to process text '{block['text'][:20]}...': {e}", file=sys.stderr)

            # Overlay edited images
            if 'images' in page_data:
                for img in page_data['images']:
                    if 'modifiedSrc' in img and img['modifiedSrc']:
                        # Calculate coordinates (divide by 4.17)
                        x = img['x'] / 4.17
                        y = img['y'] / 4.17
                        width = img['width'] / 4.17
                        height = img['height'] / 4.17
                        
                        modified_path = img['modifiedSrc']
                        # Assuming modifiedSrc is relative 'uploads/edited_images/...'
                        # base_dir is server root (parent of 'server' folder? No, regenerate_pdf is in server)
                        # The paths are relative to the execution context or server root
                        # In server.js we save to 'uploads/edited_images', which is in server root
                        # So full path is simply os.path.join(os.getcwd(), modified_path) if running from server dir
                        # But let's be safe. base_dir calculation above (line 19) was: os.path.dirname(os.path.dirname(original_pdf_path))
                        # That assumes original pdf is in 'uploads'. So base_dir is 'server' root.
                        
                        full_modified_path = os.path.join(base_dir, modified_path)
                        
                        if os.path.exists(full_modified_path):
                            try:
                                # 1. Mask original area (white rect)
                                rect = fitz.Rect(x, y, x + width, y + height)
                                new_page.draw_rect(rect, color=(1, 1, 1), fill=(1, 1, 1))
                                
                                # 2. Insert modified image
                                new_page.insert_image(rect, filename=full_modified_path)
                            except Exception as e:
                                print(f"Warning: Failed to insert edited image: {e}", file=sys.stderr)

        
        # Save the output PDF
        output_doc.save(output_pdf_path, garbage=4, deflate=True, clean=True)
        output_doc.close()
        
        return json.dumps({
            "success": True,
            "outputPath": output_pdf_path
        })
        
    except Exception as e:
        import traceback
        return json.dumps({
            "error": str(e),
            "traceback": traceback.format_exc()
        })

if __name__ == "__main__":
    if len(sys.argv) < 4:
        print(json.dumps({"error": "Usage: python regenerate_pdf.py <original_pdf> <pages_json_file> <output_pdf>"}))
        sys.exit(1)
    
    original_pdf = sys.argv[1]
    pages_json_file = sys.argv[2]
    output_pdf = sys.argv[3]
    
    # Read pages data from JSON file
    try:
        with open(pages_json_file, 'r', encoding='utf-8') as f:
            pages_data = json.load(f)
    except (FileNotFoundError, json.JSONDecodeError) as e:
        print(json.dumps({"error": f"Failed to read JSON file: {e}"}))
        sys.exit(1)
    
    # Ensure stdout encoding is utf-8
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    
    result = regenerate_pdf_with_edits(original_pdf, pages_data, output_pdf)
    print(result)
