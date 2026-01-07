import fitz
import sys
from collections import Counter

def analyze_pdf_colors(pdf_path):
    """Analyze all colors used in a PDF"""
    doc = fitz.open(pdf_path)
    page = doc[0]
    
    print(f"PDF: {pdf_path}")
    print(f"Page size: {page.rect.width} x {page.rect.height}\n")
    
    # Get pixmap to analyze actual rendered colors
    mat = fitz.Matrix(2, 2)  # 2x scale for better sampling
    pix = page.get_pixmap(matrix=mat, colorspace=fitz.csRGB)
    
    print("=== SAMPLING COLORS FROM DIFFERENT AREAS ===\n")
    
    # Sample from header area (top 100 pixels)
    print("Header area (top section):")
    header_colors = []
    for y in range(50, 150, 20):
        for x in range(100, 500, 50):
            try:
                rgb = pix.pixel(x, y)
                header_colors.append(rgb)
                print(f"  Position ({x},{y}): RGB{rgb} = #{rgb[0]:02x}{rgb[1]:02x}{rgb[2]:02x}")
            except:
                pass
    
    # Get text colors from text blocks
    print("\n=== TEXT COLORS ===\n")
    blocks = page.get_text("dict")["blocks"]
    text_colors = set()
    
    for block in blocks:
        if "lines" in block:
            for line in block["lines"]:
                for span in line["spans"]:
                    color_int = span.get("color", 0)
                    r = (color_int >> 16) & 0xFF
                    g = (color_int >> 8) & 0xFF
                    b = color_int & 0xFF
                    text_colors.add((r, g, b))
                    print(f"Text: '{span['text'][:30]}...' Color: RGB({r},{g},{b}) = #{r:02x}{g:02x}{b:02x}")
    
    print("\n=== UNIQUE COLORS FOUND ===")
    all_colors = header_colors + list(text_colors)
    color_counts = Counter(all_colors)
    for color, count in color_counts.most_common(10):
        print(f"RGB{color} = #{color[0]:02x}{color[1]:02x}{color[2]:02x} (used {count} times)")
    
    doc.close()

if __name__ == "__main__":
    if len(sys.argv) > 1:
        analyze_pdf_colors(sys.argv[1])
    else:
        # Use the most recent PDF
        import os
        upload_dir = r"c:\Users\BUNTY\Desktop\pdf editer\server\uploads"
        pdfs = [f for f in os.listdir(upload_dir) if f.endswith('.pdf')]
        if pdfs:
            latest_pdf = max(pdfs, key=lambda f: os.path.getmtime(os.path.join(upload_dir, f)))
            analyze_pdf_colors(os.path.join(upload_dir, latest_pdf))
        else:
            print("No PDFs found in uploads directory")
